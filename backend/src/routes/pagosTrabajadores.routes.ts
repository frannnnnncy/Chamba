// ============================================================================
// pagosTrabajadores.routes.ts — Pagos de sueldos al personal (admin)
//
// Frecuencia generalizada como (unidad, intervalo): p.ej. dias/1 = diario,
// dias/7 = semanal, dias/15 = quincenal, meses/1 = mensual, meses/3 =
// trimestral, meses/6 = semestral, meses/12 = anual, o cualquier combinación
// personalizada (cada N días o cada N meses).
//
// Además de los pagos "regulares" (según la frecuencia configurada), se
// pueden registrar pagos "por horas" para personal de reemplazo — el monto
// siempre lo decide el admin libremente, las horas son solo informativas.
// UBICACIÓN: backend/src/routes/pagosTrabajadores.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const pagosTrabajadoresRouter = Router();
pagosTrabajadoresRouter.use(requireAuth, requireRole('admin'));

// GET /api/pagos-trabajadores — empleados activos con su frecuencia y último pago regular
pagosTrabajadoresRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         u.id AS usuario_id,
         CONCAT(u.nombres, ' ', u.apellidos) AS nombre,
         u.rol,
         c.unidad,
         c.intervalo,
         ultimo.fecha_pago AS ultimo_pago_fecha,
         ultimo.monto_pagado AS ultimo_pago_monto
       FROM usuarios u
       LEFT JOIN pagos_trabajadores_config c ON c.usuario_id = u.id
       LEFT JOIN pagos_trabajadores_registro ultimo
         ON ultimo.id = (
           SELECT r.id FROM pagos_trabajadores_registro r
           WHERE r.usuario_id = u.id AND r.tipo = 'regular'
           ORDER BY r.fecha_pago DESC, r.id DESC
           LIMIT 1
         )
       WHERE u.activo = 1
       ORDER BY u.apellidos, u.nombres`
    );
    res.json(rows);
  })
);

// GET /api/pagos-trabajadores/historial/:usuarioId — historial de pagos de un empleado
pagosTrabajadoresRouter.get(
  '/historial/:usuarioId',
  asyncHandler(async (req, res) => {
    const usuarioId = Number(req.params.usuarioId);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.id, r.usuario_id, r.tipo, r.horas_trabajadas, r.dias_trabajados, r.fecha_pago, r.monto_pagado, r.notas, r.creado_en,
              CONCAT(u.nombres, ' ', u.apellidos) AS registrado_por_nombre
       FROM pagos_trabajadores_registro r
       JOIN usuarios u ON u.id = r.registrado_por
       WHERE r.usuario_id = ?
       ORDER BY r.fecha_pago DESC, r.id DESC`,
      [usuarioId]
    );
    res.json(rows);
  })
);

const configSchema = z.object({
  unidad: z.enum(['horas', 'dias', 'meses']),
  intervalo: z.number().int().positive().max(365).nullable().optional(),
}).refine((data) => data.unidad === 'horas' || (data.intervalo != null && data.intervalo > 0), {
  message: 'intervalo es requerido para unidad dias/meses',
  path: ['intervalo'],
});

// PUT /api/pagos-trabajadores/config/:usuarioId — configurar frecuencia de pago
pagosTrabajadoresRouter.put(
  '/config/:usuarioId',
  asyncHandler(async (req, res) => {
    const usuarioId = Number(req.params.usuarioId);
    const data = configSchema.parse(req.body);
    await db.query(
      `INSERT INTO pagos_trabajadores_config (usuario_id, unidad, intervalo)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE unidad = VALUES(unidad), intervalo = VALUES(intervalo)`,
      [usuarioId, data.unidad, data.unidad === 'horas' ? null : data.intervalo]
    );
    res.json({ ok: true });
  })
);

const registrarSchema = z.object({
  usuario_id: z.number().int().positive(),
  tipo: z.enum(['regular', 'horas', 'dia']).default('regular'),
  monto_pagado: z.number().positive(),
  horas_trabajadas: z.number().positive().max(999).nullable().optional(),
  dias_trabajados: z.number().positive().max(366).nullable().optional(),
  fecha_pago: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notas: z.string().max(255).nullable().optional(),
});

// POST /api/pagos-trabajadores/registrar — registrar un pago realizado
pagosTrabajadoresRouter.post(
  '/registrar',
  asyncHandler(async (req, res) => {
    const data = registrarSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO pagos_trabajadores_registro (usuario_id, tipo, horas_trabajadas, dias_trabajados, fecha_pago, monto_pagado, notas, registrado_por)
       VALUES (?, ?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?)`,
      [
        data.usuario_id,
        data.tipo,
        data.tipo === 'horas' ? data.horas_trabajadas ?? null : null,
        data.tipo === 'dia' ? data.dias_trabajados ?? 1 : null,
        data.fecha_pago || null,
        data.monto_pagado,
        data.notas || null,
        req.user!.userId,
      ]
    );
    res.status(201).json({ ok: true, id: result.insertId });
  })
);

// DELETE /api/pagos-trabajadores/registrar/:id — corregir un pago registrado por error
pagosTrabajadoresRouter.delete(
  '/registrar/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `DELETE FROM pagos_trabajadores_registro WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Registro de pago no encontrado');
    res.json({ ok: true });
  })
);
