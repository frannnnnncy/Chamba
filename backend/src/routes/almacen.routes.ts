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
almacenRouter.use(requireAuth, requireRole('admin'));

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
      `SELECT s.*,
              (SELECT c.id FROM compras_frecuencia c WHERE c.stock_id = s.id AND c.activo = 1 LIMIT 1) AS compra_id
       FROM almacen_stock s ${where.replace('area', 's.area')} ORDER BY s.area, s.nombre`,
      params
    );
    res.json(rows);
  })
);

// Pasar un insumo que se acaba a la lista de Compras (ligado: al marcarlo comprado, el stock sube solo)
const aComprasSchema = z.object({
  cantidad: z.number().positive().max(100000).optional(),
  frecuencia: z.enum(['dias_5', '2x_semana', 'mensual', 'semestral', 'anual']).default('mensual'),
});
const CATEGORIA_POR_AREA: Record<string, string> = { limpieza: 'insumos_limpieza', lavanderia: 'insumos_limpieza', recepcion: 'recepcion' };

almacenRouter.post(
  '/stock/:id/agregar-a-compras',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = aComprasSchema.parse(req.body);
    const [filas] = await db.query<RowDataPacket[]>('SELECT id, area, nombre, unidad, cantidad_actual, umbral_minimo FROM almacen_stock WHERE id = ?', [id]);
    const it = filas[0];
    if (!it) throw new NotFoundError('Insumo no encontrado');
    const [ya] = await db.query<RowDataPacket[]>('SELECT id FROM compras_frecuencia WHERE stock_id = ? AND activo = 1', [id]);
    if (ya[0]) throw new BadRequestError('Ese insumo ya está en la lista de Compras');
    // Sugerencia: lo que falta para tener el doble del mínimo (mínimo 1)
    const sugerida = Math.max(1, Math.ceil(Number(it.umbral_minimo ?? 5) * 2 - Number(it.cantidad_actual)));
    const [r] = await db.query<ResultSetHeader>(
      `INSERT INTO compras_frecuencia (descripcion, cantidad, unidad, frecuencia, categoria, stock_id, proxima_alerta)
       VALUES (?, ?, ?, ?, ?, ?, CURDATE())`,
      [it.nombre, data.cantidad ?? sugerida, it.unidad, data.frecuencia, CATEGORIA_POR_AREA[it.area] ?? 'otros', id]
    );
    res.status(201).json({ ok: true, compra_id: r.insertId, cantidad: data.cantidad ?? sugerida });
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

const nuevoStockSchema = z.object({
  area: z.enum(['limpieza', 'recepcion', 'lavanderia']),
  nombre: z.string().min(1).max(100),
  unidad: z.string().min(1).max(20),
  cantidad_actual: z.number().min(0).default(0),
  umbral_minimo: z.number().min(0).nullable().optional(),
});

// Registrar un nuevo insumo en el catálogo de almacén
almacenRouter.post(
  '/stock',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = nuevoStockSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO almacen_stock (area, nombre, unidad, cantidad_actual, umbral_minimo)
       VALUES (?, ?, ?, ?, ?)`,
      [data.area, data.nombre.trim(), data.unidad.trim(), data.cantidad_actual, data.umbral_minimo ?? null]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

const editarStockSchema = z.object({
  nombre: z.string().min(1).max(100).optional(),
  unidad: z.string().min(1).max(20).optional(),
  umbral_minimo: z.number().min(0).nullable().optional(),
});

// Editar los datos de un insumo (no la cantidad — eso es PUT /stock/:id de arriba)
almacenRouter.put(
  '/stock/:id/detalle',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = editarStockSchema.parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, val] of Object.entries(data)) {
      if (val === undefined) continue;
      fields.push(`${key} = ?`);
      values.push(val);
    }
    if (fields.length === 0) { res.json({ ok: true }); return; }
    values.push(id);

    const [result] = await db.query<ResultSetHeader>(
      `UPDATE almacen_stock SET ${fields.join(', ')} WHERE id = ?`,
      values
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
      `SELECT d.*, CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre, u.rol AS usuario_rol,
              CONCAT(e.nombres, ' ', e.apellidos) AS entregado_por_nombre,
              s.nombre AS stock_nombre, s.unidad AS stock_unidad, s.area
       FROM almacen_distribucion d
       JOIN usuarios u ON u.id = d.usuario_id
       JOIN almacen_stock s ON s.id = d.stock_id
       LEFT JOIN usuarios e ON e.id = d.entregado_por
       ${whereClause}
       ORDER BY d.creado_en DESC, d.id DESC LIMIT 500`,
      params
    );
    res.json(rows);
  })
);

const distribucionSchema = z
  .object({
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    usuario_id: z.number().int().positive(),
    nota: z.string().trim().max(255).nullable().optional(),
    // Una entrega puede llevar varios insumos
    items: z
      .array(z.object({ stock_id: z.number().int().positive(), cantidad: z.number().positive().max(100000) }))
      .min(1)
      .max(30)
      .optional(),
    // Forma antigua (un solo insumo)
    stock_id: z.number().int().positive().optional(),
    cantidad: z.number().positive().optional(),
  })
  .refine((d) => d.items || (d.stock_id && d.cantidad), { message: 'Indica al menos un insumo y su cantidad' });

// Registrar entrega — descuenta automáticamente del stock (todo o nada)
almacenRouter.post(
  '/distribucion',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = distribucionSchema.parse(req.body);
    const items = data.items ?? [{ stock_id: data.stock_id!, cantidad: data.cantidad! }];

    // Un mismo insumo repetido se suma
    const juntos = new Map<number, number>();
    for (const it of items) juntos.set(it.stock_id, (juntos.get(it.stock_id) ?? 0) + it.cantidad);

    const [u] = await db.query<RowDataPacket[]>('SELECT id FROM usuarios WHERE id = ? AND activo = TRUE', [data.usuario_id]);
    if (u.length === 0) throw new NotFoundError('Trabajador no encontrado');

    const lote = `E${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`.toUpperCase().slice(0, 24);
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      for (const [stockId, cantidad] of juntos) {
        const [r] = await conn.query<ResultSetHeader>(
          'UPDATE almacen_stock SET cantidad_actual = cantidad_actual - ? WHERE id = ? AND cantidad_actual >= ?',
          [cantidad, stockId, cantidad]
        );
        if (r.affectedRows === 0) {
          const [e] = await conn.query<RowDataPacket[]>('SELECT nombre, unidad, cantidad_actual FROM almacen_stock WHERE id = ?', [stockId]);
          if (!e[0]) throw new NotFoundError('Ítem de stock no encontrado');
          throw new BadRequestError(
            `Stock insuficiente de ${e[0].nombre}. Disponible: ${Number(e[0].cantidad_actual)} ${e[0].unidad}, pedido: ${cantidad}`
          );
        }
        await conn.query(
          `INSERT INTO almacen_distribucion (fecha, usuario_id, stock_id, cantidad, nota, lote, entregado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [data.fecha, data.usuario_id, stockId, cantidad, data.nota || null, lote, req.user!.userId]
        );
      }
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    res.status(201).json({ ok: true, lote, insumos: juntos.size });
  })
);
