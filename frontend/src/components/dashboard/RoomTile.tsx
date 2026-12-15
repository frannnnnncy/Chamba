import {
  User,
  BedDouble,
  CalendarCheck,
  Sparkles,
  ClipboardCheck,
  AlarmClock,
  Ban,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../lib/cn';
import { minutosPasados, formatTiempoPasado } from '../../lib/tiempoExtra';
import type {
  Habitacion,
  EstadoOcupacion,
  EstadoLimpieza,
} from '../../types';
import { TIPO_HABITACION_LABEL } from '../../types';

interface HabitacionConHuesped extends Habitacion {
  huesped_nombre?: string | null;
  fecha_check_in?: string | null;
  fecha_check_out?: string | null;
  monto_pendiente?: number | string | null;
}

interface RoomTileProps {
  habitacion: HabitacionConHuesped;
  onClick?: ((habitacion: Habitacion) => void) | undefined;
  size?: 'sm' | 'md';
  /** Hora actual (ms) para marcar las habitaciones pasadas de hora; por defecto, ahora mismo */
  ahora?: number;
}

type EstadoVisual =
  | 'disponible'
  | 'ocupada'
  | 'reservada'
  | 'sucia'
  | 'en_limpieza'
  | 'pendiente_validacion'
  | 'vencida'
  | 'fuera';

function getEstadoVisual(
  ocupacion: EstadoOcupacion,
  limpieza: EstadoLimpieza,
  vencida = false
): EstadoVisual {
  if (ocupacion === 'fuera_de_servicio') return 'fuera';
  if (ocupacion === 'ocupada') return vencida ? 'vencida' : 'ocupada';
  if (ocupacion === 'reservada') return 'reservada';
  if (limpieza === 'limpieza_pendiente_validacion') return 'pendiente_validacion';
  if (limpieza === 'en_limpieza') return 'en_limpieza';
  if (limpieza === 'sucia') return 'sucia';
  return 'disponible';
}

// PALETA SEMÁNTICA — un color = un significado, igual en todo el sistema:
//   • Rojo     = crítico / requiere acción inmediata (ISO 3864 y ANSI Z535: peligro, alarma) → "Pasada de hora"
//   • Amarillo = precaución / pendiente                                                       → "Reservada"
//   • Verde    = normal / seguro / disponible                                                 → "Disponible"
//   • Azul     = información neutra (en uso, sin problema)                                    → "Ocupada"
//   • Fucsia, cian y violeta = etapas del ciclo de limpieza (por limpiar → en limpieza → validar)
//   • Gris     = inactiva                                                                     → "Fuera de servicio"
// Accesibilidad: texto blanco con contraste >= 4.5:1 (WCAG 2.1 AA) y el estado NUNCA depende solo del color:
// cada casilla lleva además un ícono y el nombre del estado escrito (ayuda con daltonismo rojo/verde).
// fg = color del texto sobre el fondo; foot = franja inferior con el estado; icon = ícono del estado.
const estadoStyles: Record<
  EstadoVisual,
  { solid: string; fg: string; foot: string; swatch: string; label: string; icon: LucideIcon }
> = {
  disponible: { solid: 'bg-emerald-700', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-emerald-700', label: 'Disponible', icon: BedDouble },
  ocupada: { solid: 'bg-blue-600', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-blue-600', label: 'Ocupada', icon: User },
  reservada: { solid: 'bg-yellow-400', fg: 'text-slate-900', foot: 'bg-black/15', swatch: 'bg-yellow-400', label: 'Reservada', icon: CalendarCheck },
  sucia: { solid: 'bg-fuchsia-700', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-fuchsia-700', label: 'Por limpiar', icon: Sparkles },
  en_limpieza: { solid: 'bg-cyan-700', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-cyan-700', label: 'En limpieza', icon: Sparkles },
  pendiente_validacion: { solid: 'bg-violet-600', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-violet-600', label: 'Validar', icon: ClipboardCheck },
  vencida: { solid: 'bg-red-600 ring-4 ring-red-300', fg: 'text-white', foot: 'bg-black/30 animate-pulse', swatch: 'bg-red-600', label: 'Pasada de hora', icon: AlarmClock },
  fuera: { solid: 'bg-slate-500', fg: 'text-white', foot: 'bg-black/20', swatch: 'bg-slate-500', label: 'Fuera de servicio', icon: Ban },
};

function formatFecha(fecha: string | null | undefined): { dia: string; hora: string } | null {
  if (!fecha) return null;
  const d = new Date(fecha);
  return {
    dia: d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' }),
    hora: d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function RoomTile({ habitacion, onClick, size = 'md', ahora }: RoomTileProps) {
  const minutosVencida =
    habitacion.estado_ocupacion === 'ocupada'
      ? minutosPasados(habitacion.fecha_check_out, ahora ?? Date.now())
      : 0;
  const visual = getEstadoVisual(
    habitacion.estado_ocupacion,
    habitacion.estado_limpieza,
    minutosVencida > 0
  );
  const styles = estadoStyles[visual];
  const Icono = styles.icon;
  const isClickable = !!onClick;
  const tieneHuesped = !!habitacion.huesped_nombre;
  const entrada = formatFecha(habitacion.fecha_check_in);
  const salida = formatFecha(habitacion.fecha_check_out);
  const compacto = size === 'sm';

  return (
    <button
      type="button"
      onClick={() => onClick?.(habitacion)}
      disabled={!isClickable}
      title={`Hab. ${habitacion.numero} · ${TIPO_HABITACION_LABEL[habitacion.tipo]} · ${styles.label}${tieneHuesped ? ` · ${habitacion.huesped_nombre}` : ''}`}
      className={cn(
        // Tarjeta pareja: cuerpo con el número y el tipo + franja inferior con el estado completo
        'group relative rounded-2xl overflow-hidden text-left flex flex-col shadow-sm transition-shadow',
        styles.solid,
        styles.fg,
        compacto ? 'min-h-[5.5rem]' : 'min-h-[8.25rem]',
        isClickable && 'hover:shadow-lg cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        !isClickable && 'cursor-default'
      )}
    >
      <div className={cn('flex-1 flex flex-col', compacto ? 'p-2.5 gap-1' : 'p-3 gap-1.5')}>
        {/* Número grande + ícono del estado */}
        <div className="flex items-start justify-between gap-2">
          <p className={cn('font-extrabold leading-none tabular-nums tracking-tight', compacto ? 'text-xl' : 'text-[1.7rem]')}>
            {habitacion.numero}
          </p>
          <span className={cn('shrink-0 rounded-full bg-white/20 flex items-center justify-center', compacto ? 'size-6' : 'size-8')}>
            <Icono className={compacto ? 'size-3.5' : 'size-4'} aria-hidden />
          </span>
        </div>

        {/* Tipo de habitación completo, sin recortar */}
        <p className="text-xs leading-snug font-medium opacity-90">{TIPO_HABITACION_LABEL[habitacion.tipo]}</p>

        {tieneHuesped && (
          <div className="mt-auto pt-1 space-y-1">
            <p className="text-xs font-semibold flex items-center gap-1 min-w-0">
              <User className="size-3.5 shrink-0" />
              <span className="truncate">{habitacion.huesped_nombre}</span>
            </p>

            {visual === 'vencida' && (
              <p className="text-[11px] font-extrabold tabular-nums bg-black/25 rounded px-1.5 py-0.5 inline-block">
                +{formatTiempoPasado(minutosVencida)} pasado
              </p>
            )}

            {(entrada || salida) && (
              <p className="text-[11px] leading-snug tabular-nums opacity-95">
                {entrada && <span className="block truncate">Entrada {entrada.dia} {entrada.hora}</span>}
                {salida && <span className="block truncate">Salida {salida.dia} {salida.hora}</span>}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Franja de estado: el texto siempre se lee completo */}
      <div className={cn('px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-center', styles.foot)}>
        {styles.label}
      </div>
    </button>
  );
}

/** Leyenda de colores para mostrar al lado de los mapas de habitaciones */
export function RoomLegend() {
  const items: Array<{ visual: EstadoVisual }> = [
    { visual: 'disponible' },
    { visual: 'ocupada' },
    { visual: 'vencida' },
    { visual: 'reservada' },
    { visual: 'sucia' },
    { visual: 'en_limpieza' },
    { visual: 'pendiente_validacion' },
    { visual: 'fuera' },
  ];

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs">
      {items.map(({ visual }) => {
        const s = estadoStyles[visual];
        return (
          <div key={visual} className="flex items-center gap-1.5 rounded-full bg-bg-elevated border border-border-color px-2.5 py-1">
            <span className={cn('size-2.5 rounded-full', s.swatch)} aria-hidden />
            <span className="text-text-primary font-medium">{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}
