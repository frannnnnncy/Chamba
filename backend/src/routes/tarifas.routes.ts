import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const tarifasRouter = Router();
tarifasRouter.use(requireAuth);

// ----------------------------------------------------------------------------
// GET /api/tarifas/franjas - listar tarifas por hora
// ----------------------------------------------------------------------------
tarifasRouter.get(
  '/franjas',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_franjas WHERE activo = TRUE ORDER BY tipo_habitacion, hora_inicio`
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// PUT /api/tarifas/franjas/:id - actualizar precio de una franja (admin)
// ----------------------------------------------------------------------------
const updateFranjaSchema = z.object({
  precio: z.number().min(0).nullable(),
  hora_inicio: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .optional(),
  hora_fin: z
    .string()
    .regex(/^\d{2}:\d{2}(:\d{2})?$/)
    .optional(),
  activo: z.boolean().optional(),
});

tarifasRouter.put(
  '/franjas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateFranjaSchema.parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];
    if (data.precio !== undefined) {
      fields.push('precio = ?');
      values.push(data.precio);
    }
    if (data.hora_inicio !== undefined) {
      fields.push('hora_inicio = ?');
      values.push(data.hora_inicio);
    }
    if (data.hora_fin !== undefined) {
      fields.push('hora_fin = ?');
      values.push(data.hora_fin);
    }
    if (data.activo !== undefined) {
      fields.push('activo = ?');
      values.push(data.activo);
    }

    if (fields.length === 0) {
      res.json({ ok: true, sinCambios: true });
      return;
    }

    values.push(id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE tarifas_franjas SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) {
      throw new NotFoundError('Tarifa no encontrada');
    }

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM tarifas_franjas WHERE id = ?',
      [id]
    );
    res.json(rows[0]);
  })
);

// ----------------------------------------------------------------------------
// GET /api/tarifas/temporadas - lista temporadas con sus tarifas
// ----------------------------------------------------------------------------
tarifasRouter.get(
  '/temporadas',
  asyncHandler(async (_req, res) => {
    const [temporadas] = await db.query<RowDataPacket[]>(
      'SELECT * FROM temporadas WHERE activo = TRUE ORDER BY fecha_inicio'
    );
    const [tarifas] = await db.query<RowDataPacket[]>(
      'SELECT * FROM tarifas_noche_temporada'
    );

    // Agrupar tarifas por temporada
    const tarifasPorTemp = new Map<number, RowDataPacket[]>();
    for (const t of tarifas) {
      const arr = tarifasPorTemp.get(t.temporada_id) ?? [];
      arr.push(t);
      tarifasPorTemp.set(t.temporada_id, arr);
    }

    res.json(
      temporadas.map((t) => ({
        ...t,
        tarifas: tarifasPorTemp.get(t.id) ?? [],
      }))
    );
  })
);

// ----------------------------------------------------------------------------
// PUT /api/tarifas/temporada-precio/:id - editar precio de una temporada
// ----------------------------------------------------------------------------
const tempPrecioSchema = z.object({
  precio: z.number().min(0),
});

tarifasRouter.put(
  '/temporada-precio/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { precio } = tempPrecioSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE tarifas_noche_temporada SET precio = ? WHERE id = ?',
      [precio, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');
    res.json({ ok: true });
  })
);
