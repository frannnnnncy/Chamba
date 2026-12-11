import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Receipt, Zap, ShoppingCart, Loader2 } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { cn } from '../../lib/cn';

interface Gasto { id: number; categoria_nombre: string; concepto: string; monto: number | string; fecha: string }
interface Servicio { id?: number; nombre: string; dia_del_mes: number; monto_estimado: number | string | null; pagado_este_mes: 0 | 1; monto_pagado: number | string | null }
interface Compra { id: number; descripcion: string; precio: number | string | null; proxima_alerta: string | null; activo?: number }

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const soles = (n: number | string | null | undefined) => `S/ ${Number(n ?? 0).toFixed(2)}`;

/** Calendario del mes: lo gastado, los servicios por pagar y las compras que toca hacer, día por día */
export function CalendarioPresupuesto({ mes, onMes }: { mes: string; onMes: (m: string) => void }) {
  const gastos = useApi<Gasto[]>(() => api.get(`/presupuesto/gastos?mes=${mes}`), { deps: [mes] });
  const servicios = useApi<Servicio[]>(() => api.get<Servicio[]>('/compras-insumos/pagos').catch(() => [] as Servicio[]), { deps: [mes] });
  const compras = useApi<Compra[]>(() => api.get<Compra[]>('/compras-insumos/compras').catch(() => [] as Compra[]), { deps: [mes] });
  const hoy = new Date();
  const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  const [elegido, setElegido] = useState<string | null>(hoyISO.slice(0, 7) === mes ? hoyISO : null);

  const [anio, m] = mes.split('-').map(Number);
  const diasMes = new Date(anio, m, 0).getDate();
  const primerDia = (new Date(anio, m - 1, 1).getDay() + 6) % 7; // lunes = 0
  const fechaDe = (d: number) => `${mes}-${String(d).padStart(2, '0')}`;

  const porDia = useMemo(() => {
    const mapa = new Map<string, { gastos: Gasto[]; servicios: Servicio[]; compras: Compra[] }>();
    const dia = (f: string) => { if (!mapa.has(f)) mapa.set(f, { gastos: [], servicios: [], compras: [] }); return mapa.get(f)!; };
    for (const g of gastos.data ?? []) dia(String(g.fecha).slice(0, 10)).gastos.push(g);
    for (const s of servicios.data ?? []) dia(fechaDe(Math.min(s.dia_del_mes, diasMes))).servicios.push(s);
    for (const c of compras.data ?? []) if (c.proxima_alerta && String(c.proxima_alerta).slice(0, 7) === mes && c.activo !== 0) dia(String(c.proxima_alerta).slice(0, 10)).compras.push(c);
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gastos.data, servicios.data, compras.data, mes]);

  function moverMes(delta: number) {
    const d = new Date(anio, m - 1 + delta, 1);
    onMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    setElegido(null);
  }

  const celdas: Array<number | null> = [...Array(primerDia).fill(null), ...Array.from({ length: diasMes }, (_, i) => i + 1)];
  const detalle = elegido ? porDia.get(elegido) : null;
  const nombreMes = new Date(anio, m - 1, 1).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
  const totalGastado = (gastos.data ?? []).reduce((a, g) => a + Number(g.monto), 0);

  if (gastos.loading && !gastos.data) return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;

  return (
    <div className="grid lg:grid-cols-[1fr_20rem] gap-4">
      <div className="rounded-xl border border-border-color bg-bg-surface p-3 sm:p-4">
        <div className="flex items-center justify-between mb-3">
          <button type="button" onClick={() => moverMes(-1)} className="size-10 rounded-lg border border-border-color hover:border-accent flex items-center justify-center" aria-label="Mes anterior"><ChevronLeft className="size-5" /></button>
          <div className="text-center">
            <p className="text-lg font-bold text-text-primary capitalize">{nombreMes}</p>
            <p className="text-xs text-text-secondary">Gastado en el mes: <strong className="text-text-primary">{soles(totalGastado)}</strong></p>
          </div>
          <button type="button" onClick={() => moverMes(1)} className="size-10 rounded-lg border border-border-color hover:border-accent flex items-center justify-center" aria-label="Mes siguiente"><ChevronRight className="size-5" /></button>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-text-secondary mb-2">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-sky-600" />Gasto registrado</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-amber-500" />Servicio por pagar</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-emerald-600" />Servicio pagado</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-purple-600" />Compra que toca</span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] uppercase tracking-wide text-text-muted mb-1">{DIAS.map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {celdas.map((d, i) => {
            if (d === null) return <div key={`v${i}`} />;
            const f = fechaDe(d);
            const x = porDia.get(f);
            const total = (x?.gastos ?? []).reduce((a, g) => a + Number(g.monto), 0);
            const esHoy = f === hoyISO;
            return (
              <button
                key={f}
                type="button"
                onClick={() => setElegido(f)}
                className={cn('min-h-[4.5rem] rounded-lg border-2 p-1.5 text-left flex flex-col transition',
                  elegido === f ? 'border-accent bg-accent/10' : esHoy ? 'border-accent/50 bg-bg-elevated' : 'border-border-color bg-bg-elevated hover:border-accent/50')}
              >
                <span className={cn('text-sm font-bold', esHoy ? 'text-accent' : 'text-text-primary')}>{d}</span>
                <span className="mt-auto flex flex-wrap items-center gap-1">
                  {(x?.gastos.length ?? 0) > 0 && <span className="size-2.5 rounded-full bg-sky-600" title="Gastos" />}
                  {x?.servicios.map((s, k) => <span key={k} className={cn('size-2.5 rounded-full', s.pagado_este_mes ? 'bg-emerald-600' : 'bg-amber-500')} title={s.nombre} />)}
                  {(x?.compras.length ?? 0) > 0 && <span className="size-2.5 rounded-full bg-purple-600" title="Compras" />}
                </span>
                {total > 0 && <span className="text-[10px] font-semibold text-text-secondary tabular-nums">{soles(total)}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <aside className="rounded-xl border border-border-color bg-bg-surface p-4 space-y-3 self-start">
        <p className="font-bold text-text-primary">{elegido ? new Date(elegido + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Elige un día'}</p>
        {!elegido && <p className="text-sm text-text-muted">Toca un día del calendario para ver sus gastos, servicios y compras.</p>}
        {elegido && !detalle && <p className="text-sm text-text-muted">Nada programado ni gastado este día.</p>}
        {detalle?.servicios.map((s, k) => (
          <div key={`s${k}`} className={cn('flex items-start gap-2 rounded-lg p-2.5', s.pagado_este_mes ? 'bg-emerald-600/10' : 'bg-amber-500/15')}>
            <Zap className={cn('size-4 mt-0.5', s.pagado_este_mes ? 'text-emerald-500' : 'text-amber-500')} />
            <div><p className="text-sm font-semibold text-text-primary">{s.nombre}</p><p className="text-xs text-text-secondary">{s.pagado_este_mes ? `Pagado · ${soles(s.monto_pagado)}` : `Por pagar · ${s.monto_estimado != null ? soles(s.monto_estimado) : 'monto variable'}`}</p></div>
          </div>
        ))}
        {detalle?.compras.map((c) => (
          <div key={`c${c.id}`} className="flex items-start gap-2 rounded-lg p-2.5 bg-purple-600/10">
            <ShoppingCart className="size-4 mt-0.5 text-purple-500" />
            <div><p className="text-sm font-semibold text-text-primary">Comprar: {c.descripcion}</p>{c.precio != null && <p className="text-xs text-text-secondary">Aprox. {soles(c.precio)}</p>}</div>
          </div>
        ))}
        {detalle?.gastos.map((g) => (
          <div key={`g${g.id}`} className="flex items-start gap-2 rounded-lg p-2.5 bg-sky-600/10">
            <Receipt className="size-4 mt-0.5 text-sky-500" />
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-text-primary truncate">{g.concepto}</p><p className="text-xs text-text-secondary">{g.categoria_nombre} · {soles(g.monto)}</p></div>
          </div>
        ))}
      </aside>
    </div>
  );
}
