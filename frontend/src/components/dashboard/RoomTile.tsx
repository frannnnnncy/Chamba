import { BedDouble, User, Check } from 'lucide-react';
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

const estadoStyles: Record<
  EstadoVisual,
  { bg: string; border: string; text: string; badgeBg: string; iconBg: string; swatch: string; label: string }
> = {
  disponible: {
    bg: 'bg-success/10',
    border: 'border-success/50',
    text: 'text-success',
    badgeBg: 'bg-success/15',
    iconBg: 'bg-success/20',
    swatch: 'bg-success',
    label: 'Disponible',
  },
  ocupada: {
    bg: 'bg-danger/10',
    border: 'border-danger/50',
    text: 'text-danger',
    badgeBg: 'bg-danger',
    iconBg: 'bg-danger/20',
    swatch: 'bg-danger',
    label: 'Ocupada',
  },
  reservada: {
    bg: 'bg-warning/10',
    border: 'border-warning/50',
    text: 'text-warning',
    badgeBg: 'bg-warning',
    iconBg: 'bg-warning/20',
    swatch: 'bg-warning',
    label: 'Reservada',
  },
  sucia: {
    bg: 'bg-fuchsia-500/10',
    border: 'border-fuchsia-500/50',
    text: 'text-fuchsia-500',
    badgeBg: 'bg-fuchsia-500',
    iconBg: 'bg-fuchsia-500/20',
    swatch: 'bg-fuchsia-500',
    label: 'Por limpiar',
  },
  en_limpieza: {
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/50',
    text: 'text-cyan-500',
    badgeBg: 'bg-cyan-500',
    iconBg: 'bg-cyan-500/20',
    swatch: 'bg-cyan-500',
    label: 'En limpieza',
  },
  pendiente_validacion: {
    bg: 'bg-info/10',
    border: 'border-info/50',
    text: 'text-info',
    badgeBg: 'bg-info',
    iconBg: 'bg-info/20',
    swatch: 'bg-info',
    label: 'Validar',
  },
  vencida: {
    bg: 'bg-orange-500/15',
    border: 'border-orange-500 ring-2 ring-orange-500/40',
    text: 'text-orange-500',
    badgeBg: 'bg-orange-500 animate-pulse',
    iconBg: 'bg-orange-500/25',
    swatch: 'bg-orange-500',
    label: 'Pasada de hora',
  },
  fuera: {
    bg: 'bg-bg-elevated',
    border: 'border-border-color',
    text: 'text-text-muted',
    badgeBg: 'bg-text-muted',
    iconBg: 'bg-bg-elevated',
    swatch: 'bg-text-muted',
    label: 'Fuera',
  },
};

function formatFecha(fecha: string | null | undefined): { dia: string; hora: string } | null {
  if (!fecha) return null;
  const d = new Date(fecha);
  return {
    dia: d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' }),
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
      className={cn(
        'relative rounded-xl border-2 p-3 text-left flex flex-col transition-all',
        styles.bg,
        styles.border,
        size === 'md' ? 'min-h-[9rem]' : 'min-h-[7rem]',
        isClickable && 'hover:shadow-md hover:-translate-y-0.5 cursor-pointer',
        !isClickable && 'cursor-default'
      )}
    >
      <div className="mb-2.5 space-y-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn('size-8 rounded-lg flex items-center justify-center shrink-0', styles.iconBg)}>
            <BedDouble className={cn('size-4', styles.text)} />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-text-primary text-lg leading-tight">{habitacion.numero}</p>
            {!tieneHuesped && (
              <p className="text-[11px] text-text-muted uppercase tracking-wide truncate">
                {TIPO_HABITACION_LABEL[habitacion.tipo]}
              </p>
            )}
          </div>
        </div>
        <span className={cn('inline-block max-w-full text-[11px] leading-tight font-bold px-2 py-1 rounded-md uppercase tracking-wide text-white break-words', styles.badgeBg)}>
          {styles.label}
        </span>
      </div>

      {!tieneHuesped ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-1.5 py-1">
          <div className={cn('size-9 rounded-full flex items-center justify-center', styles.iconBg)}>
            <Check className={cn('size-4', styles.text)} />
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-2">
          <p className="text-xs font-medium text-text-primary flex items-start gap-1.5 leading-snug break-words">
            <User className="size-3.5 shrink-0 text-text-muted mt-0.5" />
            {habitacion.huesped_nombre}
          </p>

          {visual === 'vencida' && (
            <p className="text-xs font-bold text-orange-500 tabular-nums">
              ⏱ +{formatTiempoPasado(minutosVencida)} pasado
            </p>
          )}

          {(entrada || salida) && (
            <div className="grid grid-cols-1 gap-1.5">
              {entrada && (
                <div className="bg-info/10 rounded-md px-2 py-1">
                  <p className="text-[11px] font-semibold text-info uppercase tracking-wide">Entrada</p>
                  <p className="text-xs font-medium text-text-primary leading-tight">
                    <span className="block sm:inline">{entrada.dia}</span>
                    <span className="hidden sm:inline"> · </span>
                    <span className="block sm:inline">{entrada.hora}</span>
                  </p>
                </div>
              )}
              {salida && (
                <div className="bg-warning/10 rounded-md px-2 py-1">
                  <p className="text-[11px] font-semibold text-warning uppercase tracking-wide">Salida</p>
                  <p className="text-xs font-medium text-text-primary leading-tight">
                    <span className="block sm:inline">{salida.dia}</span>
                    <span className="hidden sm:inline"> · </span>
                    <span className="block sm:inline">{salida.hora}</span>
                  </p>
                </div>
              )}
            </div>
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
