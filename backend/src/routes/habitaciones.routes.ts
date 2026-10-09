import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader, PoolConnection } from 'mysql2/promise';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const habitacionesRouter = Router();

habitacionesRouter.use(requireAuth);

// ============================================================================
// GET /api/habitaciones - listar todas (admin ve también las inactivas)
// Ahora también trae el huésped actual (si la habitación está ocupada o
// reservada) vía LEFT JOIN a la reserva activa + cliente — sin esto el
// mapa de habitaciones no puede mostrar nombre/entrada/salida/saldo.
// ============================================================================
habitacionesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const esAdmin = req.user!.rol === 'admin';
    const incluirInactivas = req.query.todas === '1' || esAdmin;

    const whereClause = incluirInactivas ? '' : 'WHERE h.activo = TRUE';

    const [habs] = await db.query<RowDataPacket[]>(
      `SELECT
         h.*,
         r.id AS reserva_id,
         CONCAT(c.nombres, ' ', c.apellidos) AS huesped_nombre,
         r.fecha_check_in,
         r.fecha_check_out,
         (r.precio_total - r.monto_pagado) AS monto_pendiente
       FROM habitaciones h
       LEFT JOIN reservas r
         ON r.id = (
           SELECT r2.id FROM reservas r2
           WHERE r2.habitacion_id = h.id
             AND r2.estado IN ('activa', 'fecha_abierta')
             AND h.estado_ocupacion IN ('ocupada', 'reservada')
           ORDER BY (h.estado_ocupacion = 'ocupada' AND r2.fecha_check_in <= NOW()) DESC,
                    ABS(TIMESTAMPDIFF(MINUTE, r2.fecha_check_in, NOW())) ASC
           LIMIT 1
         )
       LEFT JOIN clientes c ON c.id = r.cliente_id
       ${whereClause}
       ORDER BY h.piso, h.numero`
    );

    // Traer camas y mobiliario para cada habitación
    const [camas] = await db.query<RowDataPacket[]>(
      'SELECT * FROM camas_habitacion'
    );
    const [mobiliario] = await db.query<RowDataPacket[]>(
      'SELECT * FROM mobiliario_habitacion'
    );

    const camasPorHab = new Map<number, RowDataPacket[]>();
    for (const c of camas) {
      const arr = camasPorHab.get(c.habitacion_id) ?? [];
      arr.push(c);
      camasPorHab.set(c.habitacion_id, arr);
    }
    const mobiliarioPorHab = new Map<number, RowDataPacket[]>();
    for (const m of mobiliario) {
      const arr = mobiliarioPorHab.get(m.habitacion_id) ?? [];
      arr.push(m);
      mobiliarioPorHab.set(m.habitacion_id, arr);
    }

    res.json(
      habs.map((h) => ({
        ...h,
        camas: camasPorHab.get(h.id) ?? [],
        mobiliario: mobiliarioPorHab.get(h.id) ?? [],
      }))
    );
  })
);

// ============================================================================
// GET /api/habitaciones/dashboard - estadísticas para el dashboard
// ============================================================================
habitacionesRouter.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const [habStats] = await db.query<RowDataPacket[]>(
      `SELECT
         SUM(estado_ocupacion = 'disponible' AND estado_limpieza = 'limpia') AS hab_disponibles,
         SUM(estado_ocupacion = 'ocupada') AS hab_ocupadas,
         SUM(estado_ocupacion = 'reservada') AS hab_reservadas,
         SUM(estado_limpieza = 'sucia') AS hab_por_limpiar,
         SUM(estado_limpieza = 'en_limpieza') AS hab_en_limpieza,
         SUM(estado_limpieza = 'limpieza_pendiente_validacion') AS hab_pendiente_validacion,
         SUM(estado_ocupacion = 'fuera_de_servicio') AS hab_fuera_servicio
       FROM habitaciones
       WHERE activo = TRUE`
    );

    const [reservasActivas] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS reservas_activas
       FROM reservas
       WHERE estado IN ('activa','fecha_abierta')`
    );

    const [clientesFreq] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS clientes_frecuentes
       FROM clientes
       WHERE tipo_cliente = 'frecuente' AND activo = TRUE`
    );

    res.json({
      hab_disponibles: Number(habStats[0]?.hab_disponibles) || 0,
      hab_ocupadas: Number(habStats[0]?.hab_ocupadas) || 0,
      hab_reservadas: Number(habStats[0]?.hab_reservadas) || 0,
      hab_por_limpiar: Number(habStats[0]?.hab_por_limpiar) || 0,
      hab_en_limpieza: Number(habStats[0]?.hab_en_limpieza) || 0,
      hab_pendiente_validacion: Number(habStats[0]?.hab_pendiente_validacion) || 0,
      hab_fuera_servicio: Number(habStats[0]?.hab_fuera_servicio) || 0,
      reservas_activas: Number(reservasActivas[0]?.reservas_activas) || 0,
      clientes_frecuentes: Number(clientesFreq[0]?.clientes_frecuentes) || 0,
    });
  })
);

// ============================================================================
// GET /api/habitaciones/:id - una habitación con sus camas y mobiliario
// ============================================================================
habitacionesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [habs] = await db.query<RowDataPacket[]>(
      'SELECT * FROM habitaciones WHERE id = ?',
      [id]
    );
    if (habs.length === 0) throw new NotFoundError('Habitación no encontrada');

    const [camas] = await db.query<RowDataPacket[]>(
      'SELECT * FROM camas_habitacion WHERE habitacion_id = ?',
      [id]
    );
    const [mobiliario] = await db.query<RowDataPacket[]>(
      'SELECT * FROM mobiliario_habitacion WHERE habitacion_id = ?',
      [id]
    );

    res.json({ ...habs[0], camas, mobiliario });
  })
);

// ============================================================================
// GET /api/habitaciones/:id/ocupante - cliente actualmente alojado
// ============================================================================
habitacionesRouter.get(
  '/:id/ocupante',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.id AS reserva_id, r.codigo, r.fecha_check_in, r.fecha_check_out,
         r.precio_total, r.monto_pagado, r.estado_pago, r.tipo_estancia,
         r.metodo_pago,
         c.id AS cliente_id,
         c.nombres, c.apellidos, c.tipo_documento, c.numero_documento,
         c.telefono, c.nacionalidad,
         CONCAT(u.nombres, ' ', u.apellidos) AS recepcionista_nombre
       FROM reservas r
       JOIN clientes c ON c.id = r.cliente_id
       LEFT JOIN usuarios u ON u.id = r.recepcionista_id
       WHERE r.habitacion_id = ? AND r.estado IN ('activa','fecha_abierta')
       ORDER BY (r.fecha_check_in <= NOW()) DESC, r.fecha_check_in DESC
       LIMIT 1`,
      [id]
    );

    if (rows.length === 0) {
      res.json(null);
      return;
    }
    res.json(rows[0]);
  })
);

// ============================================================================
// GET /api/habitaciones/:id/reserva-pendiente - reserva activa que aún no
// llega (o que debió llegar) a una habitación que no está ocupada. La usa el
// modal de habitaciones reservadas para registrar la llegada del cliente.
// ============================================================================
habitacionesRouter.get(
  '/:id/reserva-pendiente',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.id AS reserva_id, r.codigo, r.fecha_check_in, r.fecha_check_out,
         r.tipo_estancia, r.noches, r.horas, r.precio_total, r.monto_pagado,
         r.estado_pago, r.notas,
         (DATE(r.fecha_check_in) <= CURDATE()) AS llega_hoy,
         c.id AS cliente_id, c.nombres, c.apellidos, c.telefono,
         c.tipo_documento, c.numero_documento
       FROM reservas r
       JOIN clientes c ON c.id = r.cliente_id
       WHERE r.habitacion_id = ? AND r.estado = 'activa'
       ORDER BY ABS(TIMESTAMPDIFF(MINUTE, r.fecha_check_in, NOW())) ASC
       LIMIT 1`,
      [id]
    );
    const reserva = rows[0];
    res.json(reserva ? { ...reserva, llega_hoy: !!reserva.llega_hoy } : null);
  })
);

// ============================================================================
// POST /api/habitaciones/:id/liberar - quita la marca "reservada" de una
// habitación que quedó así sin tener una reserva activa (datos viejos o una
// reserva cancelada a mano). Si SÍ hay una reserva activa, no se libera.
// ============================================================================
habitacionesRouter.post(
  '/:id/liberar',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [activas] = await db.query<RowDataPacket[]>(
      `SELECT codigo FROM reservas WHERE habitacion_id = ? AND estado = 'activa' LIMIT 1`,
      [id]
    );
    const activa = activas[0];
    if (activa) {
      throw new BadRequestError(
        `La habitación tiene la reserva ${activa.codigo} activa: registra la llegada o ciérrala primero`
      );
    }
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ? AND estado_ocupacion = 'reservada'`,
      [id]
    );
    if (result.affectedRows === 0) throw new BadRequestError('La habitación no figura como reservada');
    res.json({ ok: true });
  })
);

// ============================================================================
// POST /api/habitaciones - crear nueva (admin)
// ============================================================================
const tipoHabEnum = z.enum([
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
]);

const tipoCamaEnum = z.enum([
  'individual',
  'matrimonial',
  'queen',
  'king',
  'litera_individual',
  'litera_matrimonial',
  'sofa_cama',
]);

const camaSchema = z.object({
  tipo_cama: tipoCamaEnum,
  cantidad: z.number().int().positive().default(1),
});

const tipoMobiliarioEnum = z.enum([
  'tv',
  'closet',
  'mesa',
  'silla',
  'velador',
  'escritorio',
  'sofa',
  'espejo',
  'cortina',
  'caja_fuerte',
  'frigobar',
  'lampara',
  'colchon',
  'sabanas',
  'frazada',
  'colcha',
  'almohada',
  'aforo',
  'colgador',
  'tacho_basura',
  'alfombra',
  'repisa',
  'otro',
]);

const estadoMobiliarioEnum = z.enum(['bueno', 'danado', 'faltante']);

const mobiliarioSchema = z.object({
  tipo_item: tipoMobiliarioEnum,
  cantidad: z.number().int().positive().default(1),
  estado: estadoMobiliarioEnum.default('bueno'),
  notas: z.string().max(255).nullable().optional(),
});

const createHabSchema = z.object({
  numero: z.string().min(1).max(10),
  piso: z.number().int().min(1).max(20),
  tipo: tipoHabEnum,
  capacidad: z.number().int().min(1).max(10).default(1),
  bano_privado: z.boolean().default(true),
  tiene_ducha: z.boolean().default(true),
  bano_con_jacuzzi: z.boolean().default(false),
  tiene_tv: z.boolean().default(false),
  tiene_control_remoto: z.boolean().default(false),
  tiene_cable_tv: z.boolean().default(false),
  tiene_wifi: z.boolean().default(true),
  tiene_calefaccion: z.boolean().default(false),
  tiene_ventana: z.boolean().default(true),
  tiene_balcon: z.boolean().default(false),
  precio_base_noche: z.number().min(0).default(0),
  notas: z.string().nullable().optional(),
  imagen_url: z.string().nullable().optional(),
  estado_ocupacion: z
    .enum(['disponible', 'fuera_de_servicio'])
    .default('disponible'),
  camas: z.array(camaSchema).default([]),
  mobiliario: z.array(mobiliarioSchema).default([]),
});

habitacionesRouter.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = createHabSchema.parse(req.body);

    const [existe] = await db.query<RowDataPacket[]>(
      'SELECT id FROM habitaciones WHERE numero = ?',
      [data.numero]
    );
    if (existe.length > 0) {
      throw new BadRequestError(
        `Ya existe una habitación con número ${data.numero}`
      );
    }

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();

      const [result] = await conn.query<ResultSetHeader>(
        `INSERT INTO habitaciones (
           numero, piso, tipo, capacidad,
           bano_privado, tiene_ducha, bano_con_jacuzzi,
           tiene_tv, tiene_control_remoto, tiene_cable_tv,
           tiene_wifi, tiene_calefaccion, tiene_ventana, tiene_balcon,
           estado_ocupacion, estado_limpieza,
           precio_base_noche, notas, imagen_url, activo
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'limpia', ?, ?, ?, TRUE)`,
        [
          data.numero,
          data.piso,
          data.tipo,
          data.capacidad,
          data.bano_privado,
          data.tiene_ducha,
          data.bano_con_jacuzzi,
          data.tiene_tv,
          data.tiene_control_remoto,
          data.tiene_cable_tv,
          data.tiene_wifi,
          data.tiene_calefaccion,
          data.tiene_ventana,
          data.tiene_balcon,
          data.estado_ocupacion,
          data.precio_base_noche,
          data.notas ?? null,
          data.imagen_url ?? null,
        ]
      );
      const habId = result.insertId;

      for (const cama of data.camas) {
        await conn.query(
          `INSERT INTO camas_habitacion (habitacion_id, tipo_cama, cantidad)
           VALUES (?, ?, ?)`,
          [habId, cama.tipo_cama, cama.cantidad]
        );
      }

      for (const item of data.mobiliario) {
        await conn.query(
          `INSERT INTO mobiliario_habitacion (habitacion_id, tipo_item, cantidad, estado, notas)
           VALUES (?, ?, ?, ?, ?)`,
          [habId, item.tipo_item, item.cantidad, item.estado, item.notas || null]
        );
      }

      await conn.commit();

      const [hab] = await db.query<RowDataPacket[]>(
        'SELECT * FROM habitaciones WHERE id = ?',
        [habId]
      );
      const [camas] = await db.query<RowDataPacket[]>(
        'SELECT * FROM camas_habitacion WHERE habitacion_id = ?',
        [habId]
      );
      const [mobiliario] = await db.query<RowDataPacket[]>(
        'SELECT * FROM mobiliario_habitacion WHERE habitacion_id = ?',
        [habId]
      );

      res.status(201).json({ ...hab[0], camas, mobiliario });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ============================================================================
// PUT /api/habitaciones/:id - editar (admin)
// ============================================================================
const updateHabSchema = z.object({
  numero: z.string().min(1).max(10).optional(),
  piso: z.number().int().min(1).max(20).optional(),
  tipo: tipoHabEnum.optional(),
  capacidad: z.number().int().min(1).max(10).optional(),
  bano_privado: z.boolean().optional(),
  tiene_ducha: z.boolean().optional(),
  bano_con_jacuzzi: z.boolean().optional(),
  tiene_tv: z.boolean().optional(),
  tiene_control_remoto: z.boolean().optional(),
  tiene_cable_tv: z.boolean().optional(),
  tiene_wifi: z.boolean().optional(),
  tiene_calefaccion: z.boolean().optional(),
  tiene_ventana: z.boolean().optional(),
  tiene_balcon: z.boolean().optional(),
  precio_base_noche: z.number().min(0).optional(),
  notas: z.string().nullable().optional(),
  imagen_url: z.string().nullable().optional(),
  activo: z.boolean().optional(),
  estado_ocupacion: z
    .enum(['disponible', 'ocupada', 'reservada', 'fuera_de_servicio'])
    .optional(),
  camas: z.array(camaSchema).optional(),
  mobiliario: z.array(mobiliarioSchema).optional(),
});

habitacionesRouter.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateHabSchema.parse(req.body);

    const [exist] = await db.query<RowDataPacket[]>(
      'SELECT id FROM habitaciones WHERE id = ?',
      [id]
    );
    if (exist.length === 0) throw new NotFoundError('Habitación no encontrada');

    if (data.numero) {
      const [dup] = await db.query<RowDataPacket[]>(
        'SELECT id FROM habitaciones WHERE numero = ? AND id <> ?',
        [data.numero, id]
      );
      if (dup.length > 0) {
        throw new BadRequestError(`Ya existe otra habitación con número ${data.numero}`);
      }
    }

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();

      const fields: string[] = [];
      const values: unknown[] = [];
      const { camas, mobiliario, ...habFields } = data;
      for (const [key, val] of Object.entries(habFields)) {
        if (val !== undefined) {
          fields.push(`${key} = ?`);
          values.push(val);
        }
      }
      if (fields.length > 0) {
        values.push(id);
        await conn.query(
          `UPDATE habitaciones SET ${fields.join(', ')} WHERE id = ?`,
          values
        );
      }

      if (camas !== undefined) {
        await conn.query('DELETE FROM camas_habitacion WHERE habitacion_id = ?', [
          id,
        ]);
        for (const cama of camas) {
          await conn.query(
            `INSERT INTO camas_habitacion (habitacion_id, tipo_cama, cantidad)
             VALUES (?, ?, ?)`,
            [id, cama.tipo_cama, cama.cantidad]
          );
        }
      }

      if (mobiliario !== undefined) {
        await conn.query('DELETE FROM mobiliario_habitacion WHERE habitacion_id = ?', [
          id,
        ]);
        for (const item of mobiliario) {
          await conn.query(
            `INSERT INTO mobiliario_habitacion (habitacion_id, tipo_item, cantidad, estado, notas)
             VALUES (?, ?, ?, ?, ?)`,
            [id, item.tipo_item, item.cantidad, item.estado, item.notas || null]
          );
        }
      }

      await conn.commit();

      const [hab] = await db.query<RowDataPacket[]>(
        'SELECT * FROM habitaciones WHERE id = ?',
        [id]
      );
      const [camasFinal] = await db.query<RowDataPacket[]>(
        'SELECT * FROM camas_habitacion WHERE habitacion_id = ?',
        [id]
      );
      const [mobiliarioFinal] = await db.query<RowDataPacket[]>(
        'SELECT * FROM mobiliario_habitacion WHERE habitacion_id = ?',
        [id]
      );

      res.json({ ...hab[0], camas: camasFinal, mobiliario: mobiliarioFinal });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ============================================================================
// PATCH /api/habitaciones/:id/activar
// PATCH /api/habitaciones/:id/desactivar
// ============================================================================
habitacionesRouter.patch(
  '/:id/desactivar',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);

    const [hab] = await db.query<RowDataPacket[]>(
      'SELECT estado_ocupacion, numero FROM habitaciones WHERE id = ?',
      [id]
    );
    const habitacion = hab[0];
    if (!habitacion) throw new NotFoundError('Habitación no encontrada');
    if (habitacion.estado_ocupacion === 'ocupada') {
      throw new BadRequestError(
        `No se puede desactivar la habitación ${habitacion.numero} porque está ocupada`
      );
    }

    await db.query(
      `UPDATE habitaciones
       SET activo = FALSE, estado_ocupacion = 'fuera_de_servicio'
       WHERE id = ?`,
      [id]
    );
    res.json({ ok: true });
  })
);

habitacionesRouter.patch(
  '/:id/activar',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await db.query(
      `UPDATE habitaciones
       SET activo = TRUE, estado_ocupacion = 'disponible'
       WHERE id = ?`,
      [id]
    );
    res.json({ ok: true });
  })
);
