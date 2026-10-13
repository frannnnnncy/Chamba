// ============================================================================
// tiempoExtraService.ts — cobros por tiempo extra de una reserva
//
// Lo usan:
//   - /api/cobros-hora-extra  (huésped pasado de hora: horas / día entero / manual)
//   - /api/reservas/:id/extension-horas | extension-noches | convertir-a-noche
//
// Todo cobro se registra en `cobros` (tipo 'servicio_extra'), que es el libro de
// ingresos del día y de Caja. No se toca reservas.monto_pagado ni precio_total
// para no contar el mismo dinero dos veces.
// ============================================================================

import type { PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { db } from '../config/db.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { getIO } from '../sockets/index.js';

export type MetodoPagoExtra = 'efectivo' | 'tarjeta' | 'yape' | 'plin' | 'transferencia' | 'online';

export interface DatosPago {
  metodo_pago: MetodoPagoExtra;
  numero_operacion?: string | null;
  telefono_pago?: string | null;
}

export interface ReservaExtra {
  id: number;
  codigo: string;
  estado: string;
  tipo_estancia: string;
  fecha_check_in: string;
  fecha_check_out: string | null;
  noches: number | null;
  horas: number | null;
  habitacion_id: number;
  cliente_id: number | null;
  habitacion_numero: string;
  habitacion_tipo: string;
  precio_base_noche: number;
  minutos_pasados: number;
}

export interface OpcionesTiempoExtra {
  reserva_id: number;
  codigo: string;
  habitacion_numero: string;
  minutos_pasados: number;
  /** Horas que se pasó, redondeadas hacia arriba (mínimo 1 si ya pasó la hora) */
  horas_pasadas: number;
  tarifas_horas: { horas: number; precio: number }[];
  precio_dia_entero: number;
  /** Días que se pasó, redondeados hacia arriba (0 si aún no se pasa) */
  dias_pasados: number;
  /** Costo de toda la estadía extra: días pasados × precio de un día (mínimo 1 día) */
  total_dias_sugerido: number;
  /** Modalidad que conviene según cuánto se pasó */
  recomendada: 'horas' | 'dia_entero';
}

/** Lee una reserva con los datos de su habitación y cuánto se pasó de hora. */
export async function leerReservaExtra(reservaId: number, conn?: PoolConnection): Promise<ReservaExtra> {
  const ejecutor = conn ?? db;
  const [rows] = await ejecutor.query<RowDataPacket[]>(
    `SELECT r.id, r.codigo, r.estado, r.tipo_estancia, r.fecha_check_in, r.fecha_check_out,
            r.noches, r.horas, r.habitacion_id, r.cliente_id,
            h.numero AS habitacion_numero, h.tipo AS habitacion_tipo, h.precio_base_noche,
            COALESCE(TIMESTAMPDIFF(MINUTE, r.fecha_check_out, NOW()), 0) AS minutos_pasados
     FROM reservas r
     JOIN habitaciones h ON h.id = r.habitacion_id
     WHERE r.id = ?`,
    [reservaId]
  );
  const r = rows[0];
  if (!r) throw new NotFoundError('Reserva no encontrada');
  return {
    id: r.id,
    codigo: r.codigo,
    estado: r.estado,
    tipo_estancia: r.tipo_estancia,
    fecha_check_in: r.fecha_check_in,
    fecha_check_out: r.fecha_check_out,
    noches: r.noches,
    horas: r.horas,
    habitacion_id: r.habitacion_id,
    cliente_id: r.cliente_id,
    habitacion_numero: r.habitacion_numero,
    habitacion_tipo: r.habitacion_tipo,
    precio_base_noche: Number(r.precio_base_noche),
    minutos_pasados: Number(r.minutos_pasados),
  };
}

async function tarifasHorasExtra(tipoHabitacion: string): Promise<{ horas: number; precio: number }[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT horas_extra, precio FROM tarifas_horas_extra WHERE tipo_habitacion = ? ORDER BY horas_extra',
    [tipoHabitacion]
  );
  return rows.map((t) => ({ horas: Number(t.horas_extra), precio: Number(t.precio) }));
}

export async function opcionesTiempoExtra(reservaId: number): Promise<OpcionesTiempoExtra> {
  const reserva = await leerReservaExtra(reservaId);
  const tarifas = await tarifasHorasExtra(reserva.habitacion_tipo);
  const minutos = Math.max(0, reserva.minutos_pasados);
  const horasPasadas = minutos > 0 ? Math.ceil(minutos / 60) : 0;
  const diasPasados = minutos > 0 ? Math.ceil(minutos / 1440) : 0;
  const maxHoras = tarifas.length > 0 ? Math.max(...tarifas.map((t) => t.horas)) : 0;
  return {
    reserva_id: reserva.id,
    codigo: reserva.codigo,
    habitacion_numero: reserva.habitacion_numero,
    minutos_pasados: minutos,
    horas_pasadas: horasPasadas,
    tarifas_horas: tarifas,
    precio_dia_entero: reserva.precio_base_noche,
    dias_pasados: diasPasados,
    total_dias_sugerido: Math.max(diasPasados, 1) * reserva.precio_base_noche,
    // Pasó un día completo o más: lo que corresponde es cobrar los días, no horas sueltas
    recomendada: minutos < 1440 && tarifas.length > 0 && horasPasadas <= maxHoras ? 'horas' : 'dia_entero',
  };
}

/** Precio de N horas extra según la tarifa de la habitación, o null si no hay. */
export async function precioHorasExtra(tipoHabitacion: string, horas: number): Promise<number | null> {
  const t = (await tarifasHorasExtra(tipoHabitacion)).find((x) => x.horas === horas);
  return t ? t.precio : null;
}

/**
 * Inserta un cobro 'servicio_extra' ligado a la reserva respetando el tope
 * diario de boleta del recepcionista (igual que POST /api/cobros).
 */
export async function insertarCobroExtra(
  conn: PoolConnection,
  userId: number,
  rol: string,
  reserva: ReservaExtra,
  concepto: string,
  monto: number,
  pago: DatosPago
): Promise<number> {
  if (['yape', 'plin', 'transferencia'].includes(pago.metodo_pago) && !pago.numero_operacion?.trim()) {
    throw new BadRequestError('Para Yape, Plin o Transferencia es obligatorio el N° de operación');
  }

  const [config] = await conn.query<RowDataPacket[]>(
    `SELECT valor FROM configuracion_hotel WHERE clave = 'tope_boleta_diario'`
  );
  const tope = Number(config[0]?.valor) || 250;
  const [acumulado] = await conn.query<RowDataPacket[]>(
    `SELECT COALESCE(SUM(monto), 0) AS total FROM cobros
     WHERE recepcionista_id = ? AND DATE(fecha) = CURDATE() AND anulado = FALSE`,
    [userId]
  );
  const acumuladoHoy = Number(acumulado[0]?.total) || 0;
  // El tope de boleta diario es de recepción; el admin puede cobrar montos mayores (ej. varios días)
  if (rol !== 'admin' && acumuladoHoy + monto > tope) {
    throw new BadRequestError(
      `Este cobro superaría el tope diario de S/${tope.toFixed(2)}. ` +
        `Llevas S/${acumuladoHoy.toFixed(2)} hoy — quedan S/${Math.max(0, tope - acumuladoHoy).toFixed(2)} disponibles.`
    );
  }

  const [result] = await conn.query<ResultSetHeader>(
    `INSERT INTO cobros
       (concepto, tipo_cobro, monto, metodo_pago, numero_operacion, telefono_pago,
        cliente_id, reserva_id, habitacion_id, recepcionista_id)
     VALUES (?, 'servicio_extra', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      concepto,
      monto,
      pago.metodo_pago,
      pago.numero_operacion?.trim() || null,
      pago.telefono_pago?.trim() || null,
      reserva.cliente_id,
      reserva.id,
      reserva.habitacion_id,
      userId,
    ]
  );
  return result.insertId;
}

/** Avisa a recepción/admin que entró un cobro (mismo evento que POST /api/cobros). */
export async function avisarCobroNuevo(cobroId: number): Promise<void> {
  try {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT c.id, c.codigo, c.concepto, c.monto, c.metodo_pago, c.fecha,
              (SELECT CONCAT(nombres, ' ', apellidos) FROM usuarios WHERE id = c.recepcionista_id) AS recepcionista_nombre
       FROM cobros c WHERE c.id = ?`,
      [cobroId]
    );
    const c = rows[0];
    if (!c) return;
    getIO().to('recepcion').emit('cobro:nuevo', {
      id: c.id,
      codigo: c.codigo,
      concepto: c.concepto,
      monto: Number(c.monto),
      metodo_pago: c.metodo_pago,
      recepcionista_nombre: c.recepcionista_nombre,
      fecha: c.fecha,
    });
  } catch (err) {
    console.warn('[tiempoExtra] no se pudo emitir cobro:nuevo', err);
  }
}

// ----------------------------------------------------------------------------
// Cobro por tiempo extra de un huésped pasado de hora
// ----------------------------------------------------------------------------

export interface RegistroTiempoExtra {
  reserva_id: number;
  modalidad: 'horas' | 'dia_entero' | 'manual';
  horas_extra?: number | undefined;
  /** Días a cobrar en la modalidad dia_entero (por defecto, los que se pasó) */
  dias?: number | undefined;
  monto?: number | undefined;
  cobrado: boolean;
  justificacion?: string | undefined;
  pago?: DatosPago | undefined;
}

export async function registrarTiempoExtra(userId: number, rol: string, datos: RegistroTiempoExtra) {
  const conn = (await db.getConnection()) as PoolConnection;
  try {
    await conn.beginTransaction();

    const reserva = await leerReservaExtra(datos.reserva_id, conn);
    if (reserva.estado !== 'activa') throw new BadRequestError('Solo se puede cobrar tiempo extra en reservas activas');

    // El monto lo define el servidor para "horas" y "día entero"; solo "manual" lo escribe recepción
    let monto: number;
    let horas = 0;
    let dias = 0;
    let concepto: string;
    if (datos.modalidad === 'horas') {
      horas = datos.horas_extra ?? 0;
      const precio = await precioHorasExtra(reserva.habitacion_tipo, horas);
      if (precio === null) throw new BadRequestError('No hay tarifa de horas extra para esa cantidad de horas');
      monto = precio;
      concepto = `Hora extra (${horas}h) - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
    } else if (datos.modalidad === 'dia_entero') {
      if (reserva.precio_base_noche <= 0) throw new BadRequestError('La habitación no tiene precio base para cobrar un día entero');
      dias = datos.dias ?? Math.max(1, Math.ceil(Math.max(0, reserva.minutos_pasados) / 1440));
      monto = reserva.precio_base_noche * dias;
      concepto =
        dias === 1
          ? `Día entero adicional - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`
          : `${dias} días adicionales - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
    } else {
      monto = datos.monto ?? 0;
      if (monto <= 0) throw new BadRequestError('Escribe el monto a cobrar');
      concepto = `Cobro por tiempo extra - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
    }

    const justificacion = (datos.justificacion ?? '').trim();
    if ((!datos.cobrado || datos.modalidad === 'manual') && justificacion.length < 5) {
      throw new BadRequestError(
        datos.cobrado ? 'Explica en la justificación por qué cobras ese monto' : 'Escribe por qué no se cobra (mínimo 5 caracteres)'
      );
    }

    let cobroId: number | null = null;
    if (datos.cobrado) {
      if (!datos.pago) throw new BadRequestError('Indica el método de pago');
      cobroId = await insertarCobroExtra(conn, userId, rol, reserva, concepto, monto, datos.pago);
    }

    await conn.query(
      `INSERT INTO cobros_hora_extra
         (reserva_id, modalidad, horas_extra, dias, monto, cobrado, cobro_id, justificacion, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [reserva.id, datos.modalidad, horas, dias || null, monto, datos.cobrado ? 1 : 0, cobroId, justificacion, userId]
    );

    // Se corre la hora de salida para que el aviso de "pasado de hora" se apague
    // (también cuando se perdona el cobro: ese tiempo ya quedó resuelto).
    if (reserva.fecha_check_out) {
      if (datos.modalidad === 'horas') {
        await conn.query('UPDATE reservas SET fecha_check_out = DATE_ADD(fecha_check_out, INTERVAL ? HOUR) WHERE id = ?', [horas, reserva.id]);
      } else if (datos.modalidad === 'dia_entero') {
        await conn.query('UPDATE reservas SET fecha_check_out = DATE_ADD(fecha_check_out, INTERVAL ? DAY) WHERE id = ?', [dias, reserva.id]);
      }
    }

    await conn.commit();
    if (cobroId) await avisarCobroNuevo(cobroId);
    return { ok: true, cobro_id: cobroId, monto, cobrado: datos.cobrado };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ----------------------------------------------------------------------------
// Extensiones desde el modal de habitación ocupada
// ----------------------------------------------------------------------------

export type TipoExtension = 'horas' | 'noches' | 'convertir_a_noche';

export async function registrarExtension(
  userId: number,
  rol: string,
  reservaId: number,
  tipo: TipoExtension,
  cantidad: number,
  monto: number,
  pago: DatosPago,
  horaCheckOut: string
) {
  if (monto <= 0) throw new BadRequestError('El monto debe ser mayor a 0');
  const conn = (await db.getConnection()) as PoolConnection;
  try {
    await conn.beginTransaction();
    const reserva = await leerReservaExtra(reservaId, conn);
    if (reserva.estado !== 'activa' && reserva.estado !== 'fecha_abierta') {
      throw new BadRequestError('La reserva ya no está activa');
    }

    let concepto: string;
    if (tipo === 'horas') {
      concepto = `Extensión de ${cantidad}h - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
      await conn.query(
        `UPDATE reservas
         SET fecha_check_out = DATE_ADD(COALESCE(fecha_check_out, NOW()), INTERVAL ? HOUR),
             horas = COALESCE(horas, 0) + ?
         WHERE id = ?`,
        [cantidad, cantidad, reserva.id]
      );
    } else if (tipo === 'noches') {
      concepto = `Extensión de ${cantidad} noche(s) - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
      await conn.query(
        `UPDATE reservas
         SET fecha_check_out = DATE_ADD(COALESCE(fecha_check_out, NOW()), INTERVAL ? DAY),
             noches = COALESCE(noches, 0) + ?
         WHERE id = ?`,
        [cantidad, cantidad, reserva.id]
      );
    } else {
      concepto = `Conversión a noche completa - Hab. ${reserva.habitacion_numero} - ${reserva.codigo}`;
      // Sale al día siguiente a la hora de check-out configurada
      await conn.query(
        `UPDATE reservas
         SET tipo_estancia = 'por_noche', noches = 1, horas = NULL,
             fecha_check_out = TIMESTAMP(DATE_ADD(DATE(fecha_check_in), INTERVAL 1 DAY), ?)
         WHERE id = ?`,
        [`${horaCheckOut}:00`, reserva.id]
      );
    }

    const cobroId = await insertarCobroExtra(conn, userId, rol, reserva, concepto, monto, pago);
    await conn.commit();
    await avisarCobroNuevo(cobroId);
    return { ok: true, cobro_id: cobroId };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
