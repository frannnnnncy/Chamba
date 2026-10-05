// ============================================================================
// categoriasTienda.routes.ts — CRUD de categorías de la tienda
// UBICACIÓN SUGERIDA: backend/src/routes/categoriasTienda.routes.ts
// Luego regístralo en tu app principal (donde montas productosRouter, etc.):
//   import { categoriasTiendaRouter } from './routes/categoriasTienda.routes.js';
//   app.use('/api/categorias-tienda', categoriasTiendaRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const categoriasTiendaRouter = Router();

categoriasTiendaRouter.use(requireAuth);

// GET /api/categorias-tienda — cualquier usuario autenticado puede leerlas
categoriasTiendaRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM categorias_tienda ORDER BY orden ASC, label ASC'
    );
    res.json(rows);
  })
);

// POST /api/categorias-tienda — solo admin, crea una categoría nueva
const createSchema = z.object({
  label: z.string().min(1).max(50),
  orden: z.number().int().optional(),
});

function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quita tildes
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
}

categoriasTiendaRouter.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = createSchema.parse(req.body);
    const value = slugify(data.label);
    if (!value) throw new BadRequestError('Nombre de categoría inválido');

    const [existe] = await db.query<RowDataPacket[]>(
      'SELECT id FROM categorias_tienda WHERE value = ?',
      [value]
    );
    if (existe.length > 0) {
      throw new BadRequestError('Ya existe una categoría con un nombre muy similar');
    }

    const [maxOrden] = await db.query<RowDataPacket[]>(
      'SELECT COALESCE(MAX(orden), 0) AS maxOrden FROM categorias_tienda'
    );
    const orden = data.orden ?? Number(maxOrden[0]?.maxOrden ?? 0) + 1;

    const [result] = await db.query<ResultSetHeader>(
      'INSERT INTO categorias_tienda (value, label, orden) VALUES (?, ?, ?)',
      [value, data.label, orden]
    );
    res.status(201).json({ id: result.insertId, value, label: data.label, orden });
  })
);

// PUT /api/categorias-tienda/:id — solo admin, renombra el label (NO el value interno)
const updateSchema = z.object({
  label: z.string().min(1).max(50).optional(),
  orden: z.number().int().optional(),
});

categoriasTiendaRouter.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateSchema.parse(req.body);

    const [exists] = await db.query<RowDataPacket[]>(
      'SELECT id FROM categorias_tienda WHERE id = ?',
      [id]
    );
    if (exists.length === 0) throw new NotFoundError('Categoría no encontrada');

    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, val] of Object.entries(data)) {
      fields.push(`${key} = ?`);
      values.push(val);
    }
    if (fields.length > 0) {
      values.push(id);
      await db.query(`UPDATE categorias_tienda SET ${fields.join(', ')} WHERE id = ?`, values);
    }

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM categorias_tienda WHERE id = ?',
      [id]
    );
    res.json(rows[0]);
  })
);

// DELETE /api/categorias-tienda/:id — solo admin, falla si hay productos usándola
categoriasTiendaRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT value FROM categorias_tienda WHERE id = ?',
      [id]
    );
    const categoria = rows[0];
    if (!categoria) throw new NotFoundError('Categoría no encontrada');
    const value = categoria.value as string;

    const [enUso] = await db.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM productos WHERE categoria_pos = ?',
      [value]
    );
    const total = Number(enUso[0]?.total ?? 0);
    if (total > 0) {
      throw new BadRequestError(
        `No se puede eliminar: hay ${total} producto(s) en esta categoría. Reasígnalos primero.`
      );
    }

    await db.query('DELETE FROM categorias_tienda WHERE id = ?', [id]);
    res.status(204).send();
  })
);
