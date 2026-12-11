import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';
import { hoyLocal } from '../utils/fecha.js';

export const tarifasRouter = Router();
tarifasRouter.use(requireAuth);

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: detectar franja activa según hora actual
// ─────────────────────────────────────────────────────────────────────────────
function getFranjaActual(): 'hasta_12' | 'hasta_19' | 'hasta_22' | 'madrugada' {
  const hora = new Date().getHours(); // hora local del servidor
  if (hora >= 5 && hora < 12)  return 'hasta_12';
  if (hora >= 12 && hora < 19) return 'hasta_19';
  if (hora >= 19 && hora < 22) return 'hasta_22';
  return 'madrugada'; // 22:00 - 04:59
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: detectar período especial activo hoy
// ─────────────────────────────────────────────────────────────────────────────
async function getPeriodoActivoHoy(): Promise<RowDataPacket | null> {
  const hoy = hoyLocal(); // YYYY-MM-DD
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT * FROM periodos_especiales
     WHERE activo = 1
       AND fecha_inicio <= ?
       AND fecha_fin >= ?
     ORDER BY fecha_inicio DESC
     LIMIT 1`,
    [hoy, hoy]
  );
  return rows[0] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPER: recargos de períodos especiales activos para una fecha y hora de entrada
// (suman al precio de las estancias por horas; una ventana de horas es opcional)
// ─────────────────────────────────────────────────────────────────────────────
const aMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export async function recargosActivos(fecha: string, hora: string) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT id, nombre, recargo_monto, hora_desde, hora_hasta FROM periodos_especiales
     WHERE activo = 1 AND recargo_monto > 0 AND fecha_inicio <= ? AND fecha_fin >= ?
     ORDER BY fecha_inicio DESC`,
    [fecha, fecha]
  );
  const m = aMin(hora);
  const aplican = rows.filter((r) => {
    if (!r.hora_desde || !r.hora_hasta) return true;
    const d = aMin(String(r.hora_desde));
    const h = aMin(String(r.hora_hasta));
    return d <= h ? m >= d && m < h : m >= d || m < h; // la ventana puede cruzar la medianoche
  });
  return {
    total: aplican.reduce((a, r) => a + Number(r.recargo_monto), 0),
    items: aplican.map((r) => ({ id: r.id, nombre: r.nombre, recargo_monto: Number(r.recargo_monto) })),
  };
}

// GET /api/tarifas/recargos-activos?fecha=2026-12-24&hora=20:00
tarifasRouter.get(
  '/recargos-activos',
  asyncHandler(async (req, res) => {
    const fecha = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/).parse(req.query.fecha ?? hoyLocal());
    const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d/).parse(req.query.hora ?? new Date().toTimeString().slice(0, 5));
    res.json(await recargosActivos(fecha, hora));
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tarifas/precio-actual/:tipoHabitacion
// Devuelve el precio que aplica AHORA para un tipo de habitación
// Usado por Recepción Express para mostrar precio automático
// ─────────────────────────────────────────────────────────────────────────────
tarifasRouter.get(
  '/precio-actual/:tipoHabitacion',
  asyncHandler(async (req, res) => {
    const { tipoHabitacion } = req.params;
    const franja = getFranjaActual();
    const periodo = await getPeriodoActivoHoy();

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_horas
       WHERE tipo_habitacion = ? AND franja = ?`,
      [tipoHabitacion, franja]
    );

    if (!rows[0]) {
      res.json({
        franja,
        periodo: periodo?.tipo ?? 'normal',
        periodo_nombre: periodo?.nombre ?? null,
        precio: null,
        disponible: false,
      });
      return;
    }

    const tarifa = rows[0];

    // Determinar qué columna de precio usar según período activo
    let precio: number | null = tarifa.precio_normal;
    if (periodo) {
      switch (periodo.tipo) {
        case 'semana':
          precio = tarifa.precio_semana ?? tarifa.precio_normal;
          break;
        case 'fiestas':
          precio = tarifa.precio_fiestas ?? tarifa.precio_normal;
          break;
        case 'agosto':
          precio = tarifa.precio_agosto ?? tarifa.precio_normal;
          break;
        case 'personalizado':
          precio = tarifa.precio_fiestas ?? tarifa.precio_normal;
          break;
      }
    }

    const recargo = await recargosActivos(hoyLocal(), new Date().toTimeString().slice(0, 5));
    res.json({
      franja,
      periodo: periodo?.tipo ?? 'normal',
      periodo_nombre: periodo?.nombre ?? null,
      precio: precio !== null ? Number(precio) + recargo.total : null,
      recargo: recargo.total,
      recargo_nombres: recargo.items.map((i) => i.nombre),
      disponible: precio !== null,
    });
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tarifas/horas
// Devuelve todas las tarifas por horas (para panel admin)
// ─────────────────────────────────────────────────────────────────────────────
tarifasRouter.get(
  '/horas',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_horas ORDER BY tipo_habitacion, franja`
    );
    res.json(rows);
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/tarifas/horas/:id
// Actualiza precios de una tarifa por horas (admin)
// ─────────────────────────────────────────────────────────────────────────────
const updateTarifaHoraSchema = z.object({
  precio_normal:  z.number().min(0).nullable().optional(),
  precio_semana:  z.number().min(0).nullable().optional(),
  precio_fiestas: z.number().min(0).nullable().optional(),
  precio_agosto:  z.number().min(0).nullable().optional(),
});

tarifasRouter.put(
  '/horas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateTarifaHoraSchema.parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];

    if (data.precio_normal !== undefined)  { fields.push('precio_normal = ?');  values.push(data.precio_normal); }
    if (data.precio_semana !== undefined)  { fields.push('precio_semana = ?');  values.push(data.precio_semana); }
    if (data.precio_fiestas !== undefined) { fields.push('precio_fiestas = ?'); values.push(data.precio_fiestas); }
    if (data.precio_agosto !== undefined)  { fields.push('precio_agosto = ?');  values.push(data.precio_agosto); }

    if (fields.length === 0) {
      res.json({ ok: true, sinCambios: true });
      return;
    }

    values.push(id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE tarifas_horas SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM tarifas_horas WHERE id = ?', [id]
    );
    res.json(rows[0]);
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/tarifas/periodos
// Lista todos los períodos especiales
// ─────────────────────────────────────────────────────────────────────────────
tarifasRouter.get(
  '/periodos',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM periodos_especiales ORDER BY fecha_inicio DESC`
    );
    res.json(rows);
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/tarifas/periodos
// Crea un nuevo período especial (admin)
// ─────────────────────────────────────────────────────────────────────────────
const createPeriodoSchema = z.object({
  nombre:       z.string().min(1).max(100),
  tipo:         z.enum(['semana', 'fiestas', 'agosto', 'personalizado']),
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fecha_fin:    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activo:       z.boolean().optional().default(true),
  recargo_monto: z.number().min(0).max(10000).optional().default(0),
  hora_desde:   z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  hora_hasta:   z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
});

tarifasRouter.post(
  '/periodos',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = createPeriodoSchema.parse(req.body);

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO periodos_especiales (nombre, tipo, fecha_inicio, fecha_fin, activo, recargo_monto, hora_desde, hora_hasta)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [data.nombre, data.tipo, data.fecha_inicio, data.fecha_fin, data.activo ? 1 : 0, data.recargo_monto, data.hora_desde || null, data.hora_hasta || null]
    );

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM periodos_especiales WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/tarifas/periodos/:id
// Edita o activa/desactiva un período (admin)
// ─────────────────────────────────────────────────────────────────────────────
const updatePeriodoSchema = z.object({
  nombre:       z.string().min(1).max(100).optional(),
  tipo:         z.enum(['semana', 'fiestas', 'agosto', 'personalizado']).optional(),
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  fecha_fin:    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  activo:       z.boolean().optional(),
  recargo_monto: z.number().min(0).max(10000).optional(),
  hora_desde:   z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
  hora_hasta:   z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
});

tarifasRouter.put(
  '/periodos/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updatePeriodoSchema.parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];

    if (data.nombre !== undefined)       { fields.push('nombre = ?');       values.push(data.nombre); }
    if (data.tipo !== undefined)         { fields.push('tipo = ?');         values.push(data.tipo); }
    if (data.fecha_inicio !== undefined) { fields.push('fecha_inicio = ?'); values.push(data.fecha_inicio); }
    if (data.fecha_fin !== undefined)    { fields.push('fecha_fin = ?');    values.push(data.fecha_fin); }
    if (data.activo !== undefined)       { fields.push('activo = ?');       values.push(data.activo ? 1 : 0); }
    if (data.recargo_monto !== undefined) { fields.push('recargo_monto = ?'); values.push(data.recargo_monto); }
    if (data.hora_desde !== undefined)   { fields.push('hora_desde = ?');   values.push(data.hora_desde || null); }
    if (data.hora_hasta !== undefined)   { fields.push('hora_hasta = ?');   values.push(data.hora_hasta || null); }

    if (fields.length === 0) {
      res.json({ ok: true, sinCambios: true });
      return;
    }

    values.push(id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE periodos_especiales SET ${fields.join(', ')} WHERE id = ?`,
      values
    );

    if (result.affectedRows === 0) throw new NotFoundError('Período no encontrado');

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM periodos_especiales WHERE id = ?', [id]
    );
    res.json(rows[0]);
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/tarifas/periodos/:id
// Elimina un período especial (admin)
// ─────────────────────────────────────────────────────────────────────────────
tarifasRouter.delete(
  '/periodos/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      'DELETE FROM periodos_especiales WHERE id = ?', [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Período no encontrado');
    res.json({ ok: true });
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// Temporadas por noche (matrimonial, simple, etc. con precio distinto en
// fiestas patrias, año nuevo, etc.) — usado por "Nueva reserva" al calcular
// el precio de una estancia por_noche vía calcularPrecio().
// ─────────────────────────────────────────────────────────────────────────────

const TIPOS_HABITACION = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
] as const;

// GET /api/tarifas/temporadas — con sus precios por tipo de habitación anidados
tarifasRouter.get(
  '/temporadas',
  asyncHandler(async (_req, res) => {
    const [temporadas] = await db.query<RowDataPacket[]>(
      `SELECT * FROM temporadas ORDER BY fecha_inicio DESC`
    );
    const [tarifas] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_noche_temporada`
    );
    const porTemporada = new Map<number, RowDataPacket[]>();
    for (const t of tarifas) {
      const arr = porTemporada.get(t.temporada_id) ?? [];
      arr.push(t);
      porTemporada.set(t.temporada_id, arr);
    }
    res.json(temporadas.map((t) => ({ ...t, tarifas: porTemporada.get(t.id) ?? [] })));
  })
);

const createTemporadaSchema = z.object({
  nombre: z.string().min(1).max(80),
  tipo: z.enum(['regular', 'fiestas_patrias', 'ano_nuevo', 'semana_santa', 'temporada_alta', 'otro']).default('otro'),
  fecha_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fecha_fin: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  multiplicador_precio: z.number().min(0).optional(),
  notas: z.string().max(2000).nullable().optional(),
  activo: z.boolean().optional().default(true),
});

// POST /api/tarifas/temporadas (admin) — crea la temporada y le siembra un
// precio inicial por cada tipo de habitación (el promedio actual de esa
// habitación), editable de inmediato desde la tabla.
tarifasRouter.post(
  '/temporadas',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = createTemporadaSchema.parse(req.body);

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO temporadas (nombre, tipo, fecha_inicio, fecha_fin, multiplicador_precio, notas, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.nombre, data.tipo, data.fecha_inicio, data.fecha_fin,
        data.multiplicador_precio ?? 1.0, data.notas ?? null, data.activo ? 1 : 0,
      ]
    );
    const temporadaId = result.insertId;

    const [precioBase] = await db.query<RowDataPacket[]>(
      `SELECT tipo, AVG(precio_base_noche) AS promedio FROM habitaciones GROUP BY tipo`
    );
    const promedioPorTipo = new Map(precioBase.map((r) => [r.tipo, Number(r.promedio) || 0]));

    for (const tipo of TIPOS_HABITACION) {
      await db.query(
        `INSERT INTO tarifas_noche_temporada (temporada_id, tipo_habitacion, precio) VALUES (?, ?, ?)`,
        [temporadaId, tipo, promedioPorTipo.get(tipo) ?? 0]
      );
    }

    const [tarifas] = await db.query<RowDataPacket[]>(
      `SELECT * FROM tarifas_noche_temporada WHERE temporada_id = ?`,
      [temporadaId]
    );
    const [temporadas] = await db.query<RowDataPacket[]>(
      `SELECT * FROM temporadas WHERE id = ?`,
      [temporadaId]
    );
    res.status(201).json({ ...temporadas[0], tarifas });
  })
);

const updateTemporadaSchema = createTemporadaSchema.partial();

// PUT /api/tarifas/temporadas/:id (admin) — edita nombre/fechas/activo/etc.
tarifasRouter.put(
  '/temporadas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateTemporadaSchema.parse(req.body);

    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, val] of Object.entries(data)) {
      if (val === undefined) continue;
      fields.push(`${key} = ?`);
      values.push(key === 'activo' ? (val ? 1 : 0) : val);
    }
    if (fields.length === 0) { res.json({ ok: true }); return; }
    values.push(id);

    const [result] = await db.query<ResultSetHeader>(
      `UPDATE temporadas SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    if (result.affectedRows === 0) throw new NotFoundError('Temporada no encontrada');
    res.json({ ok: true });
  })
);

// DELETE /api/tarifas/temporadas/:id (admin)
tarifasRouter.delete(
  '/temporadas/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      'DELETE FROM temporadas WHERE id = ?', [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Temporada no encontrada');
    res.json({ ok: true });
  })
);

const precioTemporadaSchema = z.object({
  precio: z.number().min(0),
});

// PUT /api/tarifas/temporadas/precios/:id (admin) — edita el precio de UN
// tipo de habitación dentro de una temporada (:id es el id de la fila en
// tarifas_noche_temporada, igual que /tarifas/horas/:id).
tarifasRouter.put(
  '/temporadas/precios/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = precioTemporadaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE tarifas_noche_temporada SET precio = ? WHERE id = ?',
      [data.precio, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');
    res.json({ ok: true });
  })
);

// ─────────────────────────────────────────────────────────────────────────────
// Horas adicionales: lo que se cobra cuando el huésped se pasa de su hora
// (1, 2 o 3 horas extra, por tipo de habitación). Editable por el admin.
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/tarifas/horas-extra
tarifasRouter.get(
  '/horas-extra',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, tipo_habitacion, horas_extra, precio
       FROM tarifas_horas_extra
       ORDER BY tipo_habitacion, horas_extra`
    );
    res.json(rows);
  })
);

// PUT /api/tarifas/horas-extra/:id (admin) — edita el precio de una celda
tarifasRouter.put(
  '/horas-extra/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = precioTemporadaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE tarifas_horas_extra SET precio = ? WHERE id = ?',
      [data.precio, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarifa no encontrada');
    res.json({ ok: true });
  })
);
