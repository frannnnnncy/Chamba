// ============================================================================
// ReservasCalendario.tsx — Calendario de reservas
//   · "Por mes": cuadrícula del mes; una estancia aparece en TODOS los días que dura
//     (desde que entra hasta que sale). Al tocar un día se listan todas sus reservas.
//   · "Por habitación": cada habitación en una fila y cada día en una columna, para ver
//     de un vistazo qué habitaciones están ocupadas o libres.
// Al tocar una reserva se abre su detalle (cliente, pago, check-out, etc.).
// UBICACIÓN: frontend/src/components/reservas/ReservasCalendario.tsx
// ============================================================================

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, Rows3, Info, LogIn, LogOut, BedDouble } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { ESTADO_RESERVA_LABEL, TIPO_HABITACION_LABEL } from '../../types';
import type { Reserva, EstadoReserva, Habitacion } from '../../types';
import { formatFechaLocal, hoyLocal } from '../../lib/fecha';
import { cn } from '../../lib/cn';
import { ESTADO_SOLIDO, ESTADO_ICONO } from './estadoReservaUi';

const DIA_LABEL = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function diaDe(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : formatFechaLocal(d);
}

/** Todos los días (YYYY-MM-DD) que ocupa una reserva, de la entrada a la salida */
function diasDeReserva(r: Reserva): string[] {
  const ini = diaDe(r.fecha_check_in);
  if (!ini) return [];
  const fin = diaDe(r.fecha_check_out) ?? ini;
  const dias: string[] = [];
  const cursor = new Date(`${ini}T00:00:00`);
  const tope = new Date(`${fin < ini ? ini : fin}T00:00:00`);
  for (let i = 0; i < 400 && cursor <= tope; i++) {
    dias.push(formatFechaLocal(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dias;
}

function inicioDeSemana(d: Date): Date {
  const dia = d.getDay();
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
  const [vista, setVista] = useState<'mes' | 'habitacion'>('mes');
  const [mesActual, setMesActual] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });
  const hoy = hoyLocal();
  const [diaElegido, setDiaElegido] = useState<string>(hoy);

  // Para cada día, las reservas que lo ocupan
  const porDia = useMemo(() => {
    const mapa = new Map<string, Reserva[]>();
    for (const r of reservas) {
      for (const d of diasDeReserva(r)) {
        const lista = mapa.get(d) ?? [];
        lista.push(r);
        mapa.set(d, lista);
      }
    }
    return mapa;
  }, [reservas]);

  function cambiarMes(delta: number) {
    setMesActual((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }

  return (
    <div className="space-y-3">
      {/* Cabecera: mes, navegación y tipo de vista */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-color bg-bg-surface p-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => cambiarMes(-1)} className="p-2 rounded-lg hover:bg-bg-elevated text-text-secondary" aria-label="Mes anterior">
            <ChevronLeft className="size-5" />
          </button>
          <h3 className="min-w-[10.5rem] text-center text-lg font-bold text-text-primary first-letter:uppercase">
            {mesActual.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}
          </h3>
          <button type="button" onClick={() => cambiarMes(1)} className="p-2 rounded-lg hover:bg-bg-elevated text-text-secondary" aria-label="Mes siguiente">
            <ChevronRight className="size-5" />
          </button>
          <button type="button" onClick={() => { const h = new Date(); setMesActual(new Date(h.getFullYear(), h.getMonth(), 1)); setDiaElegido(hoy); }}
            className="ml-1 px-3 py-1.5 rounded-lg text-sm font-semibold text-accent bg-accent/10 hover:bg-accent/20">Hoy</button>
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-bg-elevated border border-border-color" role="group" aria-label="Tipo de calendario">
          <button type="button" onClick={() => setVista('mes')} aria-pressed={vista === 'mes'}
            className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition', vista === 'mes' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}>
            <LayoutGrid className="size-4" />Por mes
          </button>
          <button type="button" onClick={() => setVista('habitacion')} aria-pressed={vista === 'habitacion'}
            className={cn('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition', vista === 'habitacion' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}>
            <Rows3 className="size-4" />Por habitación
          </button>
        </div>
      </div>

      {/* Leyenda: color + ícono + texto */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(Object.keys(ESTADO_SOLIDO) as EstadoReserva[]).map((e) => {
          const Icono = ESTADO_ICONO[e];
          return (
            <span key={e} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold', ESTADO_SOLIDO[e])}>
              <Icono className="size-3" aria-hidden />
              {ESTADO_RESERVA_LABEL[e]}
            </span>
          );
        })}
      </div>

      {vista === 'mes' ? (
        <VistaMes
          mesActual={mesActual}
          hoy={hoy}
          porDia={porDia}
          diaElegido={diaElegido}
          onDia={setDiaElegido}
          onSeleccionar={onSeleccionar}
        />
      ) : (
        <VistaHabitacion mesActual={mesActual} hoy={hoy} reservas={reservas} onSeleccionar={onSeleccionar} />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Vista por mes
// ----------------------------------------------------------------------------

function VistaMes({
  mesActual, hoy, porDia, diaElegido, onDia, onSeleccionar,
}: {
  mesActual: Date; hoy: string; porDia: Map<string, Reserva[]>; diaElegido: string; onDia: (d: string) => void; onSeleccionar: (r: Reserva) => void;
}) {
  const celdas = useMemo(() => {
    const inicio = inicioDeSemana(mesActual);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      return d;
    });
  }, [mesActual]);

  const delDia = porDia.get(diaElegido) ?? [];
  const fechaElegida = new Date(`${diaElegido}T00:00:00`);

  return (
    <>
      <div className="grid grid-cols-7 gap-px bg-border-color rounded-2xl overflow-hidden border border-border-color shadow-sm">
        {DIA_LABEL.map((d) => (
          <div key={d} className="bg-bg-surface-2 text-center text-xs font-semibold text-text-muted uppercase py-2">{d}</div>
        ))}

        {celdas.map((d) => {
          const clave = formatFechaLocal(d);
          const delMes = d.getMonth() === mesActual.getMonth();
          const lista = porDia.get(clave) ?? [];
          const esHoy = clave === hoy;
          const activa = clave === diaElegido;
          return (
            <div
              key={clave}
              onClick={() => onDia(clave)}
              className={cn(
                'bg-bg-surface min-h-[6.5rem] p-1.5 flex flex-col gap-1 cursor-pointer transition hover:bg-bg-elevated/60',
                !delMes && 'opacity-40',
                activa && 'ring-2 ring-inset ring-accent'
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cn('text-xs font-semibold px-1.5 py-0.5 rounded-full', esHoy ? 'bg-accent text-text-inverse font-bold' : 'text-text-secondary')}>
                  {d.getDate()}
                </span>
                {lista.length > 0 && <span className="text-[10px] font-bold text-text-muted">{lista.length}</span>}
              </div>
              {lista.slice(0, 3).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSeleccionar(r); }}
                  title={`${r.cliente_nombre} · Hab. ${r.habitacion_numero} · ${ESTADO_RESERVA_LABEL[r.estado]}`}
                  className={cn('w-full text-left truncate rounded-md px-1.5 py-0.5 text-[11px] font-semibold hover:brightness-110', ESTADO_SOLIDO[r.estado])}
                >
                  {r.habitacion_numero} · {r.cliente_nombre}
                </button>
              ))}
              {lista.length > 3 && <span className="text-[11px] font-medium text-accent px-1">+{lista.length - 3} más</span>}
            </div>
          );
        })}
      </div>

      {/* Todas las reservas del día elegido */}
      <div className="rounded-2xl border border-border-color bg-bg-surface p-4">
        <p className="text-sm font-bold text-text-primary mb-2 first-letter:uppercase">
          {fechaElegida.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
          <span className="font-normal text-text-secondary"> · {delDia.length} reserva{delDia.length !== 1 ? 's' : ''}</span>
        </p>
        {delDia.length === 0 ? (
          <p className="text-sm text-text-muted">No hay reservas este día. Toca otro día del calendario.</p>
        ) : (
          <div className="space-y-2">
            {delDia.map((r) => {
              const entra = diaDe(r.fecha_check_in) === diaElegido;
              const sale = diaDe(r.fecha_check_out) === diaElegido;
              return (
                <button key={r.id} type="button" onClick={() => onSeleccionar(r)}
                  className="w-full text-left flex flex-wrap items-center gap-3 rounded-xl border border-border-color px-3 py-2 hover:border-accent hover:shadow-sm transition">
                  <span className={cn('size-10 rounded-xl flex items-center justify-center text-sm font-extrabold shrink-0', ESTADO_SOLIDO[r.estado])}>{r.habitacion_numero}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary truncate">{r.cliente_nombre}</p>
                    <p className="text-xs text-text-muted">{TIPO_HABITACION_LABEL[r.habitacion_tipo]} · {ESTADO_RESERVA_LABEL[r.estado]}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold">
                    {entra && <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600 text-white"><LogIn className="size-3.5" />Llega</span>}
                    {sale && <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500 text-slate-900"><LogOut className="size-3.5" />Sale</span>}
                    {!entra && !sale && <span className="px-2 py-1 rounded-md bg-bg-elevated text-text-secondary">Se queda</span>}
                  </div>
                  <span className="text-sm font-semibold text-accent tabular-nums">S/ {Number(r.precio_total).toFixed(2)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

// ----------------------------------------------------------------------------
// Vista por habitación: filas = habitaciones, columnas = días del mes
// ----------------------------------------------------------------------------

function VistaHabitacion({
  mesActual, hoy, reservas, onSeleccionar,
}: {
  mesActual: Date; hoy: string; reservas: Reserva[]; onSeleccionar: (r: Reserva) => void;
}) {
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'));
  const ultimo = new Date(mesActual.getFullYear(), mesActual.getMonth() + 1, 0).getDate();
  const dias = Array.from({ length: ultimo }, (_, i) => formatFechaLocal(new Date(mesActual.getFullYear(), mesActual.getMonth(), i + 1)));

  const habitaciones = useMemo(
    () => (habs.data ?? []).slice().sort((a, b) => a.numero.localeCompare(b.numero)),
    [habs.data]
  );

  // habitacion_id → día → reserva (si hay dos el mismo día, se muestra la primera)
  const ocupacion = useMemo(() => {
    const m = new Map<number, Map<string, Reserva>>();
    for (const r of reservas) {
      for (const d of diasDeReserva(r)) {
        const porDia = m.get(r.habitacion_id) ?? new Map<string, Reserva>();
        if (!porDia.has(d)) porDia.set(d, r);
        m.set(r.habitacion_id, porDia);
      }
    }
    return m;
  }, [reservas]);

  return (
    <>
      <p className="flex items-start gap-2 text-sm text-text-secondary">
        <Info className="size-4 mt-0.5 shrink-0 text-accent" />
        Cada fila es una habitación y cada columna un día. Un cuadro de color es una reserva (toca para ver el detalle); un cuadro vacío es una habitación libre ese día.
      </p>
      <div className="overflow-auto max-h-[70vh] rounded-2xl border border-border-color bg-bg-surface shadow-sm">
        <table className="border-separate border-spacing-0 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 top-0 z-30 bg-bg-surface-2 px-3 py-2 text-left font-semibold text-text-secondary border-b border-r border-border-color min-w-[6.5rem]">
                <BedDouble className="size-4 inline mr-1" />Habitación
              </th>
              {dias.map((d) => {
                const dia = new Date(`${d}T00:00:00`);
                return (
                  <th key={d} className={cn('sticky top-0 z-20 px-1 py-1 text-center font-semibold border-b border-border-color min-w-[2.1rem]', d === hoy ? 'bg-accent text-text-inverse' : 'bg-bg-surface-2 text-text-secondary')}>
                    <span className="block text-[9px] uppercase opacity-80">{DIA_LABEL[(dia.getDay() + 6) % 7]}</span>
                    {dia.getDate()}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {habitaciones.map((h) => (
              <tr key={h.id}>
                <th className="sticky left-0 z-10 bg-bg-surface px-3 py-1 text-left font-bold text-text-primary border-b border-r border-border-color whitespace-nowrap">
                  {h.numero}
                  <span className="block text-[10px] font-normal text-text-muted">{TIPO_HABITACION_LABEL[h.tipo]}</span>
                </th>
                {dias.map((d) => {
                  const r = ocupacion.get(h.id)?.get(d);
                  return (
                    <td key={d} className={cn('p-0.5 border-b border-border-color/60', d === hoy && 'bg-accent/10')}>
                      {r ? (
                        <button
                          type="button"
                          onClick={() => onSeleccionar(r)}
                          title={`${r.cliente_nombre} · ${ESTADO_RESERVA_LABEL[r.estado]}`}
                          className={cn('block w-full h-7 rounded hover:brightness-125', ESTADO_SOLIDO[r.estado])}
                        />
                      ) : (
                        <div className="h-7" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {habs.loading && (
              <tr><td colSpan={dias.length + 1} className="py-8 text-center text-text-muted">Cargando habitaciones…</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
