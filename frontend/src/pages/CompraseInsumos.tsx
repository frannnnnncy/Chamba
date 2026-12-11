// ============================================================================
// CompraseInsumos.tsx — Compras e Insumos / Alertas de Pago (RF-07, RF-08, RF-34)
// UBICACIÓN: frontend/src/pages/CompraseInsumos.tsx
// Ajustado al esquema REAL de compras_frecuencia (descripcion/unidad/frecuencia
// fija por ENUM/categoria por ENUM/proxima_alerta guardada).
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Calendar,
  ShoppingBag,
  Check,
  Plus,
  AlertTriangle,
  Loader2,
  RotateCcw,
  Pencil,
  Info,
  CalendarDays,
  List,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { ObservacionesDeLimpieza } from '../components/limpieza/ObservacionesDeLimpieza';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';

// ----------------------------------------------------------------------------
// Tipos
// ----------------------------------------------------------------------------

interface PagoRecurrente {
  id: number;
  nombre: string;
  dia_del_mes: number;
  monto_estimado: number | null;
  dias_antelacion_alerta: number;
  activo: 0 | 1;
  notas: string | null;
  fecha_pago: string | null;
  monto_pagado: number | null;
  pagado_este_mes: 0 | 1;
}

type Frecuencia = 'dias_5' | '2x_semana' | 'mensual' | 'semestral' | 'anual';
type Categoria = 'insumos_limpieza' | 'papeleria' | 'gas' | 'recepcion' | 'otros';

interface CompraFrecuencia {
  id: number;
  descripcion: string;
  cantidad: number;
  unidad: string;
  precio: number | null;
  frecuencia: Frecuencia;
  categoria: Categoria;
  ultima_compra: string | null;
  proxima_alerta: string | null;
  /** Insumo del almacén ligado: al marcar comprado, su stock sube solo */
  stock_id?: number | null;
  activo: 0 | 1;
}

// ----------------------------------------------------------------------------
// Utilidades
// ----------------------------------------------------------------------------

function formatSoles(n: number | null) {
  if (n === null || n === undefined) return 'S/ —';
  return `S/ ${n.toFixed(2)}`;
}

function diasHasta(fechaISO: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(fechaISO + 'T00:00:00');
  return Math.round((fecha.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
}

function proximoVencimiento(diaDelMes: number): string {
  const hoy = new Date();
  let mes = hoy.getMonth();
  let anio = hoy.getFullYear();
  const ultimoDiaMesActual = new Date(anio, mes + 1, 0).getDate();
  const dia = Math.min(diaDelMes, ultimoDiaMesActual);
  let candidato = new Date(anio, mes, dia);
  candidato.setHours(0, 0, 0, 0);
  const hoySinHora = new Date(anio, hoy.getMonth(), hoy.getDate());
  if (candidato < hoySinHora) {
    mes += 1;
    if (mes > 11) {
      mes = 0;
      anio += 1;
    }
    const ultimoDiaSiguiente = new Date(anio, mes + 1, 0).getDate();
    candidato = new Date(anio, mes, Math.min(diaDelMes, ultimoDiaSiguiente));
  }
  return formatFechaLocal(candidato);
}

const FRECUENCIA_LABEL: Record<Frecuencia, string> = {
  dias_5: 'Cada 5 días',
  '2x_semana': '2 veces por semana',
  mensual: 'Mensual',
  semestral: 'Semestral',
  anual: 'Anual',
};

const CATEGORIA_LABEL: Record<Categoria, string> = {
  insumos_limpieza: 'Insumos de limpieza',
  papeleria: 'Papelería',
  gas: 'Gas',
  recepcion: 'Recepción',
  otros: 'Otros',
};

type Urgencia = 'success' | 'warning' | 'danger';

function urgencia(dias: number, resuelto = false): Urgencia {
  if (dias < 0) return resuelto ? 'success' : 'danger';
  if (dias <= 3) return 'danger';
  if (dias <= 7) return 'warning';
  return 'success';
}

const URGENCIA_BADGE: Record<Urgencia, string> = {
  success: 'bg-emerald-600 text-white',
  warning: 'bg-amber-500 text-slate-900',
  danger: 'bg-red-600 text-white',
};

const URGENCIA_BORDE: Record<Urgencia, string> = {
  success: 'border-l-success',
  warning: 'border-l-warning',
  danger: 'border-l-danger',
};

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

// ----------------------------------------------------------------------------
// Componente principal
// ----------------------------------------------------------------------------

type Tab = 'pagos' | 'compras';

export default function CompraseInsumosPage({ embedded = false }: { embedded?: boolean }) {
  const [tab, setTab] = useState<Tab>('pagos');

  return (
    <div className="flex-1 flex flex-col">
      {!embedded && (
        <Header
          title="Compras e Insumos"
          description="Cuándo pagar cada servicio y cuándo volver a comprar los insumos"
        />
      )}

      <div className="p-4 md:p-6">
        <div className="mb-4"><ObservacionesDeLimpieza destino="compras" /></div>
        <div className="flex gap-1 mb-5 border-b border-border-color">
          <TabButton active={tab === 'pagos'} onClick={() => setTab('pagos')} icon={Calendar}>
            Pagos de servicios (calendario)
          </TabButton>
          <TabButton active={tab === 'compras'} onClick={() => setTab('compras')} icon={ShoppingBag}>
            Compras que se repiten
          </TabButton>
        </div>

        {tab === 'pagos' ? <AlertasPago /> : <ComprasFrecuencia />}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Calendar;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {children}
    </button>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-16 text-text-secondary">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
        <AlertTriangle className="size-5 text-warning" />
        <p className="text-sm text-text-secondary">{text}</p>
      </CardContent>
    </Card>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="border-danger/30 bg-danger/5">
      <CardContent className="flex items-center gap-2 py-4 text-sm text-danger">
        <AlertTriangle className="size-4 shrink-0" />
        {message}
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------------
// TAB 1 — Alertas de pago
// ----------------------------------------------------------------------------

function AlertasPago() {
  const { data: pagos, loading, error, refetch } = useApi(() =>
    api.get<PagoRecurrente[]>('/compras-insumos/pagos')
  );
  const [modalPago, setModalPago] = useState<PagoRecurrente | null>(null);
  const [modalServicio, setModalServicio] = useState<'nuevo' | PagoRecurrente | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyServicio, setBusyServicio] = useState(false);
  const [vista, setVista] = useState<'calendario' | 'lista'>('calendario');

  async function registrarPago(pago: PagoRecurrente, monto: string) {
    setBusy(true);
    try {
      await api.post('/compras-insumos/pagos/registrar', {
        pago_id: pago.id,
        monto_pagado: monto.trim() === '' ? null : Number(monto),
      });
      toast.success(`${pago.nombre} marcado como pagado este mes`);
      setModalPago(null);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo registrar el pago'));
    } finally {
      setBusy(false);
    }
  }

  async function guardarServicio(payload: {
    nombre: string;
    dia_del_mes: number;
    monto_estimado: number | null;
    dias_antelacion_alerta: number;
    notas: string | null;
  }) {
    setBusyServicio(true);
    try {
      if (modalServicio && modalServicio !== 'nuevo') {
        await api.put(`/compras-insumos/pagos/${modalServicio.id}`, payload);
        toast.success(`${payload.nombre} actualizado`);
      } else {
        await api.post('/compras-insumos/pagos', payload);
        toast.success(`${payload.nombre} agregado como nuevo servicio`);
      }
      setModalServicio(null);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo guardar el servicio'));
    } finally {
      setBusyServicio(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const todos = (pagos ?? [])
    .map((p) => ({ ...p, vence: proximoVencimiento(p.dia_del_mes) }))
    .sort((a, b) => diasHasta(a.vence) - diasHasta(b.vence));

  const vencidos = todos.filter((p) => !p.pagado_este_mes && diasHasta(p.vence) < 0).length;
  const estaSemana = todos.filter((p) => !p.pagado_este_mes && diasHasta(p.vence) >= 0 && diasHasta(p.vence) <= 7).length;
  const pagados = todos.filter((p) => p.pagado_este_mes === 1).length;
  const montoPendiente = todos
    .filter((p) => !p.pagado_este_mes)
    .reduce((s, p) => s + (p.monto_estimado ?? 0), 0);

  const renderPago = (p: (typeof todos)[number]) => {
    const dias = diasHasta(p.vence);
    const pagado = p.pagado_este_mes === 1;
    const nivel = urgencia(dias, pagado);
    return (
      <Card key={p.id} className={cn('border-l-4', URGENCIA_BORDE[nivel])}>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
          <div className="min-w-0">
            <p className="font-semibold text-text-primary truncate">{p.nombre}</p>
            <p className="text-xs text-text-muted">
              Se paga el día {p.dia_del_mes} · {formatSoles(p.monto_estimado)}
              {p.notas ? ` · ${p.notas}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
            <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap', URGENCIA_BADGE[nivel])}>
              {pagado
                ? 'Pagado este mes'
                : dias < 0
                ? `Vencido hace ${Math.abs(dias)} d.`
                : dias === 0
                ? 'Vence hoy'
                : `Vence en ${dias} d.`}
            </span>

            <button onClick={() => setModalServicio(p)} className="text-text-muted hover:text-accent" title="Editar servicio">
              <Pencil className="size-4" />
            </button>

            {!pagado && (
              <Button size="sm" onClick={() => setModalPago(p)}>
                <Check className="size-3.5" />
                Marcar pagado
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const seccion = (titulo: string, color: string, lista: typeof todos) =>
    lista.length > 0 && (
      <div key={titulo}>
        <h3 className={cn('text-xs font-bold uppercase tracking-wide mb-2 flex items-center gap-2', color)}>
          {titulo} <span className="opacity-70">({lista.length})</span>
        </h3>
        <div className="grid grid-cols-1 gap-2">{lista.map(renderPago)}</div>
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 text-sm text-text-secondary">
        <Info className="size-4 mt-0.5 shrink-0 text-accent" />
        Los servicios que se pagan todos los meses (luz, agua, internet, impuestos…). El color te dice qué tan cerca está el pago:
        rojo = vencido o muy cerca, amarillo = esta semana, verde = hay tiempo. Cuando pagues, pulsa "Marcar pagado". También los verás en la sección Notificaciones.
      </p>

      {/* Resumen */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className={cn('rounded-xl p-4', vencidos > 0 ? 'bg-red-600 text-white' : 'border border-border-color bg-bg-surface text-text-primary')}>
          <p className="text-xs uppercase tracking-wide opacity-80">Vencidos</p>
          <p className="text-3xl font-extrabold tabular-nums">{vencidos}</p>
        </div>
        <div className={cn('rounded-xl p-4', estaSemana > 0 ? 'bg-amber-500 text-slate-900' : 'border border-border-color bg-bg-surface text-text-primary')}>
          <p className="text-xs uppercase tracking-wide opacity-80">Vencen en 7 días</p>
          <p className="text-3xl font-extrabold tabular-nums">{estaSemana}</p>
        </div>
        <div className="rounded-xl p-4 bg-emerald-600 text-white">
          <p className="text-xs uppercase tracking-wide opacity-80">Pagados este mes</p>
          <p className="text-3xl font-extrabold tabular-nums">{pagados}</p>
        </div>
        <div className="rounded-xl p-4 border border-border-color bg-bg-surface">
          <p className="text-xs uppercase tracking-wide text-text-muted">Falta pagar (estimado)</p>
          <p className="text-2xl font-extrabold text-accent tabular-nums mt-1">{formatSoles(montoPendiente)}</p>
        </div>
      </div>

      {/* Vista y nuevo servicio */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-border-color overflow-hidden">
          <button
            type="button"
            onClick={() => setVista('calendario')}
            className={cn('flex items-center gap-2 px-4 py-2 text-sm font-medium', vista === 'calendario' ? 'bg-accent text-text-inverse' : 'bg-bg-surface text-text-secondary hover:text-text-primary')}
          >
            <CalendarDays className="size-4" />Calendario de pagos
          </button>
          <button
            type="button"
            onClick={() => setVista('lista')}
            className={cn('flex items-center gap-2 px-4 py-2 text-sm font-medium border-l border-border-color', vista === 'lista' ? 'bg-accent text-text-inverse' : 'bg-bg-surface text-text-secondary hover:text-text-primary')}
          >
            <List className="size-4" />Lista por urgencia
          </button>
        </div>
        <Button onClick={() => setModalServicio('nuevo')}>
          <Plus className="size-4" />
          Agregar nuevo servicio
        </Button>
      </div>

      {vista === 'calendario' ? (
        <CalendarioPagos pagos={todos} onMarcarPagado={(p) => setModalPago(p)} onEditar={(p) => setModalServicio(p)} />
      ) : (
        <div className="space-y-5">
          {seccion('Vencidos', 'text-red-500', todos.filter((p) => !p.pagado_este_mes && diasHasta(p.vence) < 0))}
          {seccion('Esta semana', 'text-amber-500', todos.filter((p) => !p.pagado_este_mes && diasHasta(p.vence) >= 0 && diasHasta(p.vence) <= 7))}
          {seccion('Más adelante', 'text-emerald-500', todos.filter((p) => !p.pagado_este_mes && diasHasta(p.vence) > 7))}
          {seccion('Pagados este mes', 'text-text-muted', todos.filter((p) => p.pagado_este_mes === 1))}
          {todos.length === 0 && <EmptyState text="No hay pagos recurrentes configurados todavía." />}
        </div>
      )}

      {modalPago && (
        <ModalRegistrarPago
          pago={modalPago}
          busy={busy}
          onCancel={() => setModalPago(null)}
          onConfirm={(monto) => registrarPago(modalPago, monto)}
        />
      )}

      {modalServicio && (
        <ModalServicio
          pago={modalServicio === 'nuevo' ? null : modalServicio}
          busy={busyServicio}
          onCancel={() => setModalServicio(null)}
          onConfirm={guardarServicio}
        />
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Calendario mensual de pagos: cada servicio aparece en el día del mes en que se paga
// ----------------------------------------------------------------------------

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function CalendarioPagos({
  pagos,
  onMarcarPagado,
  onEditar,
}: {
  pagos: Array<PagoRecurrente & { vence: string }>;
  onMarcarPagado: (p: PagoRecurrente) => void;
  onEditar: (p: PagoRecurrente) => void;
}) {
  const [mes, setMes] = useState(() => {
    const h = new Date();
    return new Date(h.getFullYear(), h.getMonth(), 1);
  });
  const hoy = formatFechaLocal(new Date());
  const [seleccionado, setSeleccionado] = useState<string>(hoy);

  const esMesActual = mes.getFullYear() === new Date().getFullYear() && mes.getMonth() === new Date().getMonth();
  const ultimoDia = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();

  // Lunes como primer día de la semana
  const primerDiaSemana = (mes.getDay() + 6) % 7;
  const celdas: Array<Date | null> = [];
  for (let i = 0; i < primerDiaSemana; i++) celdas.push(null);
  for (let d = 1; d <= ultimoDia; d++) celdas.push(new Date(mes.getFullYear(), mes.getMonth(), d));
  while (celdas.length % 7 !== 0) celdas.push(null);

  const pagosDelDia = (fecha: Date) =>
    pagos.filter((p) => Math.min(p.dia_del_mes, ultimoDia) === fecha.getDate());

  // Color del servicio en el calendario
  const nivelDe = (p: PagoRecurrente, fecha: Date): Urgencia => {
    if (esMesActual && p.pagado_este_mes) return 'success';
    return urgencia(diasHasta(formatFechaLocal(fecha)));
  };
  const CHIP: Record<Urgencia, string> = {
    success: 'bg-emerald-600 text-white',
    warning: 'bg-amber-500 text-slate-900',
    danger: 'bg-red-600 text-white',
  };

  const fechaSel = new Date(seleccionado + 'T00:00:00');
  const delDiaSel = fechaSel.getMonth() === mes.getMonth() && fechaSel.getFullYear() === mes.getFullYear() ? pagosDelDia(fechaSel) : [];

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-text-primary first-letter:uppercase">
          {mes.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })}
        </h3>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} className="p-2 rounded-md hover:bg-bg-elevated text-text-secondary" aria-label="Mes anterior">
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" onClick={() => { const h = new Date(); setMes(new Date(h.getFullYear(), h.getMonth(), 1)); setSeleccionado(hoy); }} className="px-3 py-1.5 rounded-md text-sm font-medium text-accent hover:bg-accent/10">
            Hoy
          </button>
          <button type="button" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} className="p-2 rounded-md hover:bg-bg-elevated text-text-secondary" aria-label="Mes siguiente">
            <ChevronRight className="size-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-px bg-border-color rounded-xl overflow-hidden border border-border-color">
        {DIAS_SEMANA.map((d) => (
          <div key={d} className="bg-bg-surface-2 text-center text-xs font-semibold text-text-muted uppercase py-2">{d}</div>
        ))}
        {celdas.map((fecha, i) => {
          if (!fecha) return <div key={`v${i}`} className="bg-bg-surface min-h-[5.5rem] opacity-40" />;
          const clave = formatFechaLocal(fecha);
          const lista = pagosDelDia(fecha);
          const esHoy = clave === hoy;
          const activa = clave === seleccionado;
          return (
            <button
              key={clave}
              type="button"
              onClick={() => setSeleccionado(clave)}
              className={cn(
                'bg-bg-surface min-h-[5.5rem] p-1.5 flex flex-col gap-1 text-left transition hover:bg-bg-elevated/60',
                activa && 'ring-2 ring-inset ring-accent'
              )}
            >
              <span className={cn('text-xs font-semibold self-start px-1.5 py-0.5 rounded-full', esHoy ? 'bg-accent text-text-inverse' : 'text-text-secondary')}>
                {fecha.getDate()}
              </span>
              {lista.slice(0, 3).map((p) => (
                <span key={p.id} className={cn('w-full truncate rounded px-1.5 py-0.5 text-[11px] font-semibold', CHIP[nivelDe(p, fecha)])}>
                  {p.nombre}
                </span>
              ))}
              {lista.length > 3 && <span className="text-[11px] text-text-muted px-1">+{lista.length - 3} más</span>}
            </button>
          );
        })}
      </div>

      {/* Detalle del día elegido */}
      <Card>
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-text-primary mb-2 first-letter:uppercase">
            {fechaSel.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          {delDiaSel.length === 0 ? (
            <p className="text-sm text-text-muted">No hay pagos programados este día.</p>
          ) : (
            <div className="space-y-2">
              {delDiaSel.map((p) => {
                const nivel = nivelDe(p, fechaSel);
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-color px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={cn('size-3 rounded-full shrink-0', CHIP[nivel])} />
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary truncate">{p.nombre}</p>
                        <p className="text-xs text-text-muted">{formatSoles(p.monto_estimado)}{p.notas ? ` · ${p.notas}` : ''}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => onEditar(p)} className="text-text-muted hover:text-accent" title="Editar servicio"><Pencil className="size-4" /></button>
                      {esMesActual && !p.pagado_este_mes && (
                        <Button size="sm" onClick={() => onMarcarPagado(p)}><Check className="size-3.5" />Marcar pagado</Button>
                      )}
                      {esMesActual && p.pagado_este_mes === 1 && <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-600 text-white">Pagado</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ModalServicio({
  pago,
  busy,
  onCancel,
  onConfirm,
}: {
  pago: PagoRecurrente | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (payload: {
    nombre: string;
    dia_del_mes: number;
    monto_estimado: number | null;
    dias_antelacion_alerta: number;
    notas: string | null;
  }) => void;
}) {
  const [nombre, setNombre] = useState(pago?.nombre ?? '');
  const [diaDelMes, setDiaDelMes] = useState(String(pago?.dia_del_mes ?? '1'));
  const [montoEstimado, setMontoEstimado] = useState(pago?.monto_estimado?.toString() ?? '');
  const [diasAntelacion, setDiasAntelacion] = useState(String(pago?.dias_antelacion_alerta ?? '3'));
  const [notas, setNotas] = useState(pago?.notas ?? '');

  const valido = nombre.trim().length > 0 && Number(diaDelMes) >= 1 && Number(diaDelMes) <= 31;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-4">
            {pago ? `Editar servicio — ${pago.nombre}` : 'Nuevo servicio'}
          </h3>

          <div className="grid gap-3 mb-4">
            <div>
              <Label htmlFor="servicio-nombre">Nombre del servicio</Label>
              <Input
                id="servicio-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Luz, Agua, Internet"
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="servicio-dia">Día de pago (1-31)</Label>
                <Input
                  id="servicio-dia"
                  type="number"
                  min={1}
                  max={31}
                  value={diaDelMes}
                  onChange={(e) => setDiaDelMes(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="servicio-monto">Monto estimado (S/)</Label>
                <Input
                  id="servicio-monto"
                  type="number"
                  min={0}
                  step="0.01"
                  value={montoEstimado}
                  onChange={(e) => setMontoEstimado(e.target.value)}
                  placeholder="0.00"
                  className="mt-1"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="servicio-antelacion">Avisar con cuántos días de anticipación</Label>
              <Input
                id="servicio-antelacion"
                type="number"
                min={0}
                value={diasAntelacion}
                onChange={(e) => setDiasAntelacion(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="servicio-notas">Notas (opcional)</Label>
              <Input
                id="servicio-notas"
                value={notas ?? ''}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej. Cuenta N° 123456"
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={!valido}
              isLoading={busy}
              onClick={() =>
                onConfirm({
                  nombre: nombre.trim(),
                  dia_del_mes: Number(diaDelMes),
                  monto_estimado: montoEstimado.trim() === '' ? null : Number(montoEstimado),
                  dias_antelacion_alerta: Number(diasAntelacion) || 0,
                  notas: notas?.trim() || null,
                })
              }
            >
              Guardar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModalRegistrarPago({
  pago,
  busy,
  onCancel,
  onConfirm,
}: {
  pago: PagoRecurrente;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (monto: string) => void;
}) {
  const [monto, setMonto] = useState(pago.monto_estimado?.toString() ?? '');

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-1">
            Registrar pago — {pago.nombre}
          </h3>
          <p className="text-xs text-text-muted mb-4">Se guardará con la fecha de hoy para este mes.</p>

          <Label htmlFor="monto-pagado">Monto pagado (opcional)</Label>
          <Input
            id="monto-pagado"
            type="number"
            step="0.01"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="0.00"
            className="mt-1 mb-4"
          />

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={() => onConfirm(monto)} isLoading={busy}>
              Confirmar pago
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// TAB 2 — Compras por frecuencia
// ----------------------------------------------------------------------------

function ComprasFrecuencia() {
  const { data: compras, loading, error, refetch } = useApi(() =>
    api.get<CompraFrecuencia[]>('/compras-insumos/compras')
  );
  const [modalArticulo, setModalArticulo] = useState<'nuevo' | CompraFrecuencia | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [busyArticulo, setBusyArticulo] = useState(false);

  async function marcarComprado(c: CompraFrecuencia) {
    setBusyId(c.id);
    try {
      const r = await api.post<{ stock_sumado?: { nombre: string; cantidad: number; stock_actual: number } | null }>(`/compras-insumos/compras/${c.id}/marcar-comprado`, {});
      toast.success(
        r?.stock_sumado
          ? `✓ ${c.descripcion} comprado · se sumaron ${r.stock_sumado.cantidad} al almacén (ahora hay ${r.stock_sumado.stock_actual})`
          : `${c.descripcion} marcado como comprado hoy`
      );
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo registrar la compra'));
    } finally {
      setBusyId(null);
    }
  }

  async function guardarArticulo(payload: {
    descripcion: string;
    cantidad: number;
    unidad: string;
    precio: number | null;
    frecuencia: Frecuencia;
    categoria: Categoria;
  }) {
    setBusyArticulo(true);
    try {
      if (modalArticulo && modalArticulo !== 'nuevo') {
        await api.put(`/compras-insumos/compras/${modalArticulo.id}`, payload);
        toast.success(`${payload.descripcion} actualizado`);
      } else {
        await api.post('/compras-insumos/compras', payload);
        toast.success(`${payload.descripcion} agregado a compras por frecuencia`);
      }
      setModalArticulo(null);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo guardar el artículo'));
    } finally {
      setBusyArticulo(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const ordenados = (compras ?? []).slice().sort((a, b) => {
    const da = a.proxima_alerta ? diasHasta(a.proxima_alerta) : Infinity;
    const db = b.proxima_alerta ? diasHasta(b.proxima_alerta) : Infinity;
    return da - db;
  });

  return (
    <div>
      <Button size="lg" onClick={() => setModalArticulo('nuevo')} className="w-full mb-4 text-base font-semibold py-4">
        <Plus className="size-5" />
        Agregar artículo
      </Button>

      <div className="grid grid-cols-1 gap-3">
        {ordenados.map((c) => {
          const dias = c.proxima_alerta ? diasHasta(c.proxima_alerta) : null;
          const nivel: Urgencia = dias === null ? 'success' : urgencia(dias);
          const total = c.precio !== null ? c.cantidad * c.precio : null;
          return (
            <Card key={c.id} className={cn('border-l-4', URGENCIA_BORDE[nivel])}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="font-semibold text-text-primary truncate">{c.descripcion}</p>
                  <p className="text-xs text-text-muted">
                    {FRECUENCIA_LABEL[c.frecuencia]} · {c.cantidad} {c.unidad} · {CATEGORIA_LABEL[c.categoria]}
                    {total !== null && <> · <span className="tabular-nums">{formatSoles(total)}</span></>}
                    {c.ultima_compra ? ` · última: ${c.ultima_compra}` : ' · sin compras registradas'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
                  {dias !== null && (
                    <span className={cn('text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap', URGENCIA_BADGE[nivel])}>
                      {dias < 0 ? `Atrasado ${Math.abs(dias)} d.` : dias === 0 ? 'Toca hoy' : `En ${dias} d.`}
                    </span>
                  )}

                  <button onClick={() => setModalArticulo(c)} className="text-text-muted hover:text-accent" title="Editar artículo">
                    <Pencil className="size-4" />
                  </button>

                  <Button size="sm" onClick={() => marcarComprado(c)} isLoading={busyId === c.id}>
                    <RotateCcw className="size-3.5" />
                    Comprado hoy
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}

        {ordenados.length === 0 && <EmptyState text="No hay artículos de compra por frecuencia todavía." />}
      </div>

      {modalArticulo && (
        <ModalNuevoArticulo
          articulo={modalArticulo === 'nuevo' ? null : modalArticulo}
          busy={busyArticulo}
          onCancel={() => setModalArticulo(null)}
          onConfirm={guardarArticulo}
        />
      )}
    </div>
  );
}

function ModalNuevoArticulo({
  articulo,
  busy,
  onCancel,
  onConfirm,
}: {
  articulo: CompraFrecuencia | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (payload: {
    descripcion: string;
    cantidad: number;
    unidad: string;
    precio: number | null;
    frecuencia: Frecuencia;
    categoria: Categoria;
  }) => void;
}) {
  const [descripcion, setDescripcion] = useState(articulo?.descripcion ?? '');
  const [cantidad, setCantidad] = useState(String(articulo?.cantidad ?? '1'));
  const [unidad, setUnidad] = useState(articulo?.unidad ?? '');
  const [precio, setPrecio] = useState(articulo?.precio?.toString() ?? '');
  const [frecuencia, setFrecuencia] = useState<Frecuencia>(articulo?.frecuencia ?? 'mensual');
  const [categoria, setCategoria] = useState<Categoria>(articulo?.categoria ?? 'otros');

  const valido = descripcion.trim().length > 0 && Number(cantidad) > 0 && unidad.trim().length > 0;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-4">
            {articulo ? `Editar artículo — ${articulo.descripcion}` : 'Nuevo artículo de compra'}
          </h3>

          <div className="grid gap-3 mb-4">
            <div>
              <Label htmlFor="descripcion">Descripción</Label>
              <Input
                id="descripcion"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej. Detergente 3.5kg"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="cantidad">Cantidad</Label>
                <Input
                  id="cantidad"
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={cantidad}
                  onChange={(e) => setCantidad(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="unidad">Unidad</Label>
                <Input
                  id="unidad"
                  value={unidad}
                  onChange={(e) => setUnidad(e.target.value)}
                  placeholder="Ej. balón, paquete, kg"
                  className="mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="frecuencia">Frecuencia</Label>
                <select
                  id="frecuencia"
                  value={frecuencia}
                  onChange={(e) => setFrecuencia(e.target.value as Frecuencia)}
                  className="mt-1 w-full h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                >
                  {(Object.keys(FRECUENCIA_LABEL) as Frecuencia[]).map((f) => (
                    <option key={f} value={f}>
                      {FRECUENCIA_LABEL[f]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="categoria">Categoría</Label>
                <select
                  id="categoria"
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as Categoria)}
                  className="mt-1 w-full h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                >
                  {(Object.keys(CATEGORIA_LABEL) as Categoria[]).map((c) => (
                    <option key={c} value={c}>
                      {CATEGORIA_LABEL[c]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor="precio">Precio unitario (S/, opcional)</Label>
              <Input
                id="precio"
                type="number"
                min={0}
                step="0.01"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                placeholder="0.00"
                className="mt-1"
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={!valido}
              isLoading={busy}
              onClick={() =>
                onConfirm({
                  descripcion: descripcion.trim(),
                  cantidad: Number(cantidad),
                  unidad: unidad.trim(),
                  precio: precio.trim() === '' ? null : Number(precio),
                  frecuencia,
                  categoria,
                })
              }
            >
              Guardar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
