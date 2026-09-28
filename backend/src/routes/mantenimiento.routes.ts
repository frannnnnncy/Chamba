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
import { requireAuth } from '../middleware/auth.js';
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
