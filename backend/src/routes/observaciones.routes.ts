// ============================================================================
// observaciones.routes.ts — Observaciones diarias por turno (general)
// UBICACIÓN: backend/src/routes/observaciones.routes.ts
// Regístralo en index.ts:
//   import { observacionesRouter } from './routes/observaciones.routes.js';
//   app.use('/api/observaciones', observacionesRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

export const observacionesRouter = Router();
observacionesRouter.use(requireAuth);

const areaEnum = z.enum(['recepcion', 'limpieza', 'lavanderia']);

observacionesRouter.get(
  '/hoy',
  asyncHandler(async (req, res) => {
    const area = areaEnum.parse(req.query.area);
    const turnoId = Number(req.query.turno_id);

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT o.notas, o.actualizado_en, u.nombres AS actualizado_por_nombre
       FROM turno_observaciones_diarias o
       LEFT JOIN usuarios u ON u.id = o.actualizado_por
       WHERE o.area = ? AND o.turno_id = ? AND o.fecha = CURDATE()
       LIMIT 1`,
      [area, turnoId]
    );

    res.json(rows[0] ?? { notas: '', actualizado_en: null, actualizado_por_nombre: null });
  })
);

const guardarSchema = z.object({
  area: areaEnum,
  turno_id: z.number().int().positive(),
  notas: z.string().max(2000),
});

observacionesRouter.post(
  '/hoy',
  asyncHandler(async (req, res) => {
    const data = guardarSchema.parse(req.body);
    const hoy = new Date().toISOString().slice(0, 10);

    await db.query(
      `INSERT INTO turno_observaciones_diarias (area, turno_id, fecha, notas, actualizado_por, actualizado_en)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         notas = VALUES(notas),
         actualizado_por = VALUES(actualizado_por),
         actualizado_en = VALUES(actualizado_en)`,
      [data.area, data.turno_id, hoy, data.notas, req.user!.userId]
    );

    res.json({ ok: true });
  })
);
