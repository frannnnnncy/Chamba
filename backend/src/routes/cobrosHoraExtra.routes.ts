// ============================================================================
// cobrosHoraExtra.routes.ts — Cobro/no-cobro de horas extra con justificación
// UBICACIÓN: backend/src/routes/cobrosHoraExtra.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { BadRequestError } from '../utils/errors.js';
import { opcionesTiempoExtra, registrarTiempoExtra } from '../services/tiempoExtraService.js';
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

const metodoPagoEnum = z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia', 'online']);

const registrarSchema = z
  .object({
    reserva_id: z.number().int().positive(),
    modalidad: z.enum(['horas', 'dia_entero', 'manual']).default('horas'),
    horas_extra: z.number().int().min(1).max(12).optional(),
    dias: z.number().int().min(1).max(365).optional(),
    monto: z.number().min(0).optional(),
    cobrado: z.boolean(),
    justificacion: z.string().max(1000).optional(),
    metodo_pago: metodoPagoEnum.optional(),
    numero_operacion: z.string().max(50).nullable().optional(),
    telefono_pago: z.string().max(20).nullable().optional(),
  })
  .refine((d) => d.modalidad !== 'horas' || !!d.horas_extra, {
    message: 'Indica cuántas horas se pasó',
    path: ['horas_extra'],
  });

// GET /api/cobros-hora-extra/opciones?reserva_id= — cuánto se pasó y los precios de las 3 modalidades
cobrosHoraExtraRouter.get(
  '/opciones',
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.query.reserva_id);
    if (!Number.isInteger(reservaId) || reservaId <= 0) throw new BadRequestError('reserva_id inválido');
    res.json(await opcionesTiempoExtra(reservaId));
  })
);

// POST /api/cobros-hora-extra — cobra (o perdona) el tiempo extra de un huésped pasado de hora
cobrosHoraExtraRouter.post(
  '/',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const data = registrarSchema.parse(req.body);
    const resultado = await registrarTiempoExtra(req.user!.userId, req.user!.rol, {
      reserva_id: data.reserva_id,
      modalidad: data.modalidad,
      horas_extra: data.horas_extra,
      dias: data.dias,
      monto: data.monto,
      cobrado: data.cobrado,
      justificacion: data.justificacion,
      pago: data.metodo_pago
        ? { metodo_pago: data.metodo_pago, numero_operacion: data.numero_operacion ?? null, telefono_pago: data.telefono_pago ?? null }
        : undefined,
    });
    res.status(201).json(resultado);
  })
);

cobrosHoraExtraRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const fecha = req.query.fecha ? String(req.query.fecha) : null;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         c.id, c.modalidad, c.horas_extra, c.monto, c.cobrado, c.justificacion, c.creado_en,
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
