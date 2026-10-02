// ============================================================================
// ReservasCalendario.tsx — vista de calendario mensual de reservas, agrupadas
// por fecha de check-in. Pensado para ver de un vistazo qué días hay
// llegadas programadas (incluyendo reservas "a futuro"/programables).
// UBICACIÓN: frontend/src/components/reservas/ReservasCalendario.tsx
// ============================================================================

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ESTADO_RESERVA_LABEL } from '../../types';
import type { Reserva, EstadoReserva } from '../../types';
import { formatFechaLocal, hoyLocal } from '../../lib/fecha';
import { cn } from '../../lib/cn';

const DIA_LABEL = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const ESTADO_DOT: Record<EstadoReserva, string> = {
  activa: 'bg-info',
  check_out: 'bg-success',
  cancelada: 'bg-danger',
  fecha_abierta: 'bg-purple-500',
  no_show: 'bg-text-muted',
};

function fechaKey(d: Date): string {
  return formatFechaLocal(d);
}

function inicioDeSemana(d: Date): Date {
  // Lunes como primer día
  const dia = d.getDay(); // 0=domingo
  const diff = dia === 0 ? -6 : 1 - dia;
  const r = new Date(d);
  r.setDate(d.getDate() + diff);
  r.setHours(0, 0, 0, 0);
  return r;
}

interface Props {
  reservas: Reserva[];
  onSeleccionar: (r: Reserva) => void;
}

export function ReservasCalendario({ reservas, onSeleccionar }: Props) {
  const [mesActual, setMesActual] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });

  const hoy = hoyLocal();

  const porDia = useMemo(() => {
    const map = new Map<string, Reserva[]>();
    for (const r of reservas) {
      const key = fechaKey(new Date(r.fecha_check_in));
      const arr = map.get(key) ?? [];
      arr.push(r);
      map.set(key, arr);
    }
    return map;
  }, [reservas]);

  const celdas = useMemo(() => {
    const primerDiaMes = mesActual;
    const inicio = inicioDeSemana(primerDiaMes);
    const dias: Date[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      dias.push(d);
    }
    return dias;
  }, [mesActual]);

  function cambiarMes(delta: number) {
    setMesActual((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-text-primary">
          {mesActual.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex items-center gap-1">
          <button onClick={() => cambiarMes(-1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
            <ChevronLeft className="size-5" />
          </button>
          <button
            onClick={() => setMesActual(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1); })}
            className="px-2.5 py-1 rounded-md text-xs font-medium text-accent hover:bg-accent/10"
          >
            Hoy
          </button>
          <button onClick={() => cambiarMes(1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-text-secondary">
        {(Object.keys(ESTADO_DOT) as EstadoReserva[]).map((e) => (
          <div key={e} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', ESTADO_DOT[e])} />
            {ESTADO_RESERVA_LABEL[e]}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px bg-border-color rounded-lg overflow-hidden border border-border-color">
        {DIA_LABEL.map((d) => (
          <div key={d} className="bg-bg-surface-2 text-center text-xs font-medium text-text-muted uppercase py-2">
            {d}
          </div>
        ))}

        {celdas.map((d) => {
          const key = fechaKey(d);
          const esMesActual = d.getMonth() === mesActual.getMonth();
          const esHoy = key === hoy;
          const reservasDelDia = porDia.get(key) ?? [];

          return (
            <div
              key={key}
              className={cn(
                'bg-bg-surface min-h-[6rem] p-1.5 flex flex-col gap-1',
                !esMesActual && 'opacity-40'
              )}
            >
              <span className={cn(
                'text-xs font-medium self-start px-1.5 py-0.5 rounded-full',
                esHoy ? 'bg-accent text-text-inverse font-bold' : 'text-text-secondary'
              )}>
                {d.getDate()}
              </span>
              <div className="flex-1 space-y-1 overflow-y-auto max-h-24">
                {reservasDelDia.slice(0, 4).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onSeleccionar(r)}
                    title={`${r.cliente_nombre} · Hab. ${r.habitacion_numero} · ${ESTADO_RESERVA_LABEL[r.estado]}`}
                    className="w-full text-left flex items-center gap-1 px-1 py-0.5 rounded text-[10px] bg-bg-elevated hover:bg-bg-elevated/70 transition-colors truncate"
                  >
                    <span className={cn('size-1.5 rounded-full shrink-0', ESTADO_DOT[r.estado])} />
                    <span className="truncate text-text-primary">Hab.{r.habitacion_numero} {r.cliente_nombre}</span>
                  </button>
                ))}
                {reservasDelDia.length > 4 && (
                  <p className="text-[10px] text-text-muted px-1">+{reservasDelDia.length - 4} más</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
