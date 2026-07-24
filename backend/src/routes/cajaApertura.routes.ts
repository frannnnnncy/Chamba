// ============================================================================
// cajaApertura.routes.ts — RF-04: Conformidad de apertura de caja por turno
// UBICACIÓN: backend/src/routes/cajaApertura.routes.ts
// Regístralo en index.ts:
//   import { cajaAperturaRouter } from './routes/cajaApertura.routes.js';
//   app.use('/api/caja-apertura', cajaAperturaRouter);
//
// A diferencia de caja.routes.ts (que es solo para admin), aquí CUALQUIER
// usuario autenticado puede confirmar la apertura de SU turno — es la
// recepcionista o la de limpieza quien cuenta el dinero al empezar, no el
// administrador.
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { BadRequestError } from '../utils/errors.js';

export const cajaAperturaRouter = Router();
cajaAperturaRouter.use(requireAuth);

// GET /api/caja-apertura/hoy?turno_id=X — saber si ya se abrió ese turno hoy
cajaAperturaRouter.get(
  '/hoy',
  asyncHandler(async (req, res) => {
    const turno_id = Number(req.query.turno_id);
    if (!turno_id) throw new BadRequestError('Falta turno_id');

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ca.*, CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre
       FROM caja_apertura ca
       JOIN usuarios u ON u.id = ca.usuario_id
       WHERE ca.turno_id = ? AND ca.fecha = CURDATE()`,
      [turno_id]
    );

    const [configRows] = await db.query<RowDataPacket[]>(
      `SELECT valor FROM configuracion_hotel WHERE clave = 'monto_apertura_caja'`
    );
    const montoEsperado = Number(configRows[0]?.valor) || 200;

    res.json({
      abierta: rows.length > 0,
      apertura: rows[0] ?? null,
      monto_esperado: montoEsperado,
    });
  })
);

// POST /api/caja-apertura — registrar la conformidad del turno actual
const aperturaSchema = z.object({
  turno_id: z.number().int().positive(),
  monto_contado: z.number().min(0),
  observaciones: z.string().max(500).nullable().optional(),
});

cajaAperturaRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = aperturaSchema.parse(req.body);

    const [configRows] = await db.query<RowDataPacket[]>(
      `SELECT valor FROM configuracion_hotel WHERE clave = 'monto_apertura_caja'`
    );
    const montoEsperado = Number(configRows[0]?.valor) || 200;
    const conforme = data.monto_contado === montoEsperado;

    try {
      await db.query(
        `INSERT INTO caja_apertura (turno_id, usuario_id, fecha, monto_esperado, monto_contado, conforme, observaciones)
         VALUES (?, ?, CURDATE(), ?, ?, ?, ?)`,
        [data.turno_id, req.user!.userId, montoEsperado, data.monto_contado, conforme, data.observaciones ?? null]
      );
    } catch (e: any) {
      if (e.code === 'ER_DUP_ENTRY') {
        throw new BadRequestError('Este turno ya registró su apertura de caja hoy');
      }
      throw e;
    }

    res.status(201).json({
      ok: true,
      conforme,
      diferencia: data.monto_contado - montoEsperado,
    });
  })
);

// GET /api/caja-apertura/mi-turno-actual — determina el turno de recepción
// según la hora actual (sin necesitar permisos de admin, cualquier usuario
// autenticado puede saber "en qué turno estoy ahora").
cajaAperturaRouter.get(
  '/mi-turno-actual',
  asyncHandler(async (_req, res) => {
    const ahora = new Date();
    const hora = ahora.getHours();

    let nombreTurno: string;
    if (hora >= 22 || hora < 7) nombreTurno = 'Nochero';
    else if (hora >= 7 && hora < 12) nombreTurno = 'Mañana';
    else if (hora >= 12 && hora < 17) nombreTurno = 'Tarde';
    else nombreTurno = 'Noche';

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM turnos WHERE area = 'recepcion' AND nombre = ? LIMIT 1`,
      [nombreTurno]
    );

    res.json(rows[0] ?? null);
  })
);
