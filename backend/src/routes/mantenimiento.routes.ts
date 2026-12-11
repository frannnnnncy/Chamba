// ============================================================================
// mantenimiento.routes.ts — RF-32: Mantenimiento mensual/anual por habitación
// UBICACIÓN: backend/src/routes/mantenimiento.routes.ts
// Regístralo en index.ts:
//   import { mantenimientoRouter } from './routes/mantenimiento.routes.js';
//   app.use('/api/mantenimiento', mantenimientoRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { hoyLocal } from '../utils/fecha.js';

export const mantenimientoRouter = Router();
mantenimientoRouter.use(requireAuth);

// GET /api/mantenimiento/tareas — catálogo de tareas
mantenimientoRouter.get(
  '/tareas',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM mantenimiento_tareas WHERE activo = 1 ORDER BY periodicidad, nombre`
    );
    res.json(rows);
  })
);

// GET /api/mantenimiento/estado — por cada habitación y tarea, cuándo fue la
// última vez y si ya está vencida (nunca hecha = vencida desde el día 1)
mantenimientoRouter.get(
  '/estado',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         h.id AS habitacion_id, h.numero AS habitacion_numero,
         t.id AS tarea_id, t.nombre AS tarea_nombre, t.periodicidad,
         ult.fecha_realizado, ult.fecha_proxima,
         CASE WHEN ult.fecha_proxima IS NULL OR ult.fecha_proxima < CURDATE() THEN 1 ELSE 0 END AS vencido
       FROM habitaciones h
       CROSS JOIN mantenimiento_tareas t
       LEFT JOIN (
         SELECT mr1.habitacion_id, mr1.tarea_id, mr1.fecha_realizado, mr1.fecha_proxima
         FROM mantenimiento_registro mr1
         INNER JOIN (
           SELECT habitacion_id, tarea_id, MAX(fecha_realizado) AS max_fecha
           FROM mantenimiento_registro
           GROUP BY habitacion_id, tarea_id
         ) ult2 ON ult2.habitacion_id = mr1.habitacion_id
               AND ult2.tarea_id = mr1.tarea_id
               AND ult2.max_fecha = mr1.fecha_realizado
       ) ult ON ult.habitacion_id = h.id AND ult.tarea_id = t.id
       WHERE h.activo = TRUE AND t.activo = 1
       ORDER BY h.numero, t.periodicidad, t.nombre`
    );
    res.json(rows);
  })
);

// POST /api/mantenimiento/registro — marcar una tarea como realizada hoy
const registroSchema = z.object({
  habitacion_id: z.number().int().positive(),
  tarea_id: z.number().int().positive(),
  fecha_realizado: z.string().optional(), // YYYY-MM-DD, por defecto hoy
  notas: z.string().max(500).nullable().optional(),
});

const MESES_POR_PERIODICIDAD: Record<string, number> = {
  mensual: 1,
  semestral: 6,
  anual: 12,
};

mantenimientoRouter.post(
  '/registro',
  asyncHandler(async (req, res) => {
    const data = registroSchema.parse(req.body);

    const [tareaRows] = await db.query<RowDataPacket[]>(
      'SELECT periodicidad FROM mantenimiento_tareas WHERE id = ?',
      [data.tarea_id]
    );
    const periodicidad = tareaRows[0]?.periodicidad ?? 'mensual';
    const meses = MESES_POR_PERIODICIDAD[periodicidad] ?? 1;
    const fecha = data.fecha_realizado ?? hoyLocal();

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO mantenimiento_registro
         (habitacion_id, tarea_id, fecha_realizado, fecha_proxima, realizado_por, notas)
       VALUES (?, ?, ?, DATE_ADD(?, INTERVAL ? MONTH), ?, ?)`,
      [data.habitacion_id, data.tarea_id, fecha, fecha, meses, req.user!.userId, data.notas ?? null]
    );

    // Si había una asignación pendiente para esta misma habitación/tarea, la cerramos
    await db.query(
      `UPDATE mantenimiento_asignaciones SET completada = 1
       WHERE habitacion_id = ? AND tarea_id = ? AND completada = 0`,
      [data.habitacion_id, data.tarea_id]
    );

    res.status(201).json({ id: result.insertId, ok: true });
  })
);

// POST /api/mantenimiento/asignar — asignar una tarea a un trabajador
const asignarSchema = z.object({
  habitacion_id: z.number().int().positive(),
  tarea_id: z.number().int().positive(),
  asignado_a: z.number().int().positive(),
  notas: z.string().max(255).nullable().optional(),
});

mantenimientoRouter.post(
  '/asignar',
  asyncHandler(async (req, res) => {
    const data = asignarSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO mantenimiento_asignaciones (habitacion_id, tarea_id, asignado_a, asignado_por, notas)
       VALUES (?, ?, ?, ?, ?)`,
      [data.habitacion_id, data.tarea_id, data.asignado_a, req.user!.userId, data.notas ?? null]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

// GET /api/mantenimiento/asignaciones-pendientes — asignaciones sin completar
mantenimientoRouter.get(
  '/asignaciones-pendientes',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ma.*, h.numero AS habitacion_numero, t.nombre AS tarea_nombre,
              CONCAT(u.nombres, ' ', u.apellidos) AS asignado_a_nombre
       FROM mantenimiento_asignaciones ma
       JOIN habitaciones h ON h.id = ma.habitacion_id
       JOIN mantenimiento_tareas t ON t.id = ma.tarea_id
       JOIN usuarios u ON u.id = ma.asignado_a
       WHERE ma.completada = 0
       ORDER BY ma.fecha_asignada DESC`
    );
    res.json(rows);
  })
);

// ============================================================================
// Actividades de mantenimiento para el PERSONAL DE LIMPIEZA
// GET /api/mantenimiento/mis-tareas — lo que le toca hoy a quien trabaja: las actividades de las
// habitaciones que tiene asignadas hoy y que ya vencen (o vencen en los próximos 7 días), más lo
// que el administrador le asignó a mano. El administrador conserva el control (asigna, agrega y quita).
// ============================================================================
mantenimientoRouter.get(
  '/mis-tareas',
  requireRole('admin', 'limpieza'),
  asyncHandler(async (req, res) => {
    const uid = req.user!.userId;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT h.id AS habitacion_id, h.numero AS habitacion_numero, h.piso,
              t.id AS tarea_id, t.nombre AS tarea_nombre, t.periodicidad,
              ult.fecha_realizado, ult.fecha_proxima,
              CASE WHEN ult.fecha_proxima IS NULL OR ult.fecha_proxima < CURDATE() THEN 1 ELSE 0 END AS vencido,
              EXISTS (SELECT 1 FROM mantenimiento_asignaciones a
                      WHERE a.habitacion_id = h.id AND a.tarea_id = t.id AND a.completada = 0 AND a.asignado_a = ?) AS asignada
       FROM habitaciones h
       CROSS JOIN mantenimiento_tareas t
       LEFT JOIN (
         SELECT mr.habitacion_id, mr.tarea_id, mr.fecha_realizado, mr.fecha_proxima
         FROM mantenimiento_registro mr
         JOIN (SELECT habitacion_id, tarea_id, MAX(fecha_realizado) AS mx FROM mantenimiento_registro GROUP BY habitacion_id, tarea_id) u
           ON u.habitacion_id = mr.habitacion_id AND u.tarea_id = mr.tarea_id AND u.mx = mr.fecha_realizado
       ) ult ON ult.habitacion_id = h.id AND ult.tarea_id = t.id
       WHERE h.activo = TRUE AND t.activo = 1
         AND (
           h.id IN (SELECT habitacion_id FROM limpieza_asignaciones WHERE fecha = CURDATE() AND usuario_id = ?)
           OR EXISTS (SELECT 1 FROM mantenimiento_asignaciones a2
                      WHERE a2.habitacion_id = h.id AND a2.tarea_id = t.id AND a2.completada = 0 AND a2.asignado_a = ?)
         )
       ORDER BY asignada DESC, vencido DESC, ult.fecha_proxima, h.numero, t.nombre`,
      [uid, uid, uid]
    );
    // Lo que nunca se registró no se vuelca todo de golpe: como mucho 2 por habitación (las asignadas a mano siempre)
    const nuncaPorHab = new Map<number, number>();
    const items = rows.filter((r) => {
      if (Number(r.asignada) === 1) return true;
      if (r.fecha_proxima === null) {
        const n = (nuncaPorHab.get(r.habitacion_id) ?? 0) + 1;
        nuncaPorHab.set(r.habitacion_id, n);
        return n <= 2;
      }
      const limite = new Date(); limite.setDate(limite.getDate() + 7);
      return new Date(String(r.fecha_proxima)) <= limite;
    });
    res.json(items.map((r) => ({ ...r, vencido: Number(r.vencido) === 1, asignada: Number(r.asignada) === 1 })));
  })
);

// ----------------------------------------------------------------------------
// Catálogo de actividades (solo administrador): agregar, cambiar y quitar
// ----------------------------------------------------------------------------
const tareaSchema = z.object({
  nombre: z.string().trim().min(3).max(100),
  periodicidad: z.enum(['mensual', 'semestral', 'anual']),
  descripcion: z.string().trim().max(255).nullable().optional(),
});

mantenimientoRouter.post(
  '/tareas',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const d = tareaSchema.parse(req.body);
    const [dup] = await db.query<RowDataPacket[]>('SELECT id, activo FROM mantenimiento_tareas WHERE nombre = ? AND periodicidad = ?', [d.nombre, d.periodicidad]);
    if (dup[0]) {
      if (Number(dup[0].activo) === 1) throw new BadRequestError('Esa actividad ya existe con esa frecuencia');
      await db.query('UPDATE mantenimiento_tareas SET activo = 1, descripcion = ? WHERE id = ?', [d.descripcion ?? null, dup[0].id]);
      res.status(201).json({ id: dup[0].id, ok: true, reactivada: true });
      return;
    }
    const [r] = await db.query<ResultSetHeader>('INSERT INTO mantenimiento_tareas (nombre, periodicidad, descripcion) VALUES (?, ?, ?)', [d.nombre, d.periodicidad, d.descripcion ?? null]);
    res.status(201).json({ id: r.insertId, ok: true });
  })
);

mantenimientoRouter.put(
  '/tareas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const d = tareaSchema.partial().parse(req.body);
    const campos: string[] = [];
    const vals: unknown[] = [];
    if (d.nombre !== undefined) { campos.push('nombre = ?'); vals.push(d.nombre); }
    if (d.periodicidad !== undefined) { campos.push('periodicidad = ?'); vals.push(d.periodicidad); }
    if (d.descripcion !== undefined) { campos.push('descripcion = ?'); vals.push(d.descripcion); }
    if (campos.length === 0) { res.json({ ok: true }); return; }
    const [r] = await db.query<ResultSetHeader>(`UPDATE mantenimiento_tareas SET ${campos.join(', ')} WHERE id = ?`, [...vals, Number(req.params.id)]);
    if (r.affectedRows === 0) throw new NotFoundError('Actividad no encontrada');
    res.json({ ok: true });
  })
);

// "Quitar" = dejar de pedirla (se conserva el historial)
mantenimientoRouter.delete(
  '/tareas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const [r] = await db.query<ResultSetHeader>('UPDATE mantenimiento_tareas SET activo = 0 WHERE id = ?', [Number(req.params.id)]);
    if (r.affectedRows === 0) throw new NotFoundError('Actividad no encontrada');
    res.json({ ok: true });
  })
);
