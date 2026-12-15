// ============================================================================
// calendario.routes.ts — Calendario de notificaciones (Administración General)
// UBICACIÓN: backend/src/routes/calendario.routes.ts
// Regístralo en index.ts:
//   import { calendarioRouter } from './routes/calendario.routes.js';
//   app.use('/api/calendario', calendarioRouter);
// ============================================================================
//
// No crea datos nuevos — junta lo que YA existe en 3 módulos distintos en
// una sola línea de tiempo, para responder "qué hay que comprar/pagar/
// revisar este mes" sin tener que entrar a cada módulo por separado:
//   - pagos_recurrentes       -> cuándo pagar cada servicio
//   - compras_frecuencia      -> cuándo toca comprar cada insumo
//   - cuadro2_activaciones    -> turnos de limpieza que no cumplieron
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hoyLocal } from '../utils/fecha.js';
import { NotFoundError } from '../utils/errors.js';
import { correoConfigurado, ocultarCorreo } from '../services/correo.js';
import { destinatariosAdmin, enviarResumenDiario } from '../services/resumenAdmin.js';

export const calendarioRouter = Router();
calendarioRouter.use(requireAuth, requireRole('admin'));

const mesQuerySchema = z.object({
  mes: z.string().regex(/^\d{4}-\d{2}$/, 'Formato esperado: YYYY-MM'),
});

// GET /api/calendario/eventos?mes=YYYY-MM
calendarioRouter.get(
  '/eventos',
  asyncHandler(async (req, res) => {
    const { mes } = mesQuerySchema.parse({ mes: req.query.mes });
    const [anioStr, mesStr] = mes.split('-');
    const anio = Number(anioStr);
    const mesNum = Number(mesStr);

    const [pagos] = await db.query<RowDataPacket[]>(
      `SELECT
         id,
         'pago' AS tipo,
         DATE(
           CONCAT(?, '-', ?, '-',
             LPAD(LEAST(dia_del_mes, DAY(LAST_DAY(CONCAT(?, '-', ?, '-01')))), 2, '0')
           )
         ) AS fecha,
         nombre AS titulo,
         monto_estimado AS monto,
         NULL AS resuelto
       FROM pagos_recurrentes
       WHERE activo = 1`,
      [anio, mesStr, anio, mesStr]
    );

    const [compras] = await db.query<RowDataPacket[]>(
      `SELECT
         id,
         'compra' AS tipo,
         proxima_alerta AS fecha,
         descripcion AS titulo,
         (cantidad * precio) AS monto,
         NULL AS resuelto
       FROM compras_frecuencia
       WHERE activo = 1
         AND proxima_alerta IS NOT NULL
         AND YEAR(proxima_alerta) = ? AND MONTH(proxima_alerta) = ?`,
      [anio, mesNum]
    );

    const [incumplimientos] = await db.query<RowDataPacket[]>(
      `SELECT
         c.id,
         'incumplimiento' AS tipo,
         c.fecha,
         CONCAT('Cuadro 2 — ', t.nombre) AS titulo,
         NULL AS monto,
         c.resuelto
       FROM cuadro2_activaciones c
       JOIN turnos t ON t.id = c.turno_id
       WHERE YEAR(c.fecha) = ? AND MONTH(c.fecha) = ?`,
      [anio, mesNum]
    );

    // Fechas que el administrador programó a mano (llegada de un proveedor, reunión…)
    const [agenda] = await db.query<RowDataPacket[]>(
      `SELECT id, 'evento' AS tipo, fecha, titulo, NULL AS monto, hecho AS resuelto,
              TIME_FORMAT(hora, '%H:%i') AS hora, nota, avisar_dias
         FROM agenda_eventos
        WHERE YEAR(fecha) = ? AND MONTH(fecha) = ?`,
      [anio, mesNum]
    );

    const eventos = [...pagos, ...compras, ...incumplimientos, ...agenda].sort((a, b) =>
      String(a.fecha).localeCompare(String(b.fecha))
    );

    res.json(eventos);
  })
);

// ============================================================================
// Agenda del administrador — fechas propias con aviso opcional por correo
// ============================================================================
const agendaSchema = z.object({
  titulo: z.string().trim().min(1, 'Escribe qué quieres recordar').max(120),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida').refine((f) => !Number.isNaN(Date.parse(`${f}T00:00:00Z`)) && new Date(`${f}T00:00:00Z`).toISOString().startsWith(f), 'Fecha inválida'),
  hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida (HH:MM)').nullable().optional(),
  nota: z.string().trim().max(500).nullable().optional(),
  // null = sin correo · 0 = el mismo día · N = desde N días antes
  avisar_dias: z.number().int().min(0).max(30).nullable().optional(),
  hecho: z.boolean().optional(),
});

calendarioRouter.post(
  '/agenda',
  asyncHandler(async (req, res) => {
    const d = agendaSchema.parse(req.body);
    const [r] = await db.query<ResultSetHeader>(
      'INSERT INTO agenda_eventos (titulo, fecha, hora, nota, avisar_dias, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
      [d.titulo, d.fecha, d.hora || null, d.nota || null, d.avisar_dias ?? null, req.user!.userId]
    );
    res.status(201).json({ ok: true, id: r.insertId });
  })
);

calendarioRouter.put(
  '/agenda/:id',
  asyncHandler(async (req, res) => {
    const d = agendaSchema.partial().parse(req.body);
    const mapa: Record<string, unknown> = {};
    if (d.titulo !== undefined) mapa.titulo = d.titulo;
    if (d.fecha !== undefined) mapa.fecha = d.fecha;
    if (d.hora !== undefined) mapa.hora = d.hora || null;
    if (d.nota !== undefined) mapa.nota = d.nota || null;
    if (d.avisar_dias !== undefined) mapa.avisar_dias = d.avisar_dias;
    if (d.hecho !== undefined) mapa.hecho = d.hecho ? 1 : 0;
    const campos = Object.keys(mapa);
    if (campos.length === 0) { res.json({ ok: true }); return; }
    const [r] = await db.query<ResultSetHeader>(
      `UPDATE agenda_eventos SET ${campos.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...campos.map((c) => mapa[c]), Number(req.params.id)]
    );
    if (r.affectedRows === 0) throw new NotFoundError('Esa fecha ya no existe');
    res.json({ ok: true });
  })
);

calendarioRouter.delete(
  '/agenda/:id',
  asyncHandler(async (req, res) => {
    const [r] = await db.query<ResultSetHeader>('DELETE FROM agenda_eventos WHERE id = ?', [Number(req.params.id)]);
    if (r.affectedRows === 0) throw new NotFoundError('Esa fecha ya no existe');
    res.json({ ok: true });
  })
);

// Estado del correo (a quién le llegan los avisos, sin mostrar la dirección completa) y envío manual
calendarioRouter.get(
  '/avisos/estado',
  asyncHandler(async (_req, res) => {
    const destinos = await destinatariosAdmin();
    res.json({ correo_configurado: correoConfigurado(), destinos: destinos.map(ocultarCorreo) });
  })
);

calendarioRouter.post(
  '/avisos/enviar',
  asyncHandler(async (_req, res) => {
    // Desde el botón: se envía aunque ya se hubiera enviado hoy, y si no hay nada pendiente manda un correo de prueba
    res.json(await enviarResumenDiario({ forzar: true, prueba: true }));
  })
);

// ============================================================================
// Actividades diarias de Admin — checklist simple, mismo patrón que el de
// recepción, guiado con checkboxes.
// ============================================================================

calendarioRouter.get(
  '/checklist-admin/hoy',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         ci.id AS item_id,
         ci.clave,
         ci.etiqueta,
         COALESCE(cd.completado, 0) AS completado,
         cd.notas,
         cd.completado_en,
         u.nombres AS completado_por_nombre
       FROM admin_checklist_items ci
       LEFT JOIN admin_checklist_diario cd
         ON cd.item_id = ci.id AND cd.fecha = CURDATE()
       LEFT JOIN usuarios u ON u.id = cd.completado_por
       WHERE ci.activo = 1
       ORDER BY ci.orden`
    );
    res.json(rows);
  })
);

const marcarAdminSchema = z.object({
  item_id: z.number().int().positive(),
  completado: z.boolean(),
});

calendarioRouter.post(
  '/checklist-admin/marcar',
  asyncHandler(async (req, res) => {
    const data = marcarAdminSchema.parse(req.body);
    const hoy = hoyLocal();

    await db.query(
      `INSERT INTO admin_checklist_diario (item_id, fecha, completado, completado_por, completado_en)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         completado = VALUES(completado),
         completado_por = VALUES(completado_por),
         completado_en = VALUES(completado_en)`,
      [
        data.item_id,
        hoy,
        data.completado ? 1 : 0,
        data.completado ? req.user!.userId : null,
        data.completado ? new Date() : null,
      ]
    );

    res.json({ ok: true });
  })
);

// ============================================================================
// Resumen de actividades del personal — junta el estado de HOY de
// recepción, limpieza y lavandería en una sola respuesta, para que admin
// vea todo de un vistazo sin entrar a cada módulo por separado.
// ============================================================================

calendarioRouter.get(
  '/resumen-personal',
  asyncHandler(async (_req, res) => {
    // Recepción: 4 turnos, cada uno con sus 5 ítems
    const [recepcionRows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id, t.nombre AS turno_nombre,
         COUNT(ci.id) AS total,
         SUM(COALESCE(rcd.completado, 0)) AS hechos
       FROM turnos t
       CROSS JOIN recepcion_checklist_items ci
       LEFT JOIN recepcion_checklist_diario rcd
         ON rcd.turno_id = t.id AND rcd.item_id = ci.id AND rcd.fecha = CURDATE()
       WHERE t.area = 'recepcion' AND ci.activo = 1
       GROUP BY t.id, t.nombre, t.orden
       ORDER BY t.orden`
    );

    // Limpieza: usa la misma lógica de cuota (fija o dinámica) ya construida
    const [limpiezaRows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id,
         t.nombre AS turno_nombre,
         COALESCE(cl.cantidad_objetivo, COUNT(lr.id)) AS objetivo,
         SUM(CASE WHEN lr.estado IN ('completada_por_limpieza','validada_por_recepcion') THEN 1 ELSE 0 END) AS hechos
       FROM turnos t
       LEFT JOIN cuota_limpieza cl ON cl.turno_id = t.id
       LEFT JOIN limpieza_registros lr
         ON DATE(lr.fecha_creacion) = CURDATE()
         AND (
           (t.hora_inicio < t.hora_fin AND TIME(lr.fecha_creacion) BETWEEN t.hora_inicio AND t.hora_fin)
           OR
           (t.hora_inicio > t.hora_fin AND (TIME(lr.fecha_creacion) >= t.hora_inicio OR TIME(lr.fecha_creacion) <= t.hora_fin))
         )
       WHERE t.area = 'limpieza'
       GROUP BY t.id, t.nombre, t.orden, cl.cantidad_objetivo
       ORDER BY t.orden`
    );

    // Lavandería: un solo turno, 5 ítems fijos
    const [lavanderiaRows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id, t.nombre AS turno_nombre,
         COUNT(ci.id) AS total,
         SUM(COALESCE(lcd.completado, 0)) AS hechos
       FROM turnos t
       CROSS JOIN lavanderia_checklist_items ci
       LEFT JOIN lavanderia_checklist_diario lcd
         ON lcd.turno_id = t.id AND lcd.item_id = ci.id AND lcd.fecha = CURDATE()
       WHERE t.area = 'lavanderia' AND ci.activo = 1
       GROUP BY t.id, t.nombre, t.orden
       ORDER BY t.orden`
    );

    res.json({
      recepcion: recepcionRows.map((r) => ({
        turno_id: r.turno_id,
        turno_nombre: r.turno_nombre,
        total: Number(r.total),
        hechos: Number(r.hechos),
      })),
      limpieza: limpiezaRows.map((r) => ({
        turno_id: r.turno_id,
        turno_nombre: r.turno_nombre,
        total: Number(r.objetivo),
        hechos: Number(r.hechos),
      })),
      lavanderia: lavanderiaRows.map((r) => ({
        turno_id: r.turno_id,
        turno_nombre: r.turno_nombre,
        total: Number(r.total),
        hechos: Number(r.hechos),
      })),
    });
  })
);

// ============================================================================
// Ventas por turno — junta cobros (hospedaje) + ventas_productos (tienda)
// agrupados por la ventana horaria de cada turno de recepción, hoy.
// ============================================================================

calendarioRouter.get(
  '/ventas-por-turno',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id,
         t.nombre AS turno_nombre,
         COALESCE((
           SELECT SUM(c.monto) FROM cobros c
           WHERE c.anulado = 0 AND DATE(c.fecha) = CURDATE()
             AND (
               (t.hora_inicio < t.hora_fin AND TIME(c.fecha) BETWEEN t.hora_inicio AND t.hora_fin)
               OR (t.hora_inicio > t.hora_fin AND (TIME(c.fecha) >= t.hora_inicio OR TIME(c.fecha) <= t.hora_fin))
             )
         ), 0)
         +
         COALESCE((
           SELECT SUM(v.subtotal) FROM ventas_productos v
           WHERE v.pagado = 1 AND DATE(v.fecha_venta) = CURDATE()
             AND (
               (t.hora_inicio < t.hora_fin AND TIME(v.fecha_venta) BETWEEN t.hora_inicio AND t.hora_fin)
               OR (t.hora_inicio > t.hora_fin AND (TIME(v.fecha_venta) >= t.hora_inicio OR TIME(v.fecha_venta) <= t.hora_fin))
             )
         ), 0) AS total
       FROM turnos t
       WHERE t.area = 'recepcion'
       ORDER BY t.orden`
    );

    res.json(rows.map((r) => ({ turno_id: r.turno_id, turno_nombre: r.turno_nombre, total: Number(r.total) })));
  })
);
