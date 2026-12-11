import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type {
  RowDataPacket,
  ResultSetHeader,
  PoolConnection,
} from 'mysql2/promise';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';
import { getIO } from '../sockets/index.js';
import { formatDateTimeLocal, formatFechaLocal } from '../utils/fecha.js';
import { registrarExtension, leerReservaExtra } from '../services/tiempoExtraService.js';
import { calcularTarifaMatriz, type TipoHabitacion } from '../services/tarifaMatrizService.js';

export const reservasRouter = Router();

reservasRouter.use(requireAuth);

// ============================================================================
// GET /api/reservas - listar con filtros
// ============================================================================
reservasRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const estado = typeof req.query.estado === 'string' ? req.query.estado : null;
    const desde = typeof req.query.desde === 'string' && req.query.desde ? req.query.desde : null;
    const hasta = typeof req.query.hasta === 'string' && req.query.hasta ? req.query.hasta : null;
    const habitacion_id = req.query.habitacion_id ? Number(req.query.habitacion_id) : null;
    const cliente_id = req.query.cliente_id ? Number(req.query.cliente_id) : null;

    const where: string[] = [];
    const params: unknown[] = [];
    if (estado) { where.push('r.estado = ?'); params.push(estado); }
    if (desde) { where.push('DATE(r.fecha_check_in) >= ?'); params.push(desde); }
    if (hasta) { where.push('DATE(r.fecha_check_in) <= ?'); params.push(hasta); }
    if (habitacion_id) { where.push('r.habitacion_id = ?'); params.push(habitacion_id); }
    if (cliente_id) { where.push('r.cliente_id = ?'); params.push(cliente_id); }
    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.*,
         h.numero AS habitacion_numero, h.piso AS habitacion_piso, h.tipo AS habitacion_tipo,
         CONCAT(c.nombres, ' ', c.apellidos) AS cliente_nombre,
         CONCAT(c.tipo_documento, ': ', c.numero_documento) AS cliente_documento,
         CONCAT(u.nombres, ' ', u.apellidos) AS recepcionista_nombre
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c ON c.id = r.cliente_id
       LEFT JOIN usuarios u ON u.id = r.recepcionista_id
       ${whereClause}
       ORDER BY r.fecha_check_in DESC
       LIMIT 200`,
      params
    );

    res.json(rows);
  })
);

// ============================================================================
// GET /api/reservas/llegan-hoy — reservas programables (creadas con fecha de
// check-in futura) cuyo día de llegada ya es hoy y el huésped aún no se ha
// presentado (la habitación aún no está 'ocupada'). Debe ir
// ANTES de "/:id" para no ser interceptada por ese parámetro.
// ============================================================================
reservasRouter.get(
  '/llegan-hoy',
  asyncHandler(async (_req, res) => {
    const hoy = formatFechaLocal(new Date());
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.id, r.codigo, r.fecha_check_in, r.tipo_estancia,
         h.id AS habitacion_id, h.numero AS habitacion_numero, h.piso AS habitacion_piso,
         CONCAT(c.nombres, ' ', c.apellidos) AS cliente_nombre,
         c.telefono AS cliente_telefono
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c ON c.id = r.cliente_id
       WHERE r.estado = 'activa'
         AND h.estado_ocupacion <> 'ocupada'
         AND DATE(r.fecha_check_in) = ?
       ORDER BY r.fecha_check_in ASC`,
      [hoy]
    );
    res.json(rows);
  })
);

// POST /api/reservas/:id/marcar-llegada — el huésped programado se presentó,
// pasa la habitación de 'reservada' a 'ocupada'.
reservasRouter.post(
  '/:id/marcar-llegada',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, codigo, habitacion_id, estado FROM reservas WHERE id = ?', [id]
    );
    const reserva = rows[0];
    if (!reserva) throw new NotFoundError('Reserva no encontrada');
    if (reserva.estado !== 'activa') throw new BadRequestError('Esta reserva ya no está activa');

    const [limpieza] = await db.query<RowDataPacket[]>(
      'SELECT numero, estado_limpieza FROM habitaciones WHERE id = ?', [reserva.habitacion_id]
    );
    const habLlegada = limpieza[0];
    if (habLlegada && habLlegada.estado_limpieza !== 'limpia') {
      throw new BadRequestError(`La habitación ${habLlegada.numero} aún no está limpia, no se puede hacer el check-in`);
    }

    const [llegada] = await db.query<ResultSetHeader>(
      `UPDATE habitaciones SET estado_ocupacion = 'ocupada'
       WHERE id = ? AND estado_ocupacion IN ('reservada', 'disponible')`,
      [reserva.habitacion_id]
    );
    if (llegada.affectedRows === 0) {
      throw new BadRequestError('La habitación ya figura como ocupada (¿ya se registró la llegada?)');
    }

    try {
      const io = getIO();
      io.to('recepcion').emit('reserva:llegada', { reserva_id: id, codigo: reserva.codigo });
    } catch (err) {
      console.warn('[marcar-llegada] socket error', err);
    }

    res.json({ ok: true, codigo: reserva.codigo });
  })
);

// ============================================================================
// GET /api/reservas/pasadas-de-hora — reservas por_horas o por_noche activas
// (habitación aún ocupada) cuyo fecha_check_out ya pasó (para el banner de
// "cobrar hora extra" en el
// dashboard de recepción). Debe ir ANTES de "/:id" para no ser interceptada
// por ese parámetro.
// ============================================================================
// GET /api/reservas/conflicto?habitacion_id=&desde=&hasta=
// ¿La habitación ya está ocupada o reservada en esas fechas? Devuelve la reserva que choca.
reservasRouter.get(
  '/conflicto',
  asyncHandler(async (req, res) => {
    const habitacionId = Number(req.query.habitacion_id);
    const desde = String(req.query.desde ?? '');
    const hasta = req.query.hasta ? String(req.query.hasta) : null;
    if (!Number.isInteger(habitacionId) || habitacionId <= 0 || !/^\d{4}-\d{2}-\d{2}/.test(desde)) {
      throw new BadRequestError('Indica la habitación y la fecha de entrada');
    }
    const [hab] = await db.query<RowDataPacket[]>('SELECT numero, estado_ocupacion FROM habitaciones WHERE id = ?', [habitacionId]);
    if (!hab[0]) throw new NotFoundError('Habitación no encontrada');
    const [cruces] = await db.query<RowDataPacket[]>(
      `SELECT r.codigo, r.estado, r.fecha_check_in, r.fecha_check_out, CONCAT(c.nombres, ' ', c.apellidos) AS cliente
       FROM reservas r JOIN clientes c ON c.id = r.cliente_id
       WHERE r.habitacion_id = ? AND r.estado = 'activa'
         AND r.fecha_check_in < COALESCE(?, DATE_ADD(?, INTERVAL 1 DAY))
         AND COALESCE(r.fecha_check_out, DATE_ADD(r.fecha_check_in, INTERVAL 1 DAY)) > ?
       ORDER BY r.fecha_check_in LIMIT 1`,
      [habitacionId, hasta, desde, desde]
    );
    const llegaAhora = new Date(desde) <= new Date();
    res.json({
      habitacion_numero: hab[0].numero,
      ocupada_ahora: llegaAhora && hab[0].estado_ocupacion === 'ocupada',
      conflicto: cruces[0] ?? null,
    });
  })
);

// GET /api/reservas/proximas-por-habitacion — la próxima reserva activa de cada habitación
// (para avisar, al elegir habitación, que ya tiene una reserva más adelante)
reservasRouter.get(
  '/proximas-por-habitacion',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.habitacion_id, r.codigo, r.fecha_check_in, r.fecha_check_out
       FROM reservas r
       WHERE r.estado = 'activa'
         AND COALESCE(r.fecha_check_out, DATE_ADD(r.fecha_check_in, INTERVAL 1 DAY)) > NOW()
       ORDER BY r.fecha_check_in`
    );
    const porHab = new Map<number, RowDataPacket>();
    for (const r of rows) if (!porHab.has(Number(r.habitacion_id))) porHab.set(Number(r.habitacion_id), r);
    res.json([...porHab.values()]);
  })
);

reservasRouter.get(
  '/pasadas-de-hora',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.id, r.horas, r.tipo_estancia,
         h.numero AS habitacion_numero, h.piso AS habitacion_piso, h.id AS habitacion_id,
         CONCAT(c.nombres, ' ', c.apellidos) AS cliente_nombre,
         TIMESTAMPDIFF(MINUTE, r.fecha_check_out, NOW()) AS minutos_pasados
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c ON c.id = r.cliente_id
       WHERE r.estado = 'activa'
         AND r.tipo_estancia IN ('por_horas', 'por_noche')
         AND h.estado_ocupacion = 'ocupada'
         AND r.fecha_check_out IS NOT NULL
         AND r.fecha_check_out < NOW()
         AND NOT EXISTS (
           SELECT 1 FROM reservas r2
           WHERE r2.habitacion_id = r.habitacion_id
             AND r2.estado IN ('activa', 'fecha_abierta')
             AND r2.fecha_check_in > r.fecha_check_in
             AND r2.fecha_check_in <= NOW()
         )
       ORDER BY r.fecha_check_out ASC`
    );
    res.json(rows);
  })
);

// ============================================================================
// GET /api/reservas/:id - una reserva
// ============================================================================
reservasRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (Number.isNaN(id)) throw new BadRequestError('ID de reserva inválido');
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         r.*,
         h.numero AS habitacion_numero, h.piso AS habitacion_piso, h.tipo AS habitacion_tipo,
         CONCAT(c.nombres, ' ', c.apellidos) AS cliente_nombre,
         c.tipo_documento, c.numero_documento, c.telefono AS cliente_telefono,
         CONCAT(u.nombres, ' ', u.apellidos) AS recepcionista_nombre
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN clientes c ON c.id = r.cliente_id
       LEFT JOIN usuarios u ON u.id = r.recepcionista_id
       WHERE r.id = ?`,
      [id]
    );
    if (rows.length === 0) throw new NotFoundError('Reserva no encontrada');
    res.json(rows[0]);
  })
);

// ============================================================================
// POST /api/reservas - crear reserva tradicional
// ============================================================================
const createReservaSchema = z.object({
  cliente_id: z.number().int().positive(),
  habitacion_id: z.number().int().positive(),
  fecha_check_in: z.string(),
  fecha_check_out: z.string().nullable().optional(),
  noches: z.number().int().positive().nullable().optional(),
  horas: z.number().int().positive().nullable().optional(),
  tipo_estancia: z.enum(['por_horas', 'por_noche', 'fecha_abierta']),
  precio_total: z.number().min(0),
  /** Descuento (ej. cliente frecuente) ya restado de precio_total, para poder reportarlo */
  descuento_aplicado: z.number().min(0).default(0),
  monto_pagado: z.number().min(0).default(0),
  estado_pago: z.enum(['pagado', 'pendiente', 'parcial', 'reembolsado']).default('pendiente'),
  metodo_pago: z.enum(['efectivo', 'tarjeta', 'transferencia', 'yape', 'plin', 'online']).nullable().optional(),
  numero_operacion: z.string().max(50).nullable().optional(),
  telefono_pago: z.string().max(20).nullable().optional(),
  origen: z.enum(['presencial', 'telefono', 'web', 'booking', 'otro']).default('presencial'),
  notas: z.string().nullable().optional(),
});

reservasRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = createReservaSchema.parse(req.body);

    const [habs] = await db.query<RowDataPacket[]>(
      'SELECT estado_ocupacion, numero FROM habitaciones WHERE id = ? AND activo = TRUE',
      [data.habitacion_id]
    );
    const habitacion = habs[0];
    if (!habitacion) throw new NotFoundError('Habitación no encontrada');

    const checkIn = new Date(data.fecha_check_in);
    const ahora = new Date();
    const llegaAhora = checkIn <= ahora;

    // Si el huésped entra ya, la habitación debe estar libre.
    if (llegaAhora && habitacion.estado_ocupacion === 'ocupada') {
      throw new BadRequestError(`La habitación ${habitacion.numero} está ocupada en este momento`);
    }

    // Sin cruces con otras reservas activas de la misma habitación (una sin
    // salida definida se asume de 1 día).
    const [cruces] = await db.query<RowDataPacket[]>(
      `SELECT codigo FROM reservas
       WHERE habitacion_id = ? AND estado = 'activa'
         AND fecha_check_in < COALESCE(?, DATE_ADD(?, INTERVAL 1 DAY))
         AND COALESCE(fecha_check_out, DATE_ADD(fecha_check_in, INTERVAL 1 DAY)) > ?
       LIMIT 1`,
      [data.habitacion_id, data.fecha_check_out ?? null, data.fecha_check_in, data.fecha_check_in]
    );
    const cruce = cruces[0];
    if (cruce) {
      throw new BadRequestError(
        `La habitación ${habitacion.numero} ya tiene la reserva ${cruce.codigo} en esas fechas`
      );
    }

    const [ultima] = await db.query<RowDataPacket[]>(
      `SELECT codigo FROM reservas WHERE codigo LIKE CONCAT('R-', YEAR(NOW()), '-%') ORDER BY id DESC LIMIT 1`
    );
    let numero = 1;
    const ultimoCodigo = ultima[0]?.codigo as string | undefined;
    if (ultimoCodigo) {
      const partes = ultimoCodigo.split('-');
      numero = parseInt(partes[partes.length - 1] ?? '0', 10) + 1;
    }
    const codigo = `R-${new Date().getFullYear()}-${String(numero).padStart(5, '0')}`;

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO reservas (
         codigo, cliente_id, habitacion_id, recepcionista_id,
         fecha_check_in, fecha_check_out,
         noches, horas, tipo_estancia,
         precio_total, descuento_aplicado, monto_pagado, estado_pago, metodo_pago,
         numero_operacion, telefono_pago,
         estado, origen, notas
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'activa', ?, ?)`,
      [
        codigo, data.cliente_id, data.habitacion_id, req.user!.userId,
        data.fecha_check_in, data.fecha_check_out ?? null,
        data.noches ?? null, data.horas ?? null, data.tipo_estancia,
        data.precio_total, data.descuento_aplicado, data.monto_pagado, data.estado_pago, data.metodo_pago ?? null,
        data.numero_operacion ?? null, data.telefono_pago ?? null,
        data.origen, data.notas ?? null,
      ]
    );

    if (data.monto_pagado > 0) {
      try {
        await db.query(
          `INSERT INTO cobros (reserva_id, concepto, tipo_cobro, monto, metodo_pago, recepcionista_id)
           VALUES (?, ?, 'anticipo_reserva', ?, ?, ?)`,
          [result.insertId, `Pago inicial - Reserva ${codigo}`, data.monto_pagado, data.metodo_pago ?? 'efectivo', req.user!.userId]
        );
      } catch (e) {
        console.warn('[reservas] no se pudo registrar el pago inicial en cobros:', e);
      }
    }

    // El estado de la habitación solo cambia si la llegada es hoy. Una reserva
    // para otro día no debe bloquear la habitación (ni pisar al huésped actual)
    // hasta ese día; el aviso de llegada la recoge por fecha.
    if (llegaAhora) {
      await db.query("UPDATE habitaciones SET estado_ocupacion = 'ocupada' WHERE id = ?", [data.habitacion_id]);
    } else if (
      formatFechaLocal(checkIn) === formatFechaLocal(ahora) &&
      habitacion.estado_ocupacion === 'disponible'
    ) {
      await db.query("UPDATE habitaciones SET estado_ocupacion = 'reservada' WHERE id = ?", [data.habitacion_id]);
    }

    res.status(201).json({ ok: true, id: result.insertId, codigo });
  })
);

// ============================================================================
// POST /api/reservas/recepcion-express
// ============================================================================
const tipoDocumentoEnum = z.enum(['DNI', 'CI', 'Pasaporte', 'Otros']);

// Acompañante de una reserva (no el titular): un menor de edad SIEMPRE
// requiere nombre y edad; un adulto acompañante es opcional de registrar.
const acompananteInputSchema = z
  .object({
    nombres: z.string().min(1).max(100),
    apellidos: z.string().min(1).max(100),
    es_menor_edad: z.boolean().default(false),
    edad: z.number().int().min(0).max(120).nullable().optional(),
    tipo_documento: tipoDocumentoEnum.nullable().optional(),
    numero_documento: z.string().max(20).nullable().optional(),
    notas: z.string().nullable().optional(),
  })
  .refine((data) => !data.es_menor_edad || (data.edad !== null && data.edad !== undefined), {
    message: 'La edad es obligatoria para un acompañante menor de edad',
    path: ['edad'],
  });

const recepcionExpressSchema = z
  .object({
    cliente_id: z.number().int().positive().nullable().optional(),
    cliente_nuevo: z.object({
      tipo_documento: tipoDocumentoEnum,
      numero_documento: z.string().min(1).max(20),
      nombres: z.string().min(1).max(100),
      apellidos: z.string().min(1).max(100),
      nacionalidad: z.string().max(100).default('Peruana'),
      procedencia: z.string().max(100).nullable().optional(),
      telefono: z.string().max(20).nullable().optional(),
    }).optional(),
    // Check-in rápido sin datos del huésped; el comentario es obligatorio
    // para que otro recepcionista pueda regularizar el registro después.
    cliente_libre: z.object({
      comentario: z.string().min(5, 'Explica brevemente por qué no se registran los datos').max(500),
    }).optional(),
    habitacion_id: z.number().int().positive(),
    tipo_estancia: z.enum(['por_noche', 'por_horas']),
    noches: z.number().int().positive().nullable().optional(),
    horas: z.number().int().positive().nullable().optional(),
    /** Hora a la que se va el huésped (estancias por horas), según la lista de tarifas */
    hora_salida: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).nullable().optional(),
    /** La salida es al día siguiente (ej. "hasta mañana 11:00") */
    cruza_dia: z.boolean().optional(),
    precio_total: z.number().positive(),
    notas: z.string().nullable().optional(),
    metodo_pago: z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia']),
    numero_operacion: z.string().max(50).nullable().optional(),
    telefono_pago: z.string().max(20).nullable().optional(),
    acompanantes: z.array(acompananteInputSchema).max(10).optional().default([]),
  })
  .refine((d) => !!d.cliente_id || !!d.cliente_nuevo || !!d.cliente_libre, {
    message: 'Falta cliente (cliente_id, cliente_nuevo o cliente_libre)',
    path: ['cliente_id'],
  })
  .refine(
    (d) => {
      if (d.tipo_estancia === 'por_noche' && (!d.noches || d.noches < 1)) return false;
      if (d.tipo_estancia === 'por_horas' && (!d.horas || d.horas < 1)) return false;
      return true;
    },
    { message: 'Indica noches u horas según el tipo de estancia', path: ['noches'] }
  )
  .refine(
    (d) => {
      if (['yape', 'plin', 'transferencia'].includes(d.metodo_pago) && !d.numero_operacion) return false;
      return true;
    },
    { message: 'Para Yape, Plin o Transferencia el N° de operación es obligatorio', path: ['numero_operacion'] }
  );

reservasRouter.post(
  '/recepcion-express',
  asyncHandler(async (req, res) => {
    const data = recepcionExpressSchema.parse(req.body);

    const [habs] = await db.query<RowDataPacket[]>(
      `SELECT id, numero, estado_ocupacion, estado_limpieza, activo FROM habitaciones WHERE id = ?`,
      [data.habitacion_id]
    );
    const hab = habs[0];
    if (!hab) throw new NotFoundError('Habitación no encontrada');
    if (!hab.activo) throw new BadRequestError('La habitación está inactiva');
    if (hab.estado_ocupacion !== 'disponible') throw new BadRequestError(`La habitación ${hab.numero} no está disponible (${hab.estado_ocupacion})`);
    if (hab.estado_limpieza !== 'limpia') throw new BadRequestError(`La habitación ${hab.numero} no está limpia todavía`);

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();

      let clienteId: number;
      if (data.cliente_id) {
        const [existe] = await conn.query<RowDataPacket[]>('SELECT id FROM clientes WHERE id = ? AND activo = TRUE', [data.cliente_id]);
        if (existe.length === 0) throw new NotFoundError('Cliente no encontrado');
        clienteId = data.cliente_id;
      } else if (data.cliente_nuevo) {
        const cn = data.cliente_nuevo;
        if (cn.tipo_documento === 'DNI' && !/^\d{8}$/.test(cn.numero_documento)) {
          throw new BadRequestError('El DNI debe tener exactamente 8 números');
        }
        const [dup] = await conn.query<RowDataPacket[]>('SELECT id FROM clientes WHERE tipo_documento = ? AND numero_documento = ?', [cn.tipo_documento, cn.numero_documento]);
        const existente = dup[0];
        if (existente) {
          await conn.query(
            `UPDATE clientes SET activo = TRUE, nombres = ?, apellidos = ?, nacionalidad = ?, procedencia = ?, telefono = ? WHERE id = ?`,
            [cn.nombres, cn.apellidos, cn.nacionalidad, cn.procedencia ?? null, cn.telefono ?? null, existente.id]
          );
          clienteId = existente.id;
        } else {
          const [ins] = await conn.query<ResultSetHeader>(
            `INSERT INTO clientes (tipo_documento, numero_documento, nombres, apellidos, nacionalidad, procedencia, telefono, activo, tipo_cliente) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, 'temporal')`,
            [cn.tipo_documento, cn.numero_documento, cn.nombres, cn.apellidos, cn.nacionalidad, cn.procedencia ?? null, cn.telefono ?? null]
          );
          clienteId = ins.insertId;
        }
      } else if (data.cliente_libre) {
        const [libreConfig] = await conn.query<RowDataPacket[]>(
          `SELECT valor FROM configuracion_hotel WHERE clave = 'cliente_libre_activo'`
        );
        if (libreConfig[0]?.valor === '0') {
          throw new BadRequestError('La opción "cliente libre" está desactivada. Registra los datos del huésped.');
        }
        // Un cliente placeholder por estancia, con documento único, para
        // regularizarlo después sin mezclar estancias de distintas personas.
        const docLibre = `LIBRE-${Date.now()}`;
        const [ins] = await conn.query<ResultSetHeader>(
          `INSERT INTO clientes (tipo_documento, numero_documento, nombres, apellidos, nacionalidad, activo, tipo_cliente, notas)
           VALUES ('Otros', ?, 'Cliente', 'Libre', 'Peruana', TRUE, 'temporal', ?)`,
          [docLibre, `Check-in sin datos: ${data.cliente_libre.comentario}`]
        );
        clienteId = ins.insertId;
      } else {
        throw new BadRequestError('Falta cliente_id, cliente_nuevo o cliente_libre');
      }

      const notasReserva = data.cliente_libre
        ? [`CLIENTE LIBRE: ${data.cliente_libre.comentario}`, data.notas].filter(Boolean).join(' | ')
        : data.notas ?? null;

      const ahora = new Date();
      const checkIn = formatDateTimeLocal(ahora);
      const checkOut = new Date(ahora);
      if (data.tipo_estancia === 'por_noche') {
        checkOut.setDate(checkOut.getDate() + (data.noches ?? 1));
        const [horaConfig] = await conn.query<RowDataPacket[]>(
          `SELECT valor FROM configuracion_hotel WHERE clave = 'horario_check_out'`
        );
        const [horaCheckOut, minCheckOut] = (horaConfig[0]?.valor ?? '11:00').split(':').map(Number);
        checkOut.setHours(
          Number.isFinite(horaCheckOut) ? horaCheckOut : 11,
          Number.isFinite(minCheckOut) ? minCheckOut : 0,
          0, 0
        );
      } else if (data.hora_salida) {
        // Por horas: la salida es la hora elegida (hoy, o mañana si cruza el día)
        const [hs, ms] = data.hora_salida.split(':').map(Number);
        if (data.cruza_dia) checkOut.setDate(checkOut.getDate() + 1);
        checkOut.setHours(hs ?? 0, ms ?? 0, 0, 0);
        if (checkOut.getTime() <= ahora.getTime()) {
          throw new BadRequestError('La hora de salida elegida ya pasó. Elige una hora posterior a la actual.');
        }
      } else {
        checkOut.setHours(checkOut.getHours() + (data.horas ?? 1));
      }
      const checkOutStr = formatDateTimeLocal(checkOut);

      const [ultima] = await conn.query<RowDataPacket[]>(
        `SELECT codigo FROM reservas WHERE codigo LIKE CONCAT('R-', YEAR(NOW()), '-%') ORDER BY id DESC LIMIT 1`
      );
      let numero = 1;
      const ultimoCodigo = ultima[0]?.codigo as string | undefined;
      if (ultimoCodigo) {
        const partes = ultimoCodigo.split('-');
        numero = parseInt(partes[partes.length - 1] ?? '0', 10) + 1;
      }
      const codigo = `R-${new Date().getFullYear()}-${String(numero).padStart(5, '0')}`;

      const [resRes] = await conn.query<ResultSetHeader>(
        `INSERT INTO reservas (
           codigo, cliente_id, habitacion_id, recepcionista_id,
           fecha_check_in, fecha_check_out,
           noches, horas, tipo_estancia,
           precio_total, monto_pagado, estado_pago, metodo_pago,
           numero_operacion, telefono_pago,
           estado, origen, notas
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pagado', ?, ?, ?, 'activa', 'presencial', ?)`,
        [
          codigo, clienteId, data.habitacion_id, req.user!.userId,
          checkIn, checkOutStr,
          data.tipo_estancia === 'por_noche' ? data.noches ?? 1 : null,
          data.tipo_estancia === 'por_horas' ? data.horas ?? 1 : null,
          data.tipo_estancia, data.precio_total, data.precio_total,
          data.metodo_pago, data.numero_operacion ?? null, data.telefono_pago ?? null,
          notasReserva,
        ]
      );
      const reservaId = resRes.insertId;

      for (const a of data.acompanantes) {
        await conn.query(
          `INSERT INTO reserva_acompanantes
             (reserva_id, nombres, apellidos, es_menor_edad, edad, tipo_documento, numero_documento, notas)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            reservaId, a.nombres.trim(), a.apellidos.trim(), a.es_menor_edad,
            a.edad ?? null, a.tipo_documento ?? null, a.numero_documento ?? null, a.notas ?? null,
          ]
        );
      }

      if (data.precio_total > 0) {
        await conn.query(
          `INSERT INTO cobros (reserva_id, concepto, tipo_cobro, monto, metodo_pago, recepcionista_id)
           VALUES (?, ?, 'anticipo_reserva', ?, ?, ?)`,
          [reservaId, `Recepción Express - Reserva ${codigo}`, data.precio_total, data.metodo_pago, req.user!.userId]
        );
      }

      await conn.query(`UPDATE habitaciones SET estado_ocupacion = 'ocupada' WHERE id = ?`, [data.habitacion_id]);
      await conn.query(
        `UPDATE clientes SET total_estancias = total_estancias + 1, monto_total_gastado = monto_total_gastado + ?, fecha_ultima_estancia = NOW() WHERE id = ?`,
        [data.precio_total, clienteId]
      );

      await conn.commit();

      try {
        const io = getIO();
        io.to('recepcion').emit('cobro:nuevo', {
          id: reservaId, codigo,
          concepto: `Recepción Express - Hab. ${hab.numero}`,
          monto: data.precio_total, metodo_pago: data.metodo_pago,
          recepcionista_nombre: req.user!.username,
          fecha: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('[recepcion-express] socket error', err);
      }

      res.status(201).json({
        ok: true, reserva_id: reservaId, cliente_id: clienteId,
        codigo, habitacion_numero: hab.numero,
        precio_total: data.precio_total, check_in: checkIn, check_out: checkOutStr,
      });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ============================================================================
// POST /api/reservas/:id/check-out
// ============================================================================
// Si la reserva tiene consumo de tienda sin cobrar (cargado a la habitación), el check-out lo cobra en el
// mismo paso: hay que indicar con qué método paga (cobro_consumo). Sin eso responde 409 con el monto.
const checkOutSchema = z.object({
  cobro_consumo: z
    .object({
      metodo_pago: z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia']),
      numero_operacion: z.string().max(50).nullable().optional(),
    })
    .optional(),
});

reservasRouter.post(
  '/:id/check-out',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { cobro_consumo } = checkOutSchema.parse(req.body ?? {});
    if (
      cobro_consumo &&
      ['yape', 'plin', 'transferencia'].includes(cobro_consumo.metodo_pago) &&
      !cobro_consumo.numero_operacion
    ) {
      throw new BadRequestError('Para Yape, Plin o Transferencia es obligatorio el N° de operación');
    }

    const [reservas] = await db.query<RowDataPacket[]>(
      `SELECT id, codigo, habitacion_id, estado FROM reservas WHERE id = ?`, [id]
    );
    const reserva = reservas[0];
    if (!reserva) throw new NotFoundError('Reserva no encontrada');

    if (reserva.estado === 'check_out') throw new BadRequestError('La reserva ya tiene check-out');
    if (reserva.estado === 'cancelada') throw new BadRequestError('La reserva está cancelada');

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();

      const [consumo] = await conn.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(subtotal), 0) AS total FROM ventas_productos WHERE reserva_id = ? AND pagado = 0 FOR UPDATE`,
        [id]
      );
      const consumoPendiente = Number(consumo[0]?.total) || 0;
      if (consumoPendiente > 0 && !cobro_consumo) {
        await conn.rollback();
        res.status(409).json({
          error: `Esta reserva tiene consumo de tienda sin cobrar: S/ ${consumoPendiente.toFixed(2)}. Cóbralo al hacer el check-out.`,
          details: { codigo: 'CONSUMO_PENDIENTE', consumo_pendiente: consumoPendiente },
        });
        return;
      }
      if (consumoPendiente > 0 && cobro_consumo) {
        await conn.query(
          `UPDATE ventas_productos
           SET metodo_pago = ?, numero_operacion = ?, pagado = 1, pagado_en = NOW()
           WHERE reserva_id = ? AND pagado = 0`,
          [cobro_consumo.metodo_pago, cobro_consumo.numero_operacion ?? null, id]
        );
      }

      await conn.query(`UPDATE reservas SET estado = 'check_out', fecha_check_out_real = NOW() WHERE id = ?`, [id]);
      await conn.query(`UPDATE habitaciones SET estado_ocupacion = 'disponible', estado_limpieza = 'sucia' WHERE id = ?`, [reserva.habitacion_id]);
      await conn.commit();

      try {
        const io = getIO();
        io.to('limpieza').emit('habitacion:por_limpiar', { habitacion_id: reserva.habitacion_id });
        io.to('admins').emit('reserva:check_out', { reserva_id: id, codigo: reserva.codigo });
      } catch (err) {
        console.warn('[check-out] socket error', err);
      }

      res.json({ ok: true, codigo: reserva.codigo, consumo_cobrado: consumoPendiente });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ============================================================================
// POST /api/reservas/:id/cancelar
// ============================================================================
const cancelarSchema = z.object({
  motivo: z.string().min(3).max(500).optional(),
  no_show: z.boolean().optional().default(false),
});

reservasRouter.post(
  '/:id/cancelar',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { motivo, no_show } = cancelarSchema.parse(req.body);

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.id, r.codigo, r.habitacion_id, r.estado,
              (r.estado = 'activa' AND r.fecha_check_in <= NOW() AND h.estado_ocupacion = 'ocupada') AS huesped_en_habitacion
       FROM reservas r JOIN habitaciones h ON h.id = r.habitacion_id WHERE r.id = ?`, [id]
    );
    const reserva = rows[0];
    if (!reserva) throw new NotFoundError('Reserva no encontrada');

    if (reserva.estado === 'cancelada') throw new BadRequestError('La reserva ya está cancelada');
    if (reserva.estado === 'check_out') throw new BadRequestError('La reserva ya tiene check-out');

    // Con el huésped ya en la habitación la reserva no se cancela: se termina con check-out
    // (y si se pasó de su hora, se cobra tiempo extra o se extiende la estadía).
    if (Number(reserva.huesped_en_habitacion) === 1 && !no_show) {
      throw new BadRequestError('El huésped ya está en la habitación: no se puede cancelar. Haz el check-out, o extiende sus horas/noches si se queda más tiempo (se cobra el tiempo extra).');
    }

    const nuevoEstado = no_show ? 'no_show' : 'cancelada';
    const etiqueta = no_show ? 'No se presentó' : 'Cancelada';
    await db.query(
      `UPDATE reservas SET estado = ?, notas = CONCAT(IFNULL(notas,''), ' | ', ?, ': ', ?) WHERE id = ?`,
      [nuevoEstado, etiqueta, motivo ?? 'Sin motivo', id]
    );
    // Solo se libera la habitación si no hay otra reserva en curso o para hoy:
    // cancelar una reserva futura no debe tocar a quien está hospedado ahora.
    const [otras] = await db.query<RowDataPacket[]>(
      `SELECT id FROM reservas
       WHERE habitacion_id = ? AND id <> ? AND estado IN ('activa', 'fecha_abierta')
         AND DATE(fecha_check_in) <= CURDATE()
       LIMIT 1`,
      [reserva.habitacion_id, id]
    );
    if (otras.length === 0) {
      await db.query(
        `UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ? AND estado_ocupacion != 'ocupada'`,
        [reserva.habitacion_id]
      );
      await db.query(
        `UPDATE habitaciones SET estado_ocupacion = 'disponible', estado_limpieza = 'sucia' WHERE id = ? AND estado_ocupacion = 'ocupada'`,
        [reserva.habitacion_id]
      );
    }

    try {
      const io = getIO();
      io.to('admins').emit('reserva:cancelada', { reserva_id: id, codigo: reserva.codigo, motivo });
      io.to('recepcion').emit('reserva:cancelada', { reserva_id: id, codigo: reserva.codigo, motivo });
    } catch (err) {
      console.warn('[cancelar] socket error', err);
    }

    res.json({ ok: true, codigo: reserva.codigo });
  })
);

// ============================================================================
// POST /api/reservas/:id/fijar-salida — define (o cambia) la hora a la que se va el huésped.
// Sirve, por ejemplo, para una estancia de fecha abierta que no tenía salida, o cuando el
// cliente avisa "me quedo hasta la 1 de la madrugada". Así la alerta de "pasado de hora" avisa bien.
// ============================================================================
const fijarSalidaSchema = z.object({
  fecha_check_out: z.string().regex(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/),
});

reservasRouter.post(
  '/:id/fijar-salida',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { fecha_check_out } = fijarSalidaSchema.parse(req.body);

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, codigo, habitacion_id, estado, fecha_check_in FROM reservas WHERE id = ?',
      [id]
    );
    const r = rows[0];
    if (!r) throw new NotFoundError('Reserva no encontrada');
    if (!['activa', 'fecha_abierta'].includes(String(r.estado))) {
      throw new BadRequestError('Solo se puede fijar la salida de una estancia en curso');
    }
    const salida = new Date(fecha_check_out);
    if (Number.isNaN(salida.getTime())) throw new BadRequestError('Fecha de salida inválida');
    if (salida.getTime() <= Date.now()) throw new BadRequestError('La hora de salida debe ser posterior a la hora actual');
    if (salida.getTime() <= new Date(r.fecha_check_in).getTime()) throw new BadRequestError('La salida debe ser posterior a la entrada');

    // No debe chocar con otra reserva de la misma habitación
    const [cruces] = await db.query<RowDataPacket[]>(
      `SELECT codigo FROM reservas
       WHERE habitacion_id = ? AND id <> ? AND estado = 'activa'
         AND fecha_check_in < ? AND COALESCE(fecha_check_out, DATE_ADD(fecha_check_in, INTERVAL 1 DAY)) > ?
       LIMIT 1`,
      [r.habitacion_id, id, fecha_check_out, r.fecha_check_in]
    );
    if (cruces[0]) {
      throw new BadRequestError(`Esa hora choca con la reserva ${cruces[0].codigo} de la misma habitación. Elige una salida más temprano.`);
    }

    await db.query(
      `UPDATE reservas SET fecha_check_out = ?, notas = CONCAT(IFNULL(notas, ''), ' | Salida fijada: ', ?) WHERE id = ?`,
      [fecha_check_out.replace('T', ' '), fecha_check_out.replace('T', ' ').slice(0, 16), id]
    );
    res.json({ ok: true, codigo: r.codigo, fecha_check_out });
  })
);

// ============================================================================
// POST /api/reservas/:id/cobrar-saldo
// ============================================================================
const cobrarSaldoSchema = z.object({
  monto: z.number().positive(),
  metodo_pago: z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia']),
  numero_operacion: z.string().max(50).nullable().optional(),
  telefono_pago: z.string().max(20).nullable().optional(),
});

reservasRouter.post(
  '/:id/cobrar-saldo',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = cobrarSaldoSchema.parse(req.body);

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, codigo, precio_total, monto_pagado, estado_pago, estado FROM reservas WHERE id = ?', [id]
    );
    const reserva = rows[0];
    if (!reserva) throw new NotFoundError('Reserva no encontrada');

    if (reserva.estado !== 'activa') throw new BadRequestError('Solo se puede cobrar en reservas activas');

    const saldo = Number(reserva.precio_total) - Number(reserva.monto_pagado);
    if (saldo <= 0) throw new BadRequestError('La reserva ya está pagada completamente');

    const nuevoMontoPagado = Number(reserva.monto_pagado) + data.monto;
    const nuevoEstado = nuevoMontoPagado >= Number(reserva.precio_total) ? 'pagado' : 'parcial';

    await db.query(
      `UPDATE reservas SET monto_pagado = ?, estado_pago = ?, metodo_pago = ?,
         numero_operacion = COALESCE(?, numero_operacion), telefono_pago = COALESCE(?, telefono_pago)
       WHERE id = ?`,
      [nuevoMontoPagado, nuevoEstado, data.metodo_pago, data.numero_operacion ?? null, data.telefono_pago ?? null, id]
    );

    try {
      await db.query(
        `INSERT INTO cobros (reserva_id, concepto, monto, metodo_pago, recepcionista_id, tipo_cobro)
         VALUES (?, ?, ?, ?, ?, 'anticipo_reserva')`,
        [id, `Cobro saldo pendiente - Reserva ${reserva.codigo}`, data.monto, data.metodo_pago, req.user!.userId]
      );
    } catch (e) {
      console.warn('[cobrar-saldo] no se pudo registrar en cobros:', e);
    }

    res.json({ ok: true, monto_cobrado: data.monto, monto_pagado: nuevoMontoPagado, estado_pago: nuevoEstado });
  })
);

// ============================================================================
// POST /api/reservas/:id/devolucion
// ============================================================================
const devolucionSchema = z.object({
  monto: z.number().positive(),
  motivo: z.string().min(3).max(500).optional(),
});

reservasRouter.post(
  '/:id/devolucion',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { monto, motivo } = devolucionSchema.parse(req.body);

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, codigo, precio_total, monto_pagado, estado_pago, estado FROM reservas WHERE id = ?', [id]
    );
    const reserva = rows[0];
    if (!reserva) throw new NotFoundError('Reserva no encontrada');

    if (reserva.estado !== 'cancelada') throw new BadRequestError('Solo se puede hacer devolución en reservas canceladas');
    if (monto > Number(reserva.monto_pagado)) throw new BadRequestError(`El monto a devolver (S/ ${monto}) no puede ser mayor al monto pagado (S/ ${reserva.monto_pagado})`);

    await db.query(`UPDATE reservas SET estado_pago = 'reembolsado' WHERE id = ?`, [id]);

    try {
      await db.query(
        `INSERT INTO cobros (reserva_id, concepto, monto, metodo_pago, recepcionista_id, tipo_cobro)
         VALUES (?, ?, ?, 'efectivo', ?, 'devolucion')`,
        [
          id,
          `Devolución - Reserva ${reserva.codigo}${motivo ? ': ' + motivo : ''}`,
          -Math.abs(monto),
          req.user!.userId,
        ]
      );
    } catch (e) {
      console.warn('[devolucion] no se pudo registrar en cobros:', e);
    }

    res.json({ ok: true, monto_devuelto: monto });
  })
);

// ============================================================================
// Acompañantes de la reserva — el titular sigue siendo reservas.cliente_id.
// Un menor de edad SIEMPRE requiere nombre y edad; un adulto acompañante es
// opcional de registrar (ej. pareja + hijo de 3 años en hab. de 2 personas).
// (Ver acompananteInputSchema más arriba, compartido con recepcion-express)
// ============================================================================

// GET /api/reservas/:id/tarifas-extra — precios de 1/2/3 horas extra según el
// tipo de habitación de la reserva (los usa el panel "Extender horas").
reservasRouter.get(
  '/:id/tarifas-extra',
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT te.horas_extra, te.precio
       FROM reservas r
       JOIN habitaciones h ON h.id = r.habitacion_id
       JOIN tarifas_horas_extra te ON te.tipo_habitacion = h.tipo
       WHERE r.id = ?
       ORDER BY te.horas_extra`,
      [reservaId]
    );
    res.json({
      tarifas: rows.map((r) => ({ horas_extra: Number(r.horas_extra), precio: Number(r.precio) })),
    });
  })
);

// ============================================================================
// Extensiones de estadía (modal de habitación ocupada). Cada una registra su
// cobro en `cobros` y corre la hora de salida de la reserva.
// ============================================================================
const extensionPagoSchema = {
  monto: z.number().positive(),
  metodo_pago: z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia', 'online']),
  numero_operacion: z.string().max(50).nullable().optional(),
  telefono_pago: z.string().max(20).nullable().optional(),
};

async function horaCheckOutConfigurada(): Promise<string> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT valor FROM configuracion_hotel WHERE clave = 'horario_check_out'`
  );
  const valor = String(rows[0]?.valor ?? '11:00');
  return /^\d{1,2}:\d{2}/.test(valor) ? valor.slice(0, 5).padStart(5, '0') : '11:00';
}

function pagoDe(d: { metodo_pago: 'efectivo' | 'tarjeta' | 'yape' | 'plin' | 'transferencia' | 'online'; numero_operacion?: string | null | undefined; telefono_pago?: string | null | undefined }) {
  return { metodo_pago: d.metodo_pago, numero_operacion: d.numero_operacion ?? null, telefono_pago: d.telefono_pago ?? null };
}

reservasRouter.post(
  '/:id/extension-horas',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = z.object({ horas_extra: z.number().int().min(1).max(12), ...extensionPagoSchema }).parse(req.body);
    res.status(201).json(await registrarExtension(req.user!.userId, req.user!.rol, id, 'horas', d.horas_extra, d.monto, pagoDe(d), await horaCheckOutConfigurada()));
  })
);

reservasRouter.post(
  '/:id/extension-noches',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = z.object({ noches_extra: z.number().int().min(1).max(30), ...extensionPagoSchema }).parse(req.body);
    res.status(201).json(await registrarExtension(req.user!.userId, req.user!.rol, id, 'noches', d.noches_extra, d.monto, pagoDe(d), await horaCheckOutConfigurada()));
  })
);

reservasRouter.post(
  '/:id/convertir-a-noche',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = z.object(extensionPagoSchema).parse(req.body);
    res.status(201).json(await registrarExtension(req.user!.userId, req.user!.rol, id, 'convertir_a_noche', 1, d.monto, pagoDe(d), await horaCheckOutConfigurada()));
  })
);

// GET /api/reservas/:id/tarifa-franja-actual — precio sugerido para convertir una
// estadía por horas en noche completa: la tarifa "hasta mañana" de la matriz de
// gerencia según el tipo de habitación y la hora en que entró el huésped.
reservasRouter.get(
  '/:id/tarifa-franja-actual',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const reserva = await leerReservaExtra(id);
    const entrada = new Date(reserva.fecha_check_in.replace(' ', 'T'));

    let franja: string | null = null;
    let precioSugerido = reserva.precio_base_noche;
    try {
      // Una salida a las 23:59 no la alcanza ningún tramo por hora: devuelve el tramo "hasta mañana"
      const salida = new Date(entrada);
      salida.setHours(23, 59, 0, 0);
      const t = await calcularTarifaMatriz(reserva.habitacion_tipo as TipoHabitacion, entrada, salida);
      franja = t.turno;
      if (t.tramoCheckout === 'HASTA_MAÑANA') precioSugerido = Number(t.precio);
    } catch {
      // Sin tarifa en la matriz para ese tipo/turno: se queda el precio base de la habitación
    }

    res.json({
      franja,
      precio_sugerido: precioSugerido,
      precio_base_noche: reserva.precio_base_noche,
    });
  })
);

// GET /api/reservas/:id/acompanantes
reservasRouter.get(
  '/:id/acompanantes',
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, nombres, apellidos, es_menor_edad, edad, tipo_documento, numero_documento, notas
       FROM reserva_acompanantes WHERE reserva_id = ? ORDER BY id`,
      [reservaId]
    );
    res.json(rows.map((r) => ({ ...r, es_menor_edad: !!r.es_menor_edad })));
  })
);

// POST /api/reservas/:id/acompanantes
reservasRouter.post(
  '/:id/acompanantes',
  asyncHandler(async (req, res) => {
    const reservaId = Number(req.params.id);
    const data = acompananteInputSchema.parse(req.body);

    const [reservas] = await db.query<RowDataPacket[]>('SELECT id FROM reservas WHERE id = ?', [reservaId]);
    if (reservas.length === 0) throw new NotFoundError('Reserva no encontrada');

    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO reserva_acompanantes
         (reserva_id, nombres, apellidos, es_menor_edad, edad, tipo_documento, numero_documento, notas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reservaId,
        data.nombres.trim(),
        data.apellidos.trim(),
        data.es_menor_edad,
        data.edad ?? null,
        data.tipo_documento ?? null,
        data.numero_documento ?? null,
        data.notas ?? null,
      ]
    );

    res.status(201).json({ id: result.insertId, ...data });
  })
);

// DELETE /api/reservas/acompanantes/:acompananteId
reservasRouter.delete(
  '/acompanantes/:acompananteId',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.acompananteId);
    const [result] = await db.query<ResultSetHeader>(
      'DELETE FROM reserva_acompanantes WHERE id = ?',
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Acompañante no encontrado');
    res.json({ ok: true });
  })
);