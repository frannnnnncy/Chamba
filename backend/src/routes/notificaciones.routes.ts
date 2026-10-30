// ============================================================================
// notificaciones.routes.ts — Sistema de notificaciones genérico
// UBICACIÓN SUGERIDA: backend/src/routes/notificaciones.routes.ts
// Regístralo junto a los demás:
//   import { notificacionesRouter } from './routes/notificaciones.routes.js';
//   app.use('/api/notificaciones', notificacionesRouter);
//
// DISEÑO: cada vez que se pide la lista (GET /), primero se "revisa" el
// estado del sistema (stock bajo por ahora; pagos por vencer, checklists,
// lavandería y almacén se agregan como funciones nuevas más adelante sin
// tocar esta estructura) y se crean/actualizan/resuelven notificaciones
// según corresponda. No hace falta un cron — se recalcula al consultar.
// ============================================================================

import { Router } from 'express';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const notificacionesRouter = Router();

notificacionesRouter.use(requireAuth);
// Las alertas del sistema (stock bajo, cuota de limpieza) son solo para el administrador
notificacionesRouter.use(requireRole('admin'));

// ============================================================================
// Chequeos automáticos — cada uno revisa una condición del sistema y
// crea/actualiza/resuelve notificaciones. Agregar uno nuevo (lavandería,
// almacén, pagos por vencer) es solo agregar una función más aquí y
// llamarla desde revisarTodo().
// ============================================================================

async function revisarStockBajo() {
  // Productos por debajo de SU stock mínimo (editable por producto), con lo que se
  // vendió en los últimos 30 días para distinguir lo urgente de lo que no se mueve.
  const [productosStockBajo] = await db.query<RowDataPacket[]>(
    `SELECT p.id, p.nombre, p.stock, p.stock_minimo,
            COALESCE((
              SELECT SUM(v.cantidad) FROM ventas_productos v
              WHERE v.producto_id = p.id AND v.fecha_venta >= DATE_SUB(NOW(), INTERVAL 30 DAY)
            ), 0) AS vendidos_30d
     FROM productos p
     WHERE p.activo = TRUE AND p.stock < p.stock_minimo`
  );

  for (const p of productosStockBajo) {
    const vendidos = Number(p.vendidos_30d) || 0;
    const stock = Number(p.stock);
    // Sin stock = crítica · se está vendiendo = reponer pronto · sin ventas recientes = solo informativa
    const prioridad = stock === 0 ? 'critica' : vendidos > 0 ? 'advertencia' : 'info';
    const ventas = vendidos > 0 ? `se vendieron ${vendidos} en 30 días` : 'sin ventas en 30 días';
    const mensaje = stock === 0 ? `Sin stock — ${ventas}` : `Quedan ${stock} (mínimo ${p.stock_minimo}) — ${ventas}`;

    await db.query(
      `INSERT INTO notificaciones_sistema (tipo, titulo, mensaje, prioridad, entidad_tabla, entidad_id, resuelta, resuelta_en)
       VALUES ('stock_bajo', ?, ?, ?, 'productos', ?, 0, NULL)
       ON DUPLICATE KEY UPDATE
         titulo = VALUES(titulo),
         mensaje = VALUES(mensaje),
         prioridad = VALUES(prioridad),
         resuelta = 0,
         resuelta_en = NULL`,
      [`Stock bajo: ${p.nombre}`, mensaje, prioridad, p.id]
    );
  }

  // Resolver automáticamente las que ya no aplican (se repuso el stock, subió el mínimo o se desactivó el producto)
  await db.query(
    `UPDATE notificaciones_sistema n
     JOIN productos p ON p.id = n.entidad_id AND n.entidad_tabla = 'productos'
     SET n.resuelta = 1, n.resuelta_en = NOW()
     WHERE n.tipo = 'stock_bajo' AND n.resuelta = 0 AND (p.stock >= p.stock_minimo OR p.activo = FALSE)`
  );
}

async function revisarCuotaLimpieza() {
  const [cuotas] = await db.query<RowDataPacket[]>(
    `SELECT cl.turno_id, cl.cantidad_objetivo, cl.hora_reporte_limite, t.nombre AS turno_nombre
     FROM cuota_limpieza cl
     JOIN turnos t ON t.id = cl.turno_id`
  );

  for (const cuota of cuotas) {
    const [horaActualRows] = await db.query<RowDataPacket[]>(
      `SELECT TIME(NOW()) >= ? AS ya_paso`,
      [cuota.hora_reporte_limite]
    );
    if (!horaActualRows[0]?.ya_paso) continue;

    const [conteoRows] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT lr.habitacion_id) AS total
       FROM limpieza_registros lr
       JOIN personal_asignacion_turno pat ON pat.usuario_id = lr.empleado_limpieza_id AND pat.turno_id = ?
       WHERE lr.estado IN ('completada_por_limpieza', 'validada_por_recepcion')
         AND DATE(lr.fecha_fin_limpieza) = CURDATE()`,
      [cuota.turno_id]
    );
    const cantidadLimpiadas = Number(conteoRows[0]?.total) || 0;

    if (cantidadLimpiadas < cuota.cantidad_objetivo) {
      try {
        await db.query(
          `INSERT INTO cuadro2_activaciones (turno_id, fecha, cantidad_limpiadas, cantidad_objetivo)
           VALUES (?, CURDATE(), ?, ?)`,
          [cuota.turno_id, cantidadLimpiadas, cuota.cantidad_objetivo]
        );
      } catch (e: any) {
        if (e.code !== 'ER_DUP_ENTRY') throw e;
      }

      await db.query(
        `INSERT INTO notificaciones_sistema (tipo, titulo, mensaje, prioridad, entidad_tabla, entidad_id, resuelta, resuelta_en)
         VALUES ('checklist_pendiente', ?, ?, 'critica', 'turnos', ?, 0, NULL)
         ON DUPLICATE KEY UPDATE
           titulo = VALUES(titulo),
           mensaje = VALUES(mensaje),
           resuelta = 0,
           resuelta_en = NULL`,
        [
          `Cuadro 2 activado: ${cuota.turno_nombre}`,
          `Solo ${cantidadLimpiadas} de ${cuota.cantidad_objetivo} habitaciones limpiadas antes de las ${String(cuota.hora_reporte_limite).slice(0, 5)}`,
          cuota.turno_id,
        ]
      );
    }
  }
}
async function revisarTodo() {
  await revisarStockBajo();
  // futuro: await revisarPagosPorVencer();
  await revisarCuotaLimpieza();
  // futuro: await revisarLavanderia();
  // futuro: await revisarAlmacen();
}

// GET /api/notificaciones — lista las activas (no resueltas), más recientes primero
notificacionesRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    await revisarTodo();

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM notificaciones_sistema
       WHERE resuelta = 0
       ORDER BY
         FIELD(prioridad, 'critica', 'advertencia', 'info'),
         creado_en DESC
       LIMIT 100`
    );
    res.json(rows);
  })
);

// POST /api/notificaciones/:id/resolver — marcar una como resuelta manualmente
// (útil para tipos que no se auto-resuelven solos, ej. "revisar checklist")
notificacionesRouter.post(
  '/:id/resolver',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await db.query<ResultSetHeader>(
      `UPDATE notificaciones_sistema SET resuelta = 1, resuelta_en = NOW() WHERE id = ?`,
      [id]
    );
    res.json({ ok: true });
  })
);
