// ============================================================================
// lavanderia.routes.ts — Módulo de Lavandería
// UBICACIÓN SUGERIDA: backend/src/routes/lavanderia.routes.ts
// Regístralo en index.ts:
//   import { lavanderiaRouter } from './routes/lavanderia.routes.js';
//   app.use('/api/lavanderia', lavanderiaRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const lavanderiaRouter = Router();
lavanderiaRouter.use(requireAuth);

// ============================================================================
// Inventario de lencería
// ============================================================================

lavanderiaRouter.get(
  '/lenceria',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lavanderia_lenceria ORDER BY categoria, tamano, descripcion'
    );
    res.json(rows);
  })
);

const updateLenceriaSchema = z.object({
  cantidad: z.number().int().min(0),
});

lavanderiaRouter.put(
  '/lenceria/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateLenceriaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE lavanderia_lenceria SET cantidad = ? WHERE id = ?',
      [data.cantidad, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Ítem no encontrado');
    res.json({ ok: true });
  })
);

// ============================================================================
// Registro diario
// ============================================================================

lavanderiaRouter.get(
  '/registro/:fecha',
  asyncHandler(async (req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lavanderia_registro_diario WHERE fecha = ?',
      [req.params.fecha]
    );
    res.json(rows[0] ?? null);
  })
);

const registroSchema = z.object({
  fecha: z.string(), // YYYY-MM-DD
  sabanas_recibidas_nochero: z.number().int().min(0).nullable().optional(),
  tendido_completado: z.boolean().optional(),
  hora_tendido: z.string().nullable().optional(), // HH:MM
  agua_verificada: z.boolean().optional(),
  notas: z.string().nullable().optional(),
});

// Crea o actualiza el registro del día (upsert por fecha)
lavanderiaRouter.post(
  '/registro',
  requireRole('admin', 'lavanderia'),
  asyncHandler(async (req, res) => {
    const data = registroSchema.parse(req.body);
    await db.query(
      `INSERT INTO lavanderia_registro_diario
        (fecha, sabanas_recibidas_nochero, tendido_completado, hora_tendido, agua_verificada, notas, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         sabanas_recibidas_nochero = VALUES(sabanas_recibidas_nochero),
         tendido_completado = VALUES(tendido_completado),
         hora_tendido = VALUES(hora_tendido),
         agua_verificada = VALUES(agua_verificada),
         notas = VALUES(notas)`,
      [
        data.fecha,
        data.sabanas_recibidas_nochero ?? null,
        data.tendido_completado ?? false,
        data.hora_tendido ?? null,
        data.agua_verificada ?? false,
        data.notas ?? null,
        req.user!.userId,
      ]
    );
    res.status(201).json({ ok: true });
  })
);

// ============================================================================
// Entrega semanal de insumos
// ============================================================================

lavanderiaRouter.get(
  '/entregas',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT e.*, CONCAT(u.nombres, ' ', u.apellidos) AS entregado_a_nombre
       FROM lavanderia_entrega_insumos e
       JOIN usuarios u ON u.id = e.entregado_a
       ORDER BY e.fecha DESC LIMIT 50`
    );
    res.json(rows);
  })
);

const entregaSchema = z.object({
  fecha: z.string(),
  detergente_kg: z.number().min(0).nullable().optional(),
  jabon_und: z.number().int().min(0).nullable().optional(),
  dawny_und: z.number().int().min(0).nullable().optional(),
  cloro_und: z.number().int().min(0).nullable().optional(),
  ayudin_ml: z.number().int().min(0).nullable().optional(),
  entregado_a: z.number().int().positive(),
});

lavanderiaRouter.post(
  '/entregas',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = entregaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO lavanderia_entrega_insumos
        (fecha, detergente_kg, jabon_und, dawny_und, cloro_und, ayudin_ml, entregado_a, entregado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.fecha,
        data.detergente_kg ?? null,
        data.jabon_und ?? null,
        data.dawny_und ?? null,
        data.cloro_und ?? null,
        data.ayudin_ml ?? null,
        data.entregado_a,
        req.user!.userId,
      ]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);
