// ============================================================================
// PasadasDeHoraAlert.tsx — aviso de huéspedes que ya pasaron su hora de salida.
// Compartido por el dashboard de admin y el de recepción.
// ============================================================================

import { useState } from 'react';
import { Clock, ChevronDown, ChevronUp, Coins } from 'lucide-react';
import { formatTiempoPasado } from '../../lib/tiempoExtra';

export interface PasadaDeHora {
  id: number;
  habitacion_id: number;
  habitacion_numero: string;
  habitacion_piso: number;
  cliente_nombre: string;
  minutos_pasados: number;
  horas?: number | null;
}

interface Props<T extends PasadaDeHora> {
  items: T[];
  /** Abre el cobro de tiempo extra de esa reserva */
  onCobrar: (item: T) => void;
  /** Al tocar la tarjeta (ej. llevar al mapa de habitaciones) */
  onSeleccionar?: (item: T) => void;
}

const VISIBLES_AL_INICIO = 6;

export function PasadasDeHoraAlert<T extends PasadaDeHora>({ items, onCobrar, onSeleccionar }: Props<T>) {
  const [verTodas, setVerTodas] = useState(false);
  if (items.length === 0) return null;

  const visibles = verTodas ? items : items.slice(0, VISIBLES_AL_INICIO);
  const ocultas = items.length - visibles.length;

  return (
    <section className="rounded-xl border-2 border-orange-500/40 bg-orange-500/5 p-4 sm:p-5 space-y-4">
      <header className="flex items-start gap-3">
        <div className="size-10 shrink-0 rounded-full bg-orange-500/20 flex items-center justify-center">
          <Clock className="size-5 text-orange-500" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-text-primary">
            {items.length} {items.length !== 1 ? 'habitaciones' : 'habitación'} pasada{items.length !== 1 ? 's' : ''} de hora
          </h2>
          <p className="text-sm text-text-secondary">
            Cobra el tiempo extra (horas, día entero o monto manual) o haz el check-out.
          </p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visibles.map((r) => (
          <div
            key={r.id}
            onClick={onSeleccionar ? () => onSeleccionar(r) : undefined}
            className={
              'rounded-lg border border-orange-500/30 bg-bg-elevated p-3 flex flex-col gap-3 ' +
              (onSeleccionar ? 'cursor-pointer hover:border-orange-500/70 transition-colors' : '')
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="size-12 shrink-0 rounded-lg bg-orange-500/15 flex items-center justify-center">
                <span className="text-lg font-bold text-orange-500">{r.habitacion_numero}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-text-primary leading-snug break-words">{r.cliente_nombre}</p>
                <p className="text-xs text-text-secondary">
                  Piso {r.habitacion_piso}
                  {r.horas ? ` · ${r.horas}h contratada${r.horas !== 1 ? 's' : ''}` : ''}
                </p>
              </div>
            </div>
            <p className="rounded-md bg-orange-500/10 px-3 py-1.5 text-center text-base font-bold text-orange-500 tabular-nums">
              ⏱ +{formatTiempoPasado(Number(r.minutos_pasados))} pasado
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCobrar(r);
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold py-2 transition-colors"
            >
              <Coins className="size-4" />
              Cobrar tiempo extra
            </button>
          </div>
        ))}
      </div>

      {items.length > VISIBLES_AL_INICIO && (
        <button
          type="button"
          onClick={() => setVerTodas((v) => !v)}
          className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium text-orange-500 hover:text-orange-400 py-1"
        >
          {verTodas ? (
            <>
              <ChevronUp className="size-4" /> Mostrar menos
            </>
          ) : (
            <>
              <ChevronDown className="size-4" /> Ver {ocultas} más
            </>
          )}
        </button>
      )}
    </section>
  );
}
