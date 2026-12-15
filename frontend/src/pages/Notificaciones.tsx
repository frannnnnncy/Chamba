// ============================================================================
// Notificaciones.tsx — Centro de notificaciones del administrador
// Reúne en un solo lugar lo que necesita atención: pagos por vencer, stock, checklist
// y movimientos de caja de hoy. Lo urgente va primero y se puede filtrar por tipo.
// UBICACIÓN: frontend/src/pages/Notificaciones.tsx
// ============================================================================

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CalendarClock,
  PackageX,
  ClipboardList,
  Receipt,
  AlertTriangle,
  Check,
  Search,
  Inbox,
  ArrowRight,
  Info,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { useNotificaciones } from '../context/NotificacionesContext';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';
import { CalendarioAvisos } from '../components/notificaciones/CalendarioAvisos';

type Tipo = 'pagos' | 'stock' | 'checklist' | 'caja' | 'otras';
type Prioridad = 'critica' | 'advertencia' | 'info';

interface Item {
  clave: string;
  tipo: Tipo;
  prioridad: Prioridad;
  titulo: string;
  mensaje: string;
  fecha?: string;
  resolver?: () => void;
  enlace?: { to: string; texto: string };
}

interface PagoRecurrente {
  id: number;
  nombre: string;
  dia_del_mes: number;
  monto_estimado: number | null;
  dias_antelacion_alerta: number;
  pagado_este_mes: 0 | 1;
}

const TIPOS: Array<{ id: Tipo | 'todas'; label: string; icon: typeof BellRing }> = [
  { id: 'todas', label: 'Todas', icon: Inbox },
  { id: 'pagos', label: 'Pagos', icon: CalendarClock },
  { id: 'stock', label: 'Stock', icon: PackageX },
  { id: 'checklist', label: 'Checklist y limpieza', icon: ClipboardList },
  { id: 'caja', label: 'Caja de hoy', icon: Receipt },
  { id: 'otras', label: 'Otras', icon: AlertTriangle },
];

const PRIORIDAD: Record<Prioridad, { label: string; barra: string; chip: string; peso: number }> = {
  critica: { label: 'Urgente', barra: 'bg-red-600', chip: 'bg-red-600 text-white', peso: 0 },
  advertencia: { label: 'Importante', barra: 'bg-amber-500', chip: 'bg-amber-500 text-slate-900', peso: 1 },
  info: { label: 'Informativa', barra: 'bg-blue-500', chip: 'bg-blue-600 text-white', peso: 2 },
};

const ICONO_TIPO: Record<Tipo, typeof BellRing> = {
  pagos: CalendarClock,
  stock: PackageX,
  checklist: ClipboardList,
  caja: Receipt,
  otras: AlertTriangle,
};

function diasHasta(fechaISO: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(fechaISO + 'T00:00:00');
  return Math.round((fecha.getTime() - hoy.getTime()) / 86400000);
}

/** Próxima fecha de pago de un servicio que vence el día N de cada mes */
function proximoVencimiento(dia: number): string {
  const hoy = new Date();
  const ultimo = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  let candidato = new Date(hoy.getFullYear(), hoy.getMonth(), Math.min(dia, ultimo));
  if (candidato < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) {
    const ultimoSig = new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0).getDate();
    candidato = new Date(hoy.getFullYear(), hoy.getMonth() + 1, Math.min(dia, ultimoSig));
  }
  return formatFechaLocal(candidato);
}

function tipoDeAlerta(tipo: string): Tipo {
  if (tipo === 'stock_bajo') return 'stock';
  if (tipo === 'pago_por_vencer') return 'pagos';
  if (tipo === 'checklist_pendiente') return 'checklist';
  return 'otras';
}

function hace(fecha?: string): string {
  if (!fecha) return '';
  const t = new Date(fecha.replace(' ', 'T')).getTime();
  if (isNaN(t)) return '';
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  if (min < 60 * 24) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} d`;
}

export default function NotificacionesPage() {
  const { alertasSistema, notificaciones, resolverAlerta } = useNotificaciones();
  const pagos = useApi<PagoRecurrente[]>(() => api.get('/compras-insumos/pagos'));

  const [tipo, setTipo] = useState<Tipo | 'todas'>('todas');
  const [prioridad, setPrioridad] = useState<Prioridad | 'todas'>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [limite, setLimite] = useState(30);

  const items = useMemo<Item[]>(() => {
    const lista: Item[] = [];

    // 1) Pagos de servicios que ya vencieron o están por vencer
    for (const p of pagos.data ?? []) {
      if (p.pagado_este_mes) continue;
      const dias = diasHasta(proximoVencimiento(p.dia_del_mes));
      const anticipacion = Math.max(p.dias_antelacion_alerta ?? 3, 3);
      if (dias > anticipacion) continue;
      const monto = p.monto_estimado != null ? ` · S/ ${Number(p.monto_estimado).toFixed(2)}` : '';
      lista.push({
        clave: `pago-${p.id}`,
        tipo: 'pagos',
        prioridad: dias <= 1 ? 'critica' : dias <= 3 ? 'advertencia' : 'info',
        titulo: dias === 0 ? `${p.nombre} vence HOY` : `${p.nombre} vence en ${dias} día${dias !== 1 ? 's' : ''}`,
        mensaje: `Se paga el día ${p.dia_del_mes} de cada mes${monto}. Márcalo como pagado cuando lo hagas.`,
        enlace: { to: '/compras-insumos', texto: 'Ir a Compras e Insumos' },
      });
    }

    // 2) Alertas del sistema (stock bajo, checklist, etc.)
    for (const a of alertasSistema) {
      const t = tipoDeAlerta(a.tipo);
      lista.push({
        clave: `alerta-${a.id}`,
        tipo: t,
        prioridad: a.prioridad,
        titulo: a.titulo,
        mensaje: a.mensaje,
        fecha: a.creado_en,
        resolver: () => resolverAlerta(a.id),
        enlace: t === 'stock' ? { to: '/productos', texto: 'Reponer en Productos y Ventas' } : undefined,
      });
    }

    // 3) Movimientos de caja de hoy
    for (const n of notificaciones) {
      lista.push({
        clave: `caja-${n.id}`,
        tipo: 'caja',
        prioridad: 'info',
        titulo: `Cobro ${n.codigo} · S/ ${Number(n.monto).toFixed(2)}`,
        mensaje: `${n.concepto} · ${n.metodo_pago}${n.recepcionista_nombre ? ` · ${n.recepcionista_nombre}` : ''}`,
        fecha: n.fecha,
        enlace: { to: '/caja', texto: 'Ver Caja' },
      });
    }

    return lista.sort((a, b) => PRIORIDAD[a.prioridad].peso - PRIORIDAD[b.prioridad].peso);
  }, [pagos.data, alertasSistema, notificaciones, resolverAlerta]);

  const conteoTipo = (t: Tipo | 'todas') => (t === 'todas' ? items.length : items.filter((i) => i.tipo === t).length);
  const conteoPrioridad = (p: Prioridad) => items.filter((i) => i.prioridad === p).length;

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter(
      (i) =>
        (tipo === 'todas' || i.tipo === tipo) &&
        (prioridad === 'todas' || i.prioridad === prioridad) &&
        (!q || `${i.titulo} ${i.mensaje}`.toLowerCase().includes(q))
    );
  }, [items, tipo, prioridad, busqueda]);

  return (
    <>
      <Header title="Notificaciones" description="Todo lo que necesita tu atención, lo urgente primero" />

      <div className="flex-1 p-4 md:p-8 space-y-4">
        <p className="flex items-start gap-2 text-sm text-text-secondary">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          Aquí llegan los avisos del hotel: pagos por vencer, productos que se acaban, pendientes del checklist y los cobros de hoy.
          Filtra por tipo o por urgencia, y marca como resuelto lo que ya atendiste.
        </p>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
        <div className="space-y-4 min-w-0 lg:order-1">
        {/* Por urgencia */}
        <div className="grid gap-3 sm:grid-cols-3">
          {(['critica', 'advertencia', 'info'] as Prioridad[]).map((p) => {
            const n = conteoPrioridad(p);
            const activa = prioridad === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPrioridad(activa ? 'todas' : p)}
                className={cn(
                  'rounded-xl p-4 text-left transition border-2',
                  n > 0 ? PRIORIDAD[p].chip : 'bg-bg-surface text-text-secondary border-border-color',
                  activa ? 'border-white ring-2 ring-accent' : 'border-transparent'
                )}
              >
                <p className="text-xs uppercase tracking-wide opacity-80">{PRIORIDAD[p].label}s</p>
                <p className="text-3xl font-extrabold tabular-nums">{n}</p>
              </button>
            );
          })}
        </div>

        {/* Por tipo */}
        <div className="flex flex-wrap gap-2">
          {TIPOS.map((t) => {
            const Icono = t.icon;
            const activo = tipo === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTipo(t.id)}
                className={cn(
                  'flex items-center gap-2 px-3.5 py-1.5 rounded-full border-2 text-sm font-medium transition',
                  activo ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
                )}
              >
                <Icono className="size-4" />
                {t.label}
                <span className={cn('text-xs', activo ? 'opacity-80' : 'text-text-muted')}>{conteoTipo(t.id)}</span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => { setBusqueda(e.target.value); setLimite(30); }}
            placeholder="Buscar en las notificaciones..."
            className="w-full rounded-lg border border-border-color bg-bg-surface pl-9 pr-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {visibles.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <BellRing className="size-12 text-text-muted mx-auto mb-3" />
              <p className="text-text-secondary">
                {items.length === 0 ? '¡Todo al día! No hay nada pendiente por atender.' : 'No hay notificaciones con ese filtro.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {visibles.slice(0, limite).map((n) => {
              const Icono = ICONO_TIPO[n.tipo];
              const p = PRIORIDAD[n.prioridad];
              return (
                <Card key={n.clave} className="overflow-hidden">
                  <CardContent className="p-0 flex">
                    <div className={cn('w-1.5 shrink-0', p.barra)} />
                    <div className="flex-1 min-w-0 p-3.5 flex flex-wrap items-center gap-3">
                      <div className={cn('size-10 rounded-lg flex items-center justify-center shrink-0', p.chip)}>
                        <Icono className="size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-text-primary leading-snug">{n.titulo}</p>
                          <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide', p.chip)}>{p.label}</span>
                        </div>
                        <p className="text-sm text-text-secondary">{n.mensaje}</p>
                        {n.fecha && <p className="text-xs text-text-muted mt-0.5">{hace(n.fecha)}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {n.enlace && (
                          <Link to={n.enlace.to} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-color text-sm font-medium text-accent hover:bg-accent hover:text-text-inverse transition">
                            {n.enlace.texto}
                            <ArrowRight className="size-3.5" />
                          </Link>
                        )}
                        {n.resolver && (
                          <button type="button" onClick={n.resolver} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:brightness-110" title="Marcar como resuelta">
                            <Check className="size-4" />Resuelta
                          </button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {visibles.length > limite && (
              <button type="button" onClick={() => setLimite((l) => l + 30)} className="w-full py-2.5 rounded-lg border border-border-color text-sm font-medium text-accent hover:bg-bg-surface">
                Ver más ({visibles.length - limite} restantes)
              </button>
            )}
          </div>
        )}
        </div>

        {/* Calendario chico al costado: vencimientos y días con avisos */}
        <div className="order-first lg:order-2 lg:sticky lg:top-4">
          <CalendarioAvisos pagos={pagos.data ?? []} avisos={alertasSistema} />
        </div>
        </div>
      </div>
    </>
  );
}
