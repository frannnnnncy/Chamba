import { User } from 'lucide-react';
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

// Colores SÓLIDOS (también en modo oscuro): el personal debe reconocer el estado de un vistazo.
// fg = color del texto sobre el fondo; chip = fondo de la etiqueta de estado.
const estadoStyles: Record<
  EstadoVisual,
  { solid: string; fg: string; chip: string; swatch: string; label: string }
> = {
  disponible: { solid: 'bg-emerald-600 border-emerald-400', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-emerald-600', label: 'Disponible' },
  ocupada: { solid: 'bg-red-600 border-red-400', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-red-600', label: 'Ocupada' },
  reservada: { solid: 'bg-yellow-400 border-yellow-200', fg: 'text-slate-900', chip: 'bg-black/15', swatch: 'bg-yellow-400', label: 'Reservada' },
  sucia: { solid: 'bg-fuchsia-600 border-fuchsia-400', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-fuchsia-600', label: 'Por limpiar' },
  en_limpieza: { solid: 'bg-cyan-600 border-cyan-400', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-cyan-600', label: 'En limpieza' },
  pendiente_validacion: { solid: 'bg-blue-600 border-blue-400', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-blue-600', label: 'Validar' },
  vencida: { solid: 'bg-orange-500 border-white ring-4 ring-orange-400/60', fg: 'text-white', chip: 'bg-black/30 animate-pulse', swatch: 'bg-orange-500', label: 'Pasada de hora' },
  fuera: { solid: 'bg-slate-500 border-slate-300', fg: 'text-white', chip: 'bg-black/25', swatch: 'bg-slate-500', label: 'Fuera de servicio' },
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
  const isClickable = !!onClick;
  const tieneHuesped = !!habitacion.huesped_nombre;
  const entrada = formatFecha(habitacion.fecha_check_in);
  const salida = formatFecha(habitacion.fecha_check_out);

  return (
    <button
      type="button"
      onClick={() => onClick?.(habitacion)}
      disabled={!isClickable}
      title={`Hab. ${habitacion.numero} · ${TIPO_HABITACION_LABEL[habitacion.tipo]} · ${styles.label}${tieneHuesped ? ` · ${habitacion.huesped_nombre}` : ''}`}
      className={cn(
        'relative rounded-xl border-2 p-2.5 text-left flex flex-col gap-1.5 transition-all shadow-sm',
        styles.solid,
        styles.fg,
        size === 'md' ? 'min-h-[6.5rem]' : 'min-h-[5rem]',
        isClickable && 'hover:shadow-lg hover:-translate-y-0.5 cursor-pointer',
        !isClickable && 'cursor-default'
      )}
    >
      {/* Número grande + estado */}
      <div className="flex items-start justify-between gap-1.5">
        <p className="font-extrabold text-2xl leading-none tabular-nums">{habitacion.numero}</p>
        <span className={cn('text-[10px] leading-tight font-bold px-1.5 py-1 rounded-md uppercase tracking-wide text-right', styles.chip)}>
          {styles.label}
        </span>
      </div>

      {/* Tipo de habitación completo, sin recortar */}
      <p className="text-[11px] leading-tight font-medium opacity-90">{TIPO_HABITACION_LABEL[habitacion.tipo]}</p>

      {tieneHuesped && (
        <div className="mt-auto space-y-1">
          <p className="text-xs font-semibold flex items-center gap-1 min-w-0">
            <User className="size-3.5 shrink-0" />
            <span className="truncate">{habitacion.huesped_nombre}</span>
          </p>

          {visual === 'vencida' && (
            <p className="text-[11px] font-extrabold tabular-nums bg-black/30 rounded px-1.5 py-0.5 inline-block">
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
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
      {items.map(({ visual }) => {
        const s = estadoStyles[visual];
        return (
          <div key={visual} className="flex items-center gap-1.5">
            <span className={cn('size-4 rounded', s.swatch)} aria-hidden />
            <span className="text-text-primary font-medium">{s.label}</span>
          </div>
        );
      })}
    </div>
  );
}
