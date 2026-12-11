// ============================================================================
// presupuesto.routes.ts — Módulo de Presupuesto / Gastos mensuales
// UBICACIÓN: backend/src/routes/presupuesto.routes.ts
// Regístralo en index.ts:
//   import { presupuestoRouter } from './routes/presupuesto.routes.js';
//   app.use('/api/presupuesto', presupuestoRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError, ConflictError } from '../utils/errors.js';
import { hoyLocal } from '../utils/fecha.js';

export const presupuestoRouter = Router();
presupuestoRouter.use(requireAuth, requireRole('admin'));

const mesAnioSchema = z.string().regex(/^\d{4}-\d{2}$/, 'Formato esperado: YYYY-MM');

// ============================================================================
// Categorías (RF pendiente — catálogo editable, mismo patrón que categorias_tienda)
// ============================================================================

presupuestoRouter.get(
  '/categorias',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM presupuesto_categorias WHERE activo = 1 ORDER BY orden`
    );
    res.json(rows);
  })
);

const categoriaSchema = z.object({
  nombre: z.string().trim().min(1).max(60),
  orden: z.number().int().optional(),
});

presupuestoRouter.post(
  '/categorias',
  asyncHandler(async (req, res) => {
    const data = categoriaSchema.parse(req.body);

    // Si ya existía y se había quitado, se vuelve a activar (el nombre es único)
    const [existentes] = await db.query<RowDataPacket[]>(
      'SELECT id, activo FROM presupuesto_categorias WHERE nombre = ?',
      [data.nombre]
    );
    if (existentes[0]) {
      if (existentes[0].activo) throw new ConflictError('Ya existe una categoría con ese nombre');
      await db.query('UPDATE presupuesto_categorias SET activo = 1 WHERE id = ?', [existentes[0].id]);
      res.status(201).json({ id: existentes[0].id, ok: true, reactivada: true });
      return;
    }

    // Va al final de la lista salvo que se indique otro orden
    let orden = data.orden;
    if (orden === undefined) {
      const [maxFilas] = await db.query<RowDataPacket[]>('SELECT COALESCE(MAX(orden), 0) AS m FROM presupuesto_categorias');
      orden = Number(maxFilas[0]?.m ?? 0) + 1;
    }
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO presupuesto_categorias (nombre, orden) VALUES (?, ?)`,
      [data.nombre, orden]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

// Cambiar el nombre de una categoría
presupuestoRouter.put(
  '/categorias/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { nombre } = z.object({ nombre: z.string().trim().min(1).max(60) }).parse(req.body);
    const [repetida] = await db.query<RowDataPacket[]>(
      'SELECT id FROM presupuesto_categorias WHERE nombre = ? AND id <> ?',
      [nombre, id]
    );
    if (repetida.length > 0) throw new ConflictError('Ya existe una categoría con ese nombre');
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE presupuesto_categorias SET nombre = ? WHERE id = ? AND activo = 1',
      [nombre, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Categoría no encontrada');
    res.json({ ok: true });
  })
);

presupuestoRouter.delete(
  '/categorias/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [enUso] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM presupuesto_gastos WHERE categoria_id = ?
       UNION ALL
       SELECT COUNT(*) FROM presupuesto_metas WHERE categoria_id = ?`,
      [id, id]
    );
    const total = enUso.reduce((sum: number, r: any) => sum + Number(r.n), 0);
    if (total > 0) {
      throw new BadRequestError('No se puede eliminar: esta categoría tiene gastos o metas registradas');
    }
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE presupuesto_categorias SET activo = 0 WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Categoría no encontrada');
    res.json({ ok: true });
  })
);

// ============================================================================
// Resumen del mes: presupuestado vs. gastado por categoría
// ============================================================================

presupuestoRouter.get(
  '/resumen',
  asyncHandler(async (req, res) => {
    const mesAnio = mesAnioSchema.parse(req.query.mes ?? hoyLocal().slice(0, 7));
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         c.id AS categoria_id,
         c.nombre,
         c.orden,
         COALESCE(m.monto_objetivo, 0) AS presupuestado,
         COALESCE(SUM(g.monto), 0) AS gastado,
         COALESCE(m.monto_objetivo, 0) - COALESCE(SUM(g.monto), 0) AS disponible
       FROM presupuesto_categorias c
       LEFT JOIN presupuesto_metas m
         ON m.categoria_id = c.id AND m.mes_anio = ?
       LEFT JOIN presupuesto_gastos g
         ON g.categoria_id = c.id AND DATE_FORMAT(g.fecha, '%Y-%m') = ?
       WHERE c.activo = 1
       GROUP BY c.id, c.nombre, c.orden, m.monto_objetivo
       ORDER BY c.orden`,
      [mesAnio, mesAnio]
    );
    res.json(rows);
  })
);

// ============================================================================
// Metas de inversión por categoría y mes
// ============================================================================

const metaSchema = z.object({
  categoria_id: z.number().int().positive(),
  mes_anio: mesAnioSchema,
  monto_objetivo: z.number().min(0),
});

// Crea o actualiza la meta de una categoría para un mes (upsert)
presupuestoRouter.post(
  '/metas',
  asyncHandler(async (req, res) => {
    const data = metaSchema.parse(req.body);
    await db.query(
      `INSERT INTO presupuesto_metas (categoria_id, mes_anio, monto_objetivo)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE monto_objetivo = VALUES(monto_objetivo)`,
      [data.categoria_id, data.mes_anio, data.monto_objetivo]
    );
    res.status(201).json({ ok: true });
  })
);

// Copia las metas del mes anterior a las categorías que todavía no tienen meta este mes
presupuestoRouter.post(
  '/metas/copiar-mes-anterior',
  asyncHandler(async (req, res) => {
    const { mes_anio } = z.object({ mes_anio: mesAnioSchema }).parse(req.body);
    const [anio = 0, mes = 1] = mes_anio.split('-').map(Number);
    const anterior = new Date(anio, mes - 2, 1);
    const mesAnterior = `${anterior.getFullYear()}-${String(anterior.getMonth() + 1).padStart(2, '0')}`;
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO presupuesto_metas (categoria_id, mes_anio, monto_objetivo)
       SELECT m.categoria_id, ?, m.monto_objetivo
       FROM presupuesto_metas m
       JOIN presupuesto_categorias c ON c.id = m.categoria_id AND c.activo = 1
       WHERE m.mes_anio = ?
         AND NOT EXISTS (SELECT 1 FROM presupuesto_metas x WHERE x.categoria_id = m.categoria_id AND x.mes_anio = ?)`,
      [mes_anio, mesAnterior, mes_anio]
    );
    res.json({ ok: true, copiadas: result.affectedRows, desde: mesAnterior });
  })
);

// ============================================================================
// Gastos — movimientos individuales
// ============================================================================

presupuestoRouter.get(
  '/gastos',
  asyncHandler(async (req, res) => {
    const mesAnio = mesAnioSchema.parse(req.query.mes ?? hoyLocal().slice(0, 7));
    const categoriaId = req.query.categoria_id ? Number(req.query.categoria_id) : null;

    const condiciones = [`DATE_FORMAT(g.fecha, '%Y-%m') = ?`];
    const params: (string | number)[] = [mesAnio];
    if (categoriaId) {
      condiciones.push('g.categoria_id = ?');
      params.push(categoriaId);
    }

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT g.*, c.nombre AS categoria_nombre
       FROM presupuesto_gastos g
       JOIN presupuesto_categorias c ON c.id = g.categoria_id
       WHERE ${condiciones.join(' AND ')}
       ORDER BY g.fecha DESC, g.id DESC`,
      params
    );
    res.json(rows);
  })
);

const gastoSchema = z.object({
  categoria_id: z.number().int().positive(),
  concepto: z.string().min(1).max(150),
  monto: z.number().positive(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado: YYYY-MM-DD'),
});

presupuestoRouter.post(
  '/gastos',
  asyncHandler(async (req, res) => {
    const data = gastoSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO presupuesto_gastos (categoria_id, concepto, monto, fecha, registrado_por)
       VALUES (?, ?, ?, ?, ?)`,
      [data.categoria_id, data.concepto, data.monto, data.fecha, req.user!.userId]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

presupuestoRouter.delete(
  '/gastos/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `DELETE FROM presupuesto_gastos WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Gasto no encontrado');
    res.json({ ok: true });
  })
);
