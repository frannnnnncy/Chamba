// ============================================================================
// tarifasHorasSalida.routes.ts — Tarifas por hora de entrada y salida
// UBICACIÓN: backend/src/routes/tarifasHorasSalida.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const tarifasHorasSalidaRouter = Router();
tarifasHorasSalidaRouter.use(requireAuth);

const tipoEnum = z.enum([
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
]);

tarifasHorasSalidaRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const tipo = req.query.tipo ? tipoEnum.parse(req.query.tipo) : null;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_horas_salida
       WHERE activo = 1 ${tipo ? 'AND tipo_habitacion = ?' : ''}
       ORDER BY tipo_habitacion, hora_entrada, hora_salida`,
      tipo ? [tipo] : []
    );
    res.json(rows);
  })
);

const filaSchema = z.object({
  tipo_habitacion: tipoEnum,
  hora_entrada: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  hora_salida: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  /** 1 = la salida es al día siguiente ("hasta mañana 11:00") */
  cruza_dia: z.union([z.boolean(), z.literal(0), z.literal(1)]).default(false),
  precio: z.number().min(0),
});

tarifasHorasSalidaRouter.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = filaSchema.parse(req.body);
    await db.query(
      `INSERT INTO tarifas_horas_salida (tipo_habitacion, hora_entrada, hora_salida, cruza_dia, precio)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE precio = VALUES(precio), activo = 1`,
      [data.tipo_habitacion, data.hora_entrada, data.hora_salida, data.cruza_dia ? 1 : 0, data.precio]
    );
    res.status(201).json({ ok: true });
  })
);

// PUT /api/tarifas-horas-salida/:id (admin) — cambia el precio de una celda de la matriz
tarifasHorasSalidaRouter.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { precio } = z.object({ precio: z.number().min(0) }).parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE tarifas_horas_salida SET precio = ?, activo = 1 WHERE id = ?',
      [precio, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');
    res.json({ ok: true });
  })
);

const loteSchema = z.object({
  tipo_habitacion: tipoEnum,
  hora_entrada: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  filas: z.array(z.object({
    hora_salida: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
    cruza_dia: z.boolean().optional(),
    precio: z.number().min(0),
  })).min(1),
});

tarifasHorasSalidaRouter.post(
  '/lote',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = loteSchema.parse(req.body);
    for (const fila of data.filas) {
      await db.query(
        `INSERT INTO tarifas_horas_salida (tipo_habitacion, hora_entrada, hora_salida, cruza_dia, precio)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE precio = VALUES(precio), activo = 1`,
        [data.tipo_habitacion, data.hora_entrada, fila.hora_salida, fila.cruza_dia ? 1 : 0, fila.precio]
      );
    }
    res.status(201).json({ ok: true, guardadas: data.filas.length });
  })
);

tarifasHorasSalidaRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE tarifas_horas_salida SET activo = 0 WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');
    res.json({ ok: true });
  })
);

tarifasHorasSalidaRouter.get(
  '/precio',
  asyncHandler(async (req, res) => {
    const tipo = tipoEnum.parse(req.query.tipo);
    const entrada = String(req.query.entrada);
    const salida = String(req.query.salida);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT precio FROM tarifas_horas_salida
       WHERE tipo_habitacion = ? AND hora_entrada = ? AND hora_salida = ? AND activo = 1
       LIMIT 1`,
      [tipo, entrada, salida]
    );
    res.json({ precio: rows[0]?.precio ?? null });
  })
);
