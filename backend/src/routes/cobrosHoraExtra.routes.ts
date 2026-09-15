// ============================================================================
// cobrosHoraExtra.routes.ts — Cobro/no-cobro de horas extra con justificación
// UBICACIÓN: backend/src/routes/cobrosHoraExtra.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const cobrosHoraExtraRouter = Router();
cobrosHoraExtraRouter.use(requireAuth);

cobrosHoraExtraRouter.get(
  '/tarifa',
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.query.reserva_id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT te.horas_extra, te.precio
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN tarifas_horas_extra te ON te.tipo_habitacion = h.tipo
       WHERE r.id = ?
       ORDER BY te.horas_extra`,
      [reservaId]
    );
    res.json(rows);
  })
);

const registrarSchema = z.object({
  reserva_id: z.number().int().positive(),
  horas_extra: z.number().int().min(1).max(3),
  monto: z.number().min(0),
  cobrado: z.boolean(),
  justificacion: z.string().min(5, 'La justificación debe tener al menos 5 caracteres').max(1000),
});

cobrosHoraExtraRouter.post(
  '/',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const data = registrarSchema.parse(req.body);
    await db.query(
      `INSERT INTO cobros_hora_extra
         (reserva_id, horas_extra, monto, cobrado, justificacion, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.reserva_id,
        data.horas_extra,
        data.cobrado ? data.monto : 0,
        data.cobrado ? 1 : 0,
        data.justificacion,
        req.user!.userId,
      ]
    );
    res.status(201).json({ ok: true });
  })
);

cobrosHoraExtraRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const fecha = req.query.fecha ? String(req.query.fecha) : null;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         c.id, c.horas_extra, c.monto, c.cobrado, c.justificacion, c.creado_en,
         r.codigo AS reserva_codigo, h.numero AS habitacion_numero,
         CONCAT(u.nombres, ' ', u.apellidos) AS registrado_por_nombre
       FROM cobros_hora_extra c
       JOIN reservas r ON r.id = c.reserva_id
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN usuarios u ON u.id = c.registrado_por
       ${fecha ? 'WHERE DATE(c.creado_en) = ?' : ''}
       ORDER BY c.creado_en DESC`,
      fecha ? [fecha] : []
    );
    res.json(rows);
  })
);
