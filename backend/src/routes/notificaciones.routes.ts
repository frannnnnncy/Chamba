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
import { cuotaEfectiva, leerTemporadaAlta, temporadaAltaVigente } from '../utils/cuotaLimpieza.js';
import { fechaOperativaTurno } from '../utils/fecha.js';

export const notificacionesRouter = Router();

notificacionesRouter.use(requireAuth);

// ----------------------------------------------------------------------------
// GET /api/notificaciones/recepcion — avisos para el personal de recepción.
// Se calculan al momento y solo incluyen lo que le sirve a recepción (tiendita y cafetería,
// habitaciones por validar, huéspedes pasados de hora y su checklist); NADA de lo de administración.
// ----------------------------------------------------------------------------
notificacionesRouter.get(
  '/recepcion',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (_req, res) => {
    const avisos: Array<{ id: string; tipo: string; prioridad: 'critica' | 'advertencia' | 'info'; titulo: string; mensaje: string; link: string }> = [];

    // 1) Stock de la Tiendita y la Cafetería
    const [stock] = await db.query<RowDataPacket[]>(
      `SELECT nombre, stock, stock_minimo FROM productos
       WHERE activo = TRUE AND stock < stock_minimo ORDER BY stock ASC, nombre`
    );
    const agotados = stock.filter((p) => Number(p.stock) === 0);
    const bajos = stock.filter((p) => Number(p.stock) > 0);
    if (agotados.length > 0) {
      avisos.push({
        id: 'stock-agotado', tipo: 'stock', prioridad: 'critica',
        titulo: `${agotados.length} producto${agotados.length !== 1 ? 's' : ''} agotado${agotados.length !== 1 ? 's' : ''}`,
        mensaje: agotados.slice(0, 4).map((p) => p.nombre).join(', ') + (agotados.length > 4 ? ` y ${agotados.length - 4} más` : '') + '. Avisa a la administración para reponer.',
        link: '/productos',
      });
    }
    if (bajos.length > 0) {
      avisos.push({
        id: 'stock-bajo', tipo: 'stock', prioridad: 'advertencia',
        titulo: `${bajos.length} producto${bajos.length !== 1 ? 's' : ''} con poco stock`,
        mensaje: bajos.slice(0, 4).map((p) => `${p.nombre} (${p.stock})`).join(', ') + (bajos.length > 4 ? ` y ${bajos.length - 4} más` : ''),
        link: '/productos',
      });
    }

    // 2) Habitaciones que la limpieza ya terminó y esperan que recepción las valide
    const [porValidar] = await db.query<RowDataPacket[]>(
      "SELECT numero FROM habitaciones WHERE activo = TRUE AND estado_limpieza = 'limpieza_pendiente_validacion' ORDER BY numero"
    );
    if (porValidar.length > 0) {
      avisos.push({
        id: 'por-validar', tipo: 'limpieza', prioridad: 'advertencia',
        titulo: `${porValidar.length} habitación${porValidar.length !== 1 ? 'es' : ''} por validar`,
        mensaje: 'Limpieza terminó: ' + porValidar.slice(0, 8).map((h) => h.numero).join(', ') + '. Revísalas para dejarlas disponibles.',
        link: '/limpieza',
      });
    }

    // 3) Huéspedes que ya pasaron su hora de salida
    const [pasadas] = await db.query<RowDataPacket[]>(
      `SELECT h.numero FROM reservas r JOIN habitaciones h ON h.id = r.habitacion_id
       WHERE r.estado = 'activa' AND r.fecha_check_out IS NOT NULL AND r.fecha_check_out < NOW() AND h.estado_ocupacion = 'ocupada'
       ORDER BY h.numero`
    );
    if (pasadas.length > 0) {
      avisos.push({
        id: 'pasadas-de-hora', tipo: 'salida', prioridad: 'critica',
        titulo: `${pasadas.length} huésped${pasadas.length !== 1 ? 'es' : ''} pasado${pasadas.length !== 1 ? 's' : ''} de hora`,
        mensaje: 'Habitaciones ' + pasadas.slice(0, 8).map((h) => h.numero).join(', ') + ': haz el check-out o cobra el tiempo extra.',
        link: '/dashboard',
      });
    }

    // 4) Tareas pendientes de su turno en curso
    const [turnos] = await db.query<RowDataPacket[]>("SELECT id, nombre, hora_inicio, hora_fin FROM turnos WHERE area = 'recepcion'");
    const ahora = new Date();
    const min = ahora.getHours() * 60 + ahora.getMinutes();
    const aMin = (h: string) => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3, 5));
    const actual = turnos.find((t) => {
      const ini = aMin(t.hora_inicio);
      const fin = aMin(t.hora_fin);
      return ini <= fin ? min >= ini && min < fin : min >= ini || min < fin;
    });
    if (actual) {
      const [r] = await db.query<RowDataPacket[]>(
        `SELECT (SELECT COUNT(*) FROM recepcion_checklist_items WHERE activo = 1) AS total,
                (SELECT COUNT(*) FROM recepcion_checklist_diario d
                 JOIN recepcion_checklist_items i ON i.id = d.item_id AND i.activo = 1
                 WHERE d.turno_id = ? AND d.fecha = ? AND d.completado = 1) AS hechas`,
        [actual.id, fechaOperativaTurno(actual.hora_inicio, actual.hora_fin)]
      );
      const faltan = Number(r[0]?.total ?? 0) - Number(r[0]?.hechas ?? 0);
      if (faltan > 0) {
        avisos.push({
          id: 'checklist-turno', tipo: 'checklist', prioridad: 'info',
          titulo: `Te faltan ${faltan} tarea${faltan !== 1 ? 's' : ''} del checklist`,
          mensaje: `Turno ${actual.nombre}: márcalas cuando las hagas.`,
          link: '/recepcion-checklist',
        });
      }
    }

    res.json(avisos);
  })
);

// Las alertas del sistema (stock bajo, cuota de limpieza, pagos) son solo para el administrador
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
    `SELECT cl.turno_id, cl.cantidad_objetivo, cl.cantidad_temporada_alta, cl.hora_reporte_limite, t.nombre AS turno_nombre
     FROM cuota_limpieza cl
     JOIN turnos t ON t.id = cl.turno_id AND t.activo = 1`
  );
  const altaVigente = temporadaAltaVigente(await leerTemporadaAlta());

  for (const cuotaFila of cuotas) {
    const cuota: RowDataPacket = Object.assign({}, cuotaFila, {
      cantidad_objetivo: cuotaEfectiva(cuotaFila.cantidad_objetivo, cuotaFila.cantidad_temporada_alta, altaVigente) ?? cuotaFila.cantidad_objetivo,
    });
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
