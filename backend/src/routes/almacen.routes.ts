// ============================================================================
// almacen.routes.ts — Módulo de Almacén
// UBICACIÓN SUGERIDA: backend/src/routes/almacen.routes.ts
// Regístralo en index.ts:
//   import { almacenRouter } from './routes/almacen.routes.js';
//   app.use('/api/almacen', almacenRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const almacenRouter = Router();
almacenRouter.use(requireAuth);

// ============================================================================
// Stock
// ============================================================================

// GET /api/almacen/stock?area=limpieza  (área es opcional, si no se manda trae todo)
almacenRouter.get(
  '/stock',
  asyncHandler(async (req, res) => {
    const area = typeof req.query.area === 'string' ? req.query.area : null;
    const where = area ? 'WHERE area = ?' : '';
    const params = area ? [area] : [];
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM almacen_stock ${where} ORDER BY area, nombre`,
      params
    );
    res.json(rows);
  })
);

const ajustarStockSchema = z.object({
  cantidad_actual: z.number().min(0),
});

// Ajuste manual de stock (ej. cuando llega una compra nueva del proveedor)
almacenRouter.put(
  '/stock/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = ajustarStockSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE almacen_stock SET cantidad_actual = ? WHERE id = ?',
      [data.cantidad_actual, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Ítem de stock no encontrado');
    res.json({ ok: true });
  })
);

// ============================================================================
// Distribución (entrega de insumos a un trabajador)
// ============================================================================

// GET /api/almacen/distribucion?usuario_id=&desde=&hasta=
almacenRouter.get(
  '/distribucion',
  asyncHandler(async (req, res) => {
    const usuario_id = req.query.usuario_id ? Number(req.query.usuario_id) : null;
    const desde = typeof req.query.desde === 'string' ? req.query.desde : null;
    const hasta = typeof req.query.hasta === 'string' ? req.query.hasta : null;

    const where: string[] = [];
    const params: unknown[] = [];
    if (usuario_id) { where.push('d.usuario_id = ?'); params.push(usuario_id); }
    if (desde) { where.push('d.fecha >= ?'); params.push(desde); }
    if (hasta) { where.push('d.fecha <= ?'); params.push(hasta); }
    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT d.*, CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre,
              s.nombre AS stock_nombre, s.unidad AS stock_unidad, s.area
       FROM almacen_distribucion d
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN almacen_stock s ON s.id = d.stock_id
       ${whereClause}
       ORDER BY d.fecha DESC LIMIT 100`,
      params
    );
    res.json(rows);
  })
);

const distribucionSchema = z.object({
  fecha: z.string(),
  usuario_id: z.number().int().positive(),
  stock_id: z.number().int().positive(),
  cantidad: z.number().positive(),
});

// Registrar entrega — descuenta automáticamente del stock
almacenRouter.post(
  '/distribucion',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = distribucionSchema.parse(req.body);

    const [stockRows] = await db.query<RowDataPacket[]>(
      'SELECT id, cantidad_actual FROM almacen_stock WHERE id = ?',
      [data.stock_id]
    );
    const stock = stockRows[0];
    if (!stock) throw new NotFoundError('Ítem de stock no encontrado');
    if (Number(stock.cantidad_actual) < data.cantidad) {
      throw new BadRequestError(
        `Stock insuficiente. Disponible: ${stock.cantidad_actual}, solicitado: ${data.cantidad}`
      );
    }

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO almacen_distribucion (fecha, usuario_id, stock_id, cantidad, entregado_por)
       VALUES (?, ?, ?, ?, ?)`,
      [data.fecha, data.usuario_id, data.stock_id, data.cantidad, req.user!.userId]
    );

    await db.query(
      'UPDATE almacen_stock SET cantidad_actual = cantidad_actual - ? WHERE id = ?',
      [data.cantidad, data.stock_id]
    );

    res.status(201).json({ id: result.insertId, ok: true });
  })
);
