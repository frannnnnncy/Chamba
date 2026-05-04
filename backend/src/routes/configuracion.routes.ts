import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const configuracionRouter = Router();

configuracionRouter.use(requireAuth);

// GET /api/configuracion - todas las claves
configuracionRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT clave, valor, descripcion FROM configuracion_hotel ORDER BY clave'
    );
    res.json(rows);
  })
);

// PUT /api/configuracion/:clave - actualizar (solo admin)
const updateSchema = z.object({
  valor: z.string().max(500),
});

configuracionRouter.put(
  '/:clave',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { clave } = req.params;
    const { valor } = updateSchema.parse(req.body);

    await db.query(
      `INSERT INTO configuracion_hotel (clave, valor)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
      [clave, valor]
    );

    res.json({ clave, valor });
  })
);
