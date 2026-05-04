import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';
import { getSocketServer } from '../sockets/index.js';

export const reservasRouter = Router();
reservasRouter.use(requireAuth, requireRole('admin', 'recepcionista'));

// ----------------------------------------------------------------------------
// GET /api/reservas - lista (filtros opcionales)
// ----------------------------------------------------------------------------
reservasRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const estado = typeof req.query.estado === 'string' ? req.query.estado : undefined;

    const where: string[] = [];
    const params: unknown[] = [];
    if (estado) {
      where.push('r.estado = ?');
      params.push(estado);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.*,
         h.numero AS habitacion_numero,
         h.piso AS habitacion_piso,
         h.tipo AS habitacion_tipo,
         CONCAT(c.nombres,' ',c.apellidos) AS cliente_nombre,
         c.numero_documento AS cliente_documento,
         CONCAT(u.nombres,' ',u.apellidos) AS recepcionista_nombre
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c     ON c.id = r.cliente_id
       JOIN usuarios u     ON u.id = r.recepcionista_id
       ${whereSql}
       ORDER BY r.fecha_check_in DESC
       LIMIT 200`,
      params
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// GET /api/reservas/:id
// ----------------------------------------------------------------------------
reservasRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.*,
         h.numero AS habitacion_numero,
         h.tipo  AS habitacion_tipo,
         CONCAT(c.nombres,' ',c.apellidos) AS cliente_nombre,
         c.numero_documento AS cliente_documento,
         c.tipo_cliente
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c     ON c.id = r.cliente_id
       WHERE r.id = ?`,
      [id]
    );
    if (!rows[0]) throw new NotFoundError('Reserva no encontrada');
    res.json(rows[0]);
  })
);

// ----------------------------------------------------------------------------
// POST /api/reservas - crear nueva
// ----------------------------------------------------------------------------
const createSchema = z.object({
  cliente_id: z.number().int().positive(),
  habitacion_id: z.number().int().positive(),
  fecha_check_in: z.string(),
  fecha_check_out: z.string().optional().nullable(),
  noches: z.number().int().min(1).optional().nullable(),
  horas: z.number().int().min(1).optional().nullable(),
  tipo_estancia: z.enum(['por_horas', 'por_noche', 'fecha_abierta']).default('por_noche'),
  precio_total: z.number().min(0).default(0),
  monto_pagado: z.number().min(0).default(0),
  estado_pago: z
    .enum(['pagado', 'pendiente', 'parcial', 'reembolsado'])
    .default('pendiente'),
  metodo_pago: z
    .enum(['efectivo', 'tarjeta', 'transferencia', 'yape', 'plin', 'online'])
    .optional()
    .nullable(),
  origen: z
    .enum(['presencial', 'telefono', 'web', 'booking', 'otro'])
    .default('presencial'),
  notas: z.string().optional().nullable(),
});

reservasRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = createSchema.parse(req.body);

    // Verifica que la habitación esté disponible
    const [habs] = await db.query<RowDataPacket[]>(
      'SELECT estado_ocupacion, estado_limpieza FROM habitaciones WHERE id = ?',
      [data.habitacion_id]
    );
    if (!habs[0]) throw new NotFoundError('Habitación no encontrada');
    if (habs[0].estado_ocupacion !== 'disponible') {
      throw new ConflictError('La habitación no está disponible');
    }
    if (habs[0].estado_limpieza !== 'limpia') {
      throw new ConflictError('La habitación no está limpia');
    }

    const codigo = `RES-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO reservas (
        codigo, cliente_id, habitacion_id, recepcionista_id,
        fecha_check_in, fecha_check_out, noches, horas, tipo_estancia,
        precio_total, monto_pagado, estado_pago, metodo_pago, origen, notas
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        codigo,
        data.cliente_id,
        data.habitacion_id,
        req.user!.userId,
        data.fecha_check_in,
        data.fecha_check_out ?? null,
        data.noches ?? null,
        data.horas ?? null,
        data.tipo_estancia,
        data.precio_total,
        data.monto_pagado,
        data.estado_pago,
        data.metodo_pago ?? null,
        data.origen,
        data.notas ?? null,
      ]
    );

    // Marcar habitación como ocupada
    await db.query(
      `UPDATE habitaciones SET estado_ocupacion = 'ocupada' WHERE id = ?`,
      [data.habitacion_id]
    );

    // Notificar
    getSocketServer().emit('reserva:creada', { id: result.insertId, codigo });

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM reservas WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  })
);

// ----------------------------------------------------------------------------
// POST /api/reservas/:id/checkout - cerrar reserva (dispara trigger SQL → crea limpieza pendiente)
// ----------------------------------------------------------------------------
reservasRouter.post(
  '/:id/checkout',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM reservas WHERE id = ?',
      [id]
    );
    if (!rows[0]) throw new NotFoundError('Reserva no encontrada');
    if (rows[0].estado === 'check_out') {
      throw new ConflictError('La reserva ya tiene check-out');
    }

    await db.query(
      `UPDATE reservas SET estado='check_out', fecha_check_out_real=NOW() WHERE id=?`,
      [id]
    );

    // El trigger SQL se encarga del resto:
    //  - Crea registro de limpieza pendiente
    //  - Pone la habitación en 'disponible' + 'sucia'

    // Notificar a limpieza que hay nueva habitación pendiente
    const io = getSocketServer();
    io.to('limpieza').emit('limpieza:nueva_pendiente', {
      habitacion_id: rows[0].habitacion_id,
    });
    io.to('admin').emit('limpieza:nueva_pendiente', {
      habitacion_id: rows[0].habitacion_id,
    });

    const [updated] = await db.query<RowDataPacket[]>(
      'SELECT * FROM reservas WHERE id = ?',
      [id]
    );
    res.json(updated[0]);
  })
);
