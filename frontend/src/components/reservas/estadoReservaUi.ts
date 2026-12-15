// Estilos compartidos de los estados de una reserva (lista, contadores y calendario).
// Misma lógica de color que el mapa de habitaciones: azul = alojado, verde = terminó bien,
// rojo = cancelada, violeta = fecha por definir, gris = no se presentó.
// El estado nunca depende solo del color: siempre lleva ícono y texto.

import { BedDouble, LogOut, XCircle, CalendarClock, UserX, type LucideIcon } from 'lucide-react';
import type { EstadoReserva } from '../../types';

/** Color sólido (calendario): se lee igual de claro en modo oscuro */
export const ESTADO_SOLIDO: Record<EstadoReserva, string> = {
  activa: 'bg-blue-600 text-white',
  check_out: 'bg-emerald-600 text-white',
  cancelada: 'bg-red-600 text-white',
  fecha_abierta: 'bg-violet-600 text-white',
  no_show: 'bg-slate-500 text-white',
};

/** Color suave (etiquetas y contadores) */
export const ESTADO_PASTEL: Record<EstadoReserva, { caja: string; etiqueta: string; icono: string }> = {
  activa: { caja: 'bg-blue-500/10 border-blue-500/25', etiqueta: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', icono: 'bg-blue-500/15 text-blue-700 dark:text-blue-300' },
  check_out: { caja: 'bg-emerald-500/10 border-emerald-500/25', etiqueta: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', icono: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  cancelada: { caja: 'bg-red-500/10 border-red-500/25', etiqueta: 'bg-red-500/15 text-red-700 dark:text-red-300', icono: 'bg-red-500/15 text-red-700 dark:text-red-300' },
  fecha_abierta: { caja: 'bg-violet-500/10 border-violet-500/25', etiqueta: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', icono: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  no_show: { caja: 'bg-slate-500/10 border-slate-500/25', etiqueta: 'bg-slate-500/15 text-slate-700 dark:text-slate-300', icono: 'bg-slate-500/15 text-slate-700 dark:text-slate-300' },
};

export const ESTADO_ICONO: Record<EstadoReserva, LucideIcon> = {
  activa: BedDouble,
  check_out: LogOut,
  cancelada: XCircle,
  fecha_abierta: CalendarClock,
  no_show: UserX,
};
