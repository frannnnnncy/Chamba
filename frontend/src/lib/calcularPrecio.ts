/**
 * Calcula el precio total de una reserva basándose en:
 * - El tipo de habitación
 * - El tipo de estancia (por noche o por horas)
 * - Las tarifas (por franja horaria) y temporadas
 * - El descuento del cliente (si es frecuente)
 *
 * Es una aproximación local del cálculo. La autoridad final está en el backend.
 */

import type {
  TipoHabitacion,
  TarifaHoraSalida,
  TemporadaConTarifas,
  TipoEstancia,
  Cliente,
} from '../types';

interface CalcularPrecioParams {
  tipoHabitacion: TipoHabitacion;
  tipoEstancia: TipoEstancia;
  fechaCheckIn: string;       // ISO string "2026-05-02T14:00"
  fechaCheckOut?: string | null;
  noches?: number | null;
  /** Fila exacta de tarifas_horas_salida ya seleccionada (entrada + salida). */
  tarifaHoraSalida?: TarifaHoraSalida | null;
  temporadas: TemporadaConTarifas[];
  cliente?: Cliente | null;
  /** Precio base de la habitación (fallback si no hay tarifas) */
  precioBase?: number;
  /** Recargo por fiestas/feriados activos (solo estancias por horas) */
  recargo?: { total: number; nombres: string[] } | null;
}

export interface PrecioCalculado {
  /** Subtotal sin descuento */
  subtotal: number;
  /** Descuento aplicado en monto */
  descuento: number;
  /** Total final */
  total: number;
  /** Detalle de cómo se calculó (para mostrar al usuario) */
  detalle: string;
  /** Si había una temporada especial */
  temporada?: string;
}

export function calcularPrecio(p: CalcularPrecioParams): PrecioCalculado {
  let subtotal = 0;
  let detalle = '';
  let temporadaUsada: string | undefined;

  if (p.tipoEstancia === 'por_horas') {
    // ── Cálculo por horas: precio exacto según hora de entrada + hora de salida ──
    if (p.tarifaHoraSalida) {
      const entradaFmt = p.tarifaHoraSalida.hora_entrada.slice(0, 5);
      const salidaFmt = p.tarifaHoraSalida.hora_salida.slice(0, 5);
      subtotal = Number(p.tarifaHoraSalida.precio);
      detalle = `Entrada ${entradaFmt} → Salida ${salidaFmt}${
        p.tarifaHoraSalida.cruza_dia ? ' (día siguiente)' : ''
      }: S/ ${subtotal.toFixed(2)}`;
      if (p.recargo && p.recargo.total > 0) {
        subtotal += p.recargo.total;
        detalle += ` + recargo ${p.recargo.nombres.join(', ')} S/ ${p.recargo.total.toFixed(2)}`;
        temporadaUsada = p.recargo.nombres.join(', ');
      }
    } else {
      subtotal = 0;
      detalle = 'Selecciona hora de entrada y hora de salida';
    }
  } else if (p.tipoEstancia === 'por_noche' && p.noches && p.noches > 0) {
    // ── Cálculo por noches ──
    const temporada = encontrarTemporada(p.fechaCheckIn, p.temporadas);
    let precioPorNoche = p.precioBase ?? 0;

    if (temporada) {
      const tarifaTemp = temporada.tarifas.find(
        (t) => t.tipo_habitacion === p.tipoHabitacion
      );
      if (tarifaTemp) {
        precioPorNoche = Number(tarifaTemp.precio);
        temporadaUsada = temporada.nombre;
      }
    }

    subtotal = precioPorNoche * p.noches;
    detalle = `${p.noches} noche${p.noches !== 1 ? 's' : ''} × S/ ${precioPorNoche.toFixed(2)}`;
    if (temporadaUsada) {
      detalle += ` (${temporadaUsada})`;
    }
  } else if (p.tipoEstancia === 'fecha_abierta') {
    subtotal = 0;
    detalle = 'Estancia con fecha abierta · se calcula al check-out';
  }

  // ── Descuento del cliente frecuente: monto fijo en soles (editable por el admin) ──
  let descuento = 0;
  if (p.cliente?.tipo_cliente === 'frecuente') {
    const monto = Number(p.cliente.descuento_monto);
    if (monto > 0) {
      descuento = Math.min(monto, subtotal);
    }
  }

  const total = Math.max(0, subtotal - descuento);

  const result: PrecioCalculado = {
    subtotal,
    descuento,
    total,
    detalle,
  };

  if (temporadaUsada) {
    result.temporada = temporadaUsada;
  }

  return result;
}

export function horaToMinutos(hora: string): number {
  const [h, m] = hora.split(':');
  return Number(h) * 60 + Number(m);
}

function encontrarTemporada(
  fechaCheckIn: string,
  temporadas: TemporadaConTarifas[]
): TemporadaConTarifas | undefined {
  const fecha = fechaCheckIn.slice(0, 10);
  return temporadas.find((t) => !!t.activo && fecha >= t.fecha_inicio && fecha <= t.fecha_fin);
}
