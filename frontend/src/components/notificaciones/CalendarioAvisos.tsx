// Calendario chico para la pantalla de Notificaciones.
// Marca de un vistazo: vencimientos de pagos (rojo = vence hoy o atrasado, ámbar = en los próximos 3 días,
// verde = ya pagado) y los días en que llegaron avisos (punto azul). Al tocar un día se ve su detalle, y
// debajo siempre queda la lista de lo que vence en los próximos 7 días.
import { useMemo, useState } from 'react';
import { CalendarDays, CalendarClock, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatFechaLocal } from '../../lib/fecha';

export interface PagoCalendario {
  id: number;
  nombre: string;
  dia_del_mes: number;
  monto_estimado: number | null;
  pagado_este_mes: 0 | 1;
}

export interface AvisoCalendario {
  id: number;
  titulo: string;
  prioridad: 'info' | 'advertencia' | 'critica';
  creado_en: string;
}

type EstadoPago = 'pagado' | 'vencido' | 'proximo' | 'programado';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const inicioDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const diasEntre = (a: Date, b: Date) => Math.round((inicioDia(a).getTime() - inicioDia(b).getTime()) / 86400000);

/** Fecha del pago en un mes dado (los meses cortos usan su último día: el 31 cae el 30 o el 28) */
function fechaPago(dia: number, anio: number, mes: number): Date {
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return new Date(anio, mes, Math.min(dia, ultimo));
}

function estadoPago(p: PagoCalendario, fecha: Date, hoy: Date): EstadoPago {
  const mesActual = fecha.getFullYear() === hoy.getFullYear() && fecha.getMonth() === hoy.getMonth();
  if (!mesActual) return 'programado'; // de otros meses solo se sabe que está programado
  if (p.pagado_este_mes) return 'pagado';
  const d = diasEntre(fecha, hoy);
  return d <= 0 ? 'vencido' : d <= 3 ? 'proximo' : 'programado';
}

const TEXTO_ESTADO: Record<EstadoPago, string> = {
  pagado: 'Pagado',
  vencido: 'Vence hoy o atrasado',
  proximo: 'Por vencer',
  programado: 'Programado',
};

const PUNTO: Record<EstadoPago, string> = {
  pagado: 'bg-emerald-600',
  vencido: 'bg-red-600',
  proximo: 'bg-amber-500',
  programado: 'bg-slate-400',
};

function etiquetaDias(d: number): string {
  if (d === 0) return 'hoy';
  if (d === 1) return 'mañana';
  if (d < 0) return `hace ${-d} día${d === -1 ? '' : 's'}`;
  return `en ${d} días`;
}

interface Props {
  pagos: PagoCalendario[];
  avisos: AvisoCalendario[];
}

export function CalendarioAvisos({ pagos, avisos }: Props) {
  const hoy = useMemo(() => new Date(), []);
  const [vista, setVista] = useState(() => new Date(hoy.getFullYear(), hoy.getMonth(), 1));
  const [elegido, setElegido] = useState<string | null>(formatFechaLocal(hoy));

  const anio = vista.getFullYear();
  const mes = vista.getMonth();

  // Qué pasa cada día del mes que se está viendo
  const porDia = useMemo(() => {
    const mapa = new Map<string, { pagos: Array<{ p: PagoCalendario; estado: EstadoPago }>; avisos: AvisoCalendario[] }>();
    const dia = (k: string) => {
      let v = mapa.get(k);
      if (!v) { v = { pagos: [], avisos: [] }; mapa.set(k, v); }
      return v;
    };
    for (const p of pagos) {
      const f = fechaPago(p.dia_del_mes, anio, mes);
      dia(formatFechaLocal(f)).pagos.push({ p, estado: estadoPago(p, f, hoy) });
    }
    for (const a of avisos) {
      const t = new Date(a.creado_en.replace(' ', 'T'));
      if (isNaN(t.getTime()) || t.getFullYear() !== anio || t.getMonth() !== mes) continue;
      dia(formatFechaLocal(t)).avisos.push(a);
    }
    return mapa;
  }, [pagos, avisos, anio, mes, hoy]);

  // Casillas: huecos hasta el lunes + días del mes
  const primerDiaSemana = (new Date(anio, mes, 1).getDay() + 6) % 7; // lunes = 0
  const diasDelMes = new Date(anio, mes + 1, 0).getDate();
  const casillas: Array<number | null> = [
    ...Array.from({ length: primerDiaSemana }, () => null),
    ...Array.from({ length: diasDelMes }, (_, i) => i + 1),
  ];

  // Lo que vence en los próximos 7 días (o ya está atrasado) este mes
  const proximos = useMemo(() => {
    return pagos
      .filter((p) => !p.pagado_este_mes)
      .map((p) => {
        const f = fechaPago(p.dia_del_mes, hoy.getFullYear(), hoy.getMonth());
        return { p, dias: diasEntre(f, hoy) };
      })
      .filter((x) => x.dias <= 7)
      .sort((a, b) => a.dias - b.dias);
  }, [pagos, hoy]);

  const detalle = elegido ? porDia.get(elegido) : undefined;
  const esMesActual = anio === hoy.getFullYear() && mes === hoy.getMonth();

  const mover = (delta: number) => setVista(new Date(anio, mes + delta, 1));
  const irAHoy = () => { setVista(new Date(hoy.getFullYear(), hoy.getMonth(), 1)); setElegido(formatFechaLocal(hoy)); };

  return (
    <aside className="rounded-xl border border-border-color bg-bg-surface p-4 space-y-4" aria-label="Calendario de avisos">
      {/* Encabezado con el mes */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="size-4 text-accent shrink-0" aria-hidden />
          <p className="text-sm font-bold text-text-primary truncate">{MESES[mes]} {anio}</p>
        </div>
        <div className="flex items-center gap-1">
          {!esMesActual && (
            <button type="button" onClick={irAHoy} className="px-2 h-7 rounded-md text-xs font-medium text-accent hover:bg-bg-elevated">Hoy</button>
          )}
          <button type="button" onClick={() => mover(-1)} aria-label="Mes anterior" className="size-7 grid place-items-center rounded-md text-text-secondary hover:bg-bg-elevated"><ChevronLeft className="size-4" /></button>
          <button type="button" onClick={() => mover(1)} aria-label="Mes siguiente" className="size-7 grid place-items-center rounded-md text-text-secondary hover:bg-bg-elevated"><ChevronRight className="size-4" /></button>
        </div>
      </div>

      {/* Cuadrícula del mes */}
      <div>
        <div className="grid grid-cols-7 mb-1">
          {DIAS.map((d, i) => (
            <span key={i} className="text-center text-[11px] font-semibold text-text-muted">{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {casillas.map((n, i) => {
            if (n === null) return <span key={`v${i}`} />;
            const fecha = new Date(anio, mes, n);
            const k = formatFechaLocal(fecha);
            const ev = porDia.get(k);
            const esHoy = k === formatFechaLocal(hoy);
            const sel = k === elegido;
            const estados = ev?.pagos.map((x) => x.estado) ?? [];
            const peor: EstadoPago | null = estados.includes('vencido') ? 'vencido'
              : estados.includes('proximo') ? 'proximo'
              : estados.includes('programado') ? 'programado'
              : estados.includes('pagado') ? 'pagado' : null;
            const resumen = [
              ...(ev?.pagos.map((x) => `${x.p.nombre} (${TEXTO_ESTADO[x.estado].toLowerCase()})`) ?? []),
              ...(ev && ev.avisos.length ? [`${ev.avisos.length} aviso${ev.avisos.length > 1 ? 's' : ''}`] : []),
            ].join(', ');
            return (
              <button
                key={k}
                type="button"
                onClick={() => setElegido(sel ? null : k)}
                aria-label={`${n} de ${MESES[mes]}${resumen ? `: ${resumen}` : ''}`}
                aria-pressed={sel}
                title={resumen || undefined}
                className={cn(
                  'relative aspect-square rounded-lg text-xs font-medium tabular-nums transition flex items-center justify-center',
                  peor === 'vencido' && 'bg-red-600 text-white font-bold',
                  peor === 'proximo' && 'bg-amber-400 text-slate-900 font-bold',
                  peor === 'pagado' && 'bg-emerald-600/15 text-emerald-700 font-bold',
                  (peor === 'programado' || peor === null) && 'text-text-primary hover:bg-bg-elevated',
                  peor === 'programado' && 'ring-1 ring-inset ring-slate-400/60',
                  esHoy && 'outline outline-2 outline-offset-1 outline-accent',
                  sel && 'ring-2 ring-accent'
                )}
              >
                {n}
                {ev && ev.avisos.length > 0 && (
                  <span className="absolute bottom-0.5 right-1 size-1.5 rounded-full bg-blue-500 ring-1 ring-white" aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leyenda */}
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-text-secondary">
        <li className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-red-600" />Vence hoy / atrasado</li>
        <li className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-amber-400" />Próximo</li>
        <li className="flex items-center gap-1"><span className="size-2.5 rounded-sm bg-emerald-600" />Pagado</li>
        <li className="flex items-center gap-1"><span className="size-2 rounded-full bg-blue-500" />Avisos</li>
      </ul>

      {/* Detalle del día elegido */}
      {elegido && (
        <div className="rounded-lg bg-bg-elevated p-3 text-sm">
          <p className="font-semibold text-text-primary mb-1.5">
            {new Date(elegido + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          {!detalle ? (
            <p className="text-text-muted text-xs">Nada programado este día.</p>
          ) : (
            <ul className="space-y-1.5">
              {detalle.pagos.map(({ p, estado }) => (
                <li key={`p${p.id}`} className="flex items-start gap-2 text-xs">
                  <span className={cn('mt-1 size-2 rounded-full shrink-0', PUNTO[estado])} aria-hidden />
                  <span className="text-text-primary">
                    <b>{p.nombre}</b>
                    {p.monto_estimado != null && ` · S/ ${Number(p.monto_estimado).toFixed(2)}`}
                    <span className="text-text-muted"> — {TEXTO_ESTADO[estado]}</span>
                  </span>
                </li>
              ))}
              {detalle.avisos.slice(0, 4).map((a) => (
                <li key={`a${a.id}`} className="flex items-start gap-2 text-xs">
                  <span className="mt-1 size-2 rounded-full shrink-0 bg-blue-500" aria-hidden />
                  <span className="text-text-primary">{a.titulo}</span>
                </li>
              ))}
              {detalle.avisos.length > 4 && <li className="text-[11px] text-text-muted pl-4">y {detalle.avisos.length - 4} avisos más</li>}
            </ul>
          )}
        </div>
      )}

      {/* Alerta: lo que vence pronto */}
      <div>
        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-text-secondary mb-2">
          <CalendarClock className="size-3.5" aria-hidden /> Atrasados y próximos 7 días
        </p>
        {proximos.length === 0 ? (
          <p className="flex items-center gap-1.5 text-xs text-emerald-700"><Check className="size-3.5" />Sin pagos atrasados ni por vencer esta semana.</p>
        ) : (
          <ul className="space-y-1.5">
            {proximos.slice(0, 5).map(({ p, dias }) => (
              <li
                key={p.id}
                className={cn(
                  'flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs border',
                  dias <= 0 ? 'border-red-600/40 bg-red-600/10 text-red-700' : dias <= 3 ? 'border-amber-500/50 bg-amber-400/15 text-text-primary' : 'border-border-color text-text-primary'
                )}
              >
                <span className="font-semibold truncate">{p.nombre}</span>
                <span className="shrink-0 tabular-nums">{etiquetaDias(dias)}</span>
              </li>
            ))}
            {proximos.length > 5 && (
              <li className="text-[11px] text-text-muted text-center pt-0.5">y {proximos.length - 5} más en Notificaciones</li>
            )}
          </ul>
        )}
      </div>
    </aside>
  );
}
