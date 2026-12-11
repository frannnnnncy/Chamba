// ============================================================================
// comprasInsumos.routes.ts — RF-07, RF-08, RF-34
// UBICACIÓN: backend/src/routes/comprasInsumos.routes.ts (reemplaza el anterior)
// Ajustado al esquema REAL verificado en producción:
//   - compras_frecuencia: descripcion, cantidad, unidad, precio,
//     frecuencia ENUM('dias_5','2x_semana','mensual','semestral','anual'),
//     categoria ENUM('insumos_limpieza','papeleria','gas','recepcion','otros'),
//     ultima_compra, proxima_alerta (columna guardada, no calculada al vuelo)
//   - pagos_recurrentes: igual a lo asumido (sin cambios)
//   - pagos_recurrentes_registro: faltaba, la crea la migración aparte
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';
import { hoyLocal } from '../utils/fecha.js';

export const comprasInsumosRouter = Router();
comprasInsumosRouter.use(requireAuth, requireRole('admin'));

// ============================================================================
// Pagos recurrentes (RF-07) — sin cambios respecto a la versión anterior
// ============================================================================

comprasInsumosRouter.get(
  '/pagos',
  asyncHandler(async (_req, res) => {
    const mesActual = hoyLocal().slice(0, 7);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT p.*, r.fecha_pago, r.monto_pagado,
              CASE WHEN r.id IS NOT NULL THEN 1 ELSE 0 END AS pagado_este_mes
       FROM pagos_recurrentes p
       LEFT JOIN pagos_recurrentes_registro r
         ON r.pago_id = p.id AND r.mes_anio = ?
       WHERE p.activo = 1
       ORDER BY p.dia_del_mes`,
      [mesActual]
    );
    res.json(rows);
  })
);

const registrarPagoSchema = z.object({
  pago_id: z.number().int().positive(),
  monto_pagado: z.number().min(0).nullable().optional(),
});

const pagoUpsertSchema = z.object({
  nombre: z.string().min(1).max(150),
  dia_del_mes: z.number().int().min(1).max(31),
  monto_estimado: z.number().min(0).nullable().optional(),
  dias_antelacion_alerta: z.number().int().min(0).default(3),
  notas: z.string().max(500).nullable().optional(),
});

// Nuevo servicio/pago recurrente (ej. luz, agua, internet)
comprasInsumosRouter.post(
  '/pagos',
  asyncHandler(async (req, res) => {
    const data = pagoUpsertSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO pagos_recurrentes (nombre, dia_del_mes, monto_estimado, dias_antelacion_alerta, notas, activo)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [data.nombre, data.dia_del_mes, data.monto_estimado ?? null, data.dias_antelacion_alerta, data.notas ?? null]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

comprasInsumosRouter.put(
  '/pagos/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = pagoUpsertSchema.partial().parse(req.body);
    const campos = Object.keys(data);
    if (campos.length === 0) {
      res.json({ ok: true });
      return;
    }
    const sets = campos.map((c) => `${c} = ?`).join(', ');
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE pagos_recurrentes SET ${sets} WHERE id = ?`,
      [...campos.map((c) => (data as any)[c]), id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Servicio no encontrado');
    res.json({ ok: true });
  })
);

comprasInsumosRouter.post(
  '/pagos/registrar',
  asyncHandler(async (req, res) => {
    const data = registrarPagoSchema.parse(req.body);
    const hoy = hoyLocal();
    const mesActual = hoy.slice(0, 7);
    try {
      await db.query<ResultSetHeader>(
        `INSERT INTO pagos_recurrentes_registro (pago_id, mes_anio, fecha_pago, monto_pagado, registrado_por)
         VALUES (?, ?, ?, ?, ?)`,
        [data.pago_id, mesActual, hoy, data.monto_pagado ?? null, req.user!.userId]
      );
    } catch (e: any) {
      if (e.code === 'ER_DUP_ENTRY') {
        res.status(400).json({ error: 'Este pago ya fue registrado este mes' });
        return;
      }
      throw e;
    }
    res.status(201).json({ ok: true });
  })
);

// ============================================================================
// Compras por frecuencia (RF-08, RF-34) — ajustado al esquema real
// ============================================================================

comprasInsumosRouter.get(
  '/compras',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         id,
         descripcion,
         cantidad,
         unidad,
         precio,
         frecuencia,
         categoria,
         ultima_compra,
         proxima_alerta,
         stock_id,
         activo
       FROM compras_frecuencia
       WHERE activo = 1
       ORDER BY descripcion`
    );
    res.json(rows);
  })
);

const FRECUENCIAS = ['dias_5', '2x_semana', 'mensual', 'semestral', 'anual'] as const;
const CATEGORIAS = ['insumos_limpieza', 'papeleria', 'gas', 'recepcion', 'otros'] as const;

const comprasUpsertSchema = z.object({
  descripcion: z.string().min(1).max(150),
  cantidad: z.number().positive(),
  unidad: z.string().min(1).max(30),
  precio: z.number().min(0).nullable().optional(),
  frecuencia: z.enum(FRECUENCIAS),
  categoria: z.enum(CATEGORIAS).default('otros'),
  /** Insumo del almacén al que se suma la cantidad cuando se marca como comprado */
  stock_id: z.number().int().positive().nullable().optional(),
});

comprasInsumosRouter.post(
  '/compras',
  asyncHandler(async (req, res) => {
    const data = comprasUpsertSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO compras_frecuencia (descripcion, cantidad, unidad, precio, frecuencia, categoria, stock_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [data.descripcion, data.cantidad, data.unidad, data.precio ?? null, data.frecuencia, data.categoria, data.stock_id ?? null]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

comprasInsumosRouter.put(
  '/compras/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = comprasUpsertSchema.partial().parse(req.body);
    const campos = Object.keys(data);
    if (campos.length === 0) {
      res.json({ ok: true });
      return;
    }
    const sets = campos.map((c) => `${c} = ?`).join(', ');
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE compras_frecuencia SET ${sets} WHERE id = ?`,
      [...campos.map((c) => (data as any)[c]), id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Artículo no encontrado');
    res.json({ ok: true });
  })
);

// Marca la compra como realizada hoy: actualiza ultima_compra Y calcula/guarda
// proxima_alerta según la frecuencia (columna guardada, no calculada al vuelo)
comprasInsumosRouter.post(
  '/compras/:id/marcar-comprado',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [fila] = await db.query<RowDataPacket[]>(
      'SELECT stock_id, cantidad, descripcion FROM compras_frecuencia WHERE id = ?',
      [id]
    );
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE compras_frecuencia
       SET ultima_compra = CURDATE(),
           proxima_alerta = CASE frecuencia
             WHEN 'dias_5' THEN DATE_ADD(CURDATE(), INTERVAL 5 DAY)
             WHEN '2x_semana' THEN DATE_ADD(CURDATE(), INTERVAL 3 DAY)
             WHEN 'mensual' THEN DATE_ADD(CURDATE(), INTERVAL 1 MONTH)
             WHEN 'semestral' THEN DATE_ADD(CURDATE(), INTERVAL 6 MONTH)
             WHEN 'anual' THEN DATE_ADD(CURDATE(), INTERVAL 1 YEAR)
           END
       WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Artículo no encontrado');

    // Si la compra está ligada a un insumo del almacén, lo que llegó se suma solo al stock
    let stockSumado: { nombre: string; cantidad: number; stock_actual: number } | null = null;
    if (fila[0]?.stock_id) {
      const [u] = await db.query<ResultSetHeader>(
        'UPDATE almacen_stock SET cantidad_actual = cantidad_actual + ? WHERE id = ?',
        [Number(fila[0].cantidad), fila[0].stock_id]
      );
      if (u.affectedRows > 0) {
        const [s] = await db.query<RowDataPacket[]>('SELECT nombre, cantidad_actual FROM almacen_stock WHERE id = ?', [fila[0].stock_id]);
        if (s[0]) stockSumado = { nombre: String(s[0].nombre), cantidad: Number(fila[0].cantidad), stock_actual: Number(s[0].cantidad_actual) };
      }
    }
    res.json({ ok: true, stock_sumado: stockSumado });
  })
);
