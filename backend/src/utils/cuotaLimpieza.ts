// ============================================================================
// cuotaLimpieza.ts — Cuota de limpieza por turno: la normal o la de temporada alta.
// Nada va fijo en el código: todo se lee de la base de datos en cada consulta, así que al
// cambiar la configuración el avance y los reportes se recalculan solos.
// ============================================================================

import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { hoyLocal } from './fecha.js';

export interface ConfigTemporadaAlta {
  activa: boolean;
  desde: string | null;
  hasta: string | null;
}

const CLAVES = ['limpieza_temporada_alta_activa', 'limpieza_temporada_alta_desde', 'limpieza_temporada_alta_hasta'] as const;

export async function leerTemporadaAlta(): Promise<ConfigTemporadaAlta> {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT clave, valor FROM configuracion_hotel WHERE clave IN (?, ?, ?)',
    [...CLAVES]
  );
  const cfg = Object.fromEntries(rows.map((r) => [r.clave as string, (r.valor as string | null) ?? '']));
  return {
    activa: cfg.limpieza_temporada_alta_activa === '1',
    desde: cfg.limpieza_temporada_alta_desde || null,
    hasta: cfg.limpieza_temporada_alta_hasta || null,
  };
}

/** ¿Hoy rige la cuota de temporada alta? (interruptor encendido y hoy dentro del rango de fechas) */
export function temporadaAltaVigente(cfg: ConfigTemporadaAlta, hoy = hoyLocal()): boolean {
  if (!cfg.activa) return false;
  if (cfg.desde && hoy < cfg.desde) return false;
  if (cfg.hasta && hoy > cfg.hasta) return false;
  return true;
}

/** La cuota que rige hoy para un turno: la de temporada alta si corresponde y existe, si no la normal */
export function cuotaEfectiva(normal: number | null, alta: number | null, vigente: boolean): number | null {
  if (vigente && alta !== null && alta !== undefined) return Number(alta);
  return normal === null || normal === undefined ? null : Number(normal);
}

/** ¿La hora actual (HH:MM:SS) cae dentro del horario del turno? Maneja los turnos que cruzan la medianoche */
export function enHorarioDeTurno(horaInicio: string, horaFin: string, ahora: string): boolean {
  const ini = horaInicio.slice(0, 8);
  const fin = horaFin.slice(0, 8);
  const a = ahora.slice(0, 8);
  return ini <= fin ? a >= ini && a < fin : a >= ini || a < fin;
}

/** Valor del enum limpieza_registros.turno según la hora de inicio del turno */
export function turnoEnumPorHora(horaInicio: string): 'mañana' | 'tarde' | 'noche' {
  const h = Number(horaInicio.slice(0, 2));
  if (h < 12) return 'mañana';
  if (h < 19) return 'tarde';
  return 'noche';
}
