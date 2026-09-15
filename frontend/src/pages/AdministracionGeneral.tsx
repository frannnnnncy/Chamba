// ============================================================================
// AdministracionGeneral.tsx — Calendario de notificaciones
// UBICACIÓN: frontend/src/pages/AdministracionGeneral.tsx
// ============================================================================

import { useState } from 'react';
import { CreditCard, ShoppingBag, AlertOctagon, ChevronLeft, ChevronRight, Loader2, CalendarDays, CheckSquare, Check, ListTodo, Users2, ExternalLink, Megaphone, Plus, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ComunicadoFormModal } from '../components/dashboard/ComunicadoFormModal';
import { cn } from '../lib/cn';
import type { Comunicado, RolDestinoComunicado } from '../types';

interface EventoCalendario {
  id: number;
  tipo: 'pago' | 'compra' | 'incumplimiento';
  fecha: string;
  titulo: string;
  monto: number | null;
  resuelto: 0 | 1 | null;
}

const TIPO_CONFIG = {
  pago: { icon: CreditCard, color: 'text-info', bg: 'bg-info', border: 'border-info', label: 'Pago' },
  compra: { icon: ShoppingBag, color: 'text-warning', bg: 'bg-warning', border: 'border-warning', label: 'Compra' },
  incumplimiento: { icon: AlertOctagon, color: 'text-danger', bg: 'bg-danger', border: 'border-danger', label: 'Incumplimiento' },
};

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const DIAS_SEMANA = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function diasDelMes(anio: number, mes: number): number {
  return new Date(anio, mes, 0).getDate();
}

function primerDiaSemana(anio: number, mesIndex0: number): number {
  const dia = new Date(anio, mesIndex0, 1).getDay();
  return dia === 0 ? 6 : dia - 1;
}

export default function AdministracionGeneralPage() {
  const [tab, setTab] = useState<'calendario' | 'actividades' | 'personal' | 'comunicados'>('calendario');

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Administración General" subtitle="Calendario de notificaciones y actividades diarias" />

      <div className="p-4 md:p-6">
        <div className="flex gap-1 mb-5 border-b border-border-color">
          <TabButton active={tab === 'calendario'} onClick={() => setTab('calendario')} icon={CalendarDays}>
            Calendario
          </TabButton>
          <TabButton active={tab === 'actividades'} onClick={() => setTab('actividades')} icon={ListTodo}>
            Actividades del día
          </TabButton>
          <TabButton active={tab === 'personal'} onClick={() => setTab('personal')} icon={Users2}>
            Personal
          </TabButton>
          <TabButton active={tab === 'comunicados'} onClick={() => setTab('comunicados')} icon={Megaphone}>
            Comunicados
          </TabButton>
        </div>

        {tab === 'calendario' && <CalendarioNotificaciones />}
        {tab === 'actividades' && <ChecklistAdmin />}
        {tab === 'personal' && <ResumenPersonal />}
        {tab === 'comunicados' && <ComunicadosAdmin />}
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
  icon: typeof CalendarDays;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
        active ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {children}
    </button>
  );
}

interface ChecklistItemAdmin {
  item_id: number;
  clave: string;
  etiqueta: string;
  completado: boolean;
  completado_en: string | null;
  completado_por_nombre: string | null;
}

function ChecklistAdmin() {
  const { data, loading, refetch } = useApi<ChecklistItemAdmin[]>(() => api.get('/calendario/checklist-admin/hoy'));
  const [busyId, setBusyId] = useState<number | null>(null);

  async function marcar(itemId: number, completadoActual: boolean) {
    setBusyId(itemId);
    try {
      await api.post('/calendario/checklist-admin/marcar', {
        item_id: itemId,
        completado: !completadoActual,
      });
      refetch();
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  const items = data ?? [];
  const hechos = items.filter((i) => i.completado).length;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <CheckSquare className="size-4 text-accent" />
            Actividades diarias — Admin
          </p>
          <span
            className={cn(
              'text-xs font-medium px-2.5 py-1 rounded-full',
              hechos === items.length && items.length > 0 ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning'
            )}
          >
            {hechos} / {items.length}
          </span>
        </div>

        <div className="grid gap-2">
          {items.map((item) => (
            <button
              key={item.item_id}
              type="button"
              onClick={() => marcar(item.item_id, item.completado)}
              disabled={busyId === item.item_id}
              className={cn(
                'flex items-start gap-3 text-left px-3.5 py-3 rounded-lg transition-colors',
                item.completado ? 'bg-success/10' : 'bg-bg-elevated hover:bg-bg-elevated/70'
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex items-center justify-center size-5 rounded shrink-0 border-2',
                  item.completado ? 'bg-success border-success text-white' : 'border-border-color'
                )}
              >
                {item.completado && <Check className="size-3.5" />}
              </span>
              <span className="flex-1">
                <p className={cn('text-sm', item.completado ? 'text-text-primary line-through decoration-success/50' : 'text-text-primary font-medium')}>
                  {item.etiqueta}
                </p>
                {item.completado && item.completado_por_nombre && (
                  <p className="text-xs text-text-muted mt-0.5">Marcado por {item.completado_por_nombre}</p>
                )}
              </span>
              {busyId === item.item_id && <Loader2 className="size-4 animate-spin shrink-0" />}
            </button>
          ))}

          {items.length === 0 && (
            <p className="text-sm text-text-muted text-center py-8">No hay actividades configuradas.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function CalendarioNotificaciones() {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mesIndex0, setMesIndex0] = useState(hoy.getMonth());
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(null);

  const mesStr = String(mesIndex0 + 1).padStart(2, '0');
  const { data: eventos, loading } = useApi<EventoCalendario[]>(
    () => api.get(`/calendario/eventos?mes=${anio}-${mesStr}`),
    { immediate: true }
  );

  const eventosPorDia = new Map<string, EventoCalendario[]>();
  for (const e of eventos ?? []) {
    const arr = eventosPorDia.get(e.fecha) ?? [];
    arr.push(e);
    eventosPorDia.set(e.fecha, arr);
  }

  function cambiarMes(delta: number) {
    let nuevoMes = mesIndex0 + delta;
    let nuevoAnio = anio;
    if (nuevoMes < 0) { nuevoMes = 11; nuevoAnio -= 1; }
    if (nuevoMes > 11) { nuevoMes = 0; nuevoAnio += 1; }
    setMesIndex0(nuevoMes);
    setAnio(nuevoAnio);
    setDiaSeleccionado(null);
  }

  const totalDias = diasDelMes(anio, mesIndex0 + 1);
  const offset = primerDiaSemana(anio, mesIndex0);
  const celdas: (number | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: totalDias }, (_, i) => i + 1),
  ];
  while (celdas.length % 7 !== 0) celdas.push(null);

  const hoyISO = hoy.toISOString().slice(0, 10);
  const eventosDelDiaSeleccionado = diaSeleccionado ? eventosPorDia.get(diaSeleccionado) ?? [] : [];

  return (
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-4">
              <button onClick={() => cambiarMes(-1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
                <ChevronLeft className="size-5" />
              </button>
              <p className="text-base font-semibold text-text-primary">
                {MESES[mesIndex0]} {anio}
              </p>
              <button onClick={() => cambiarMes(1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
                <ChevronRight className="size-5" />
              </button>
            </div>

            {loading ? (
              <div className="flex justify-center py-16">
                <Loader2 className="size-6 text-accent animate-spin" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-7 gap-1 mb-1">
                  {DIAS_SEMANA.map((d) => (
                    <div key={d} className="text-center text-[11px] font-semibold text-text-muted uppercase py-1">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {celdas.map((dia, i) => {
                    if (dia === null) return <div key={i} className="aspect-square" />;
                    const fechaISO = `${anio}-${mesStr}-${String(dia).padStart(2, '0')}`;
                    const eventosDia = eventosPorDia.get(fechaISO) ?? [];
                    const esHoy = fechaISO === hoyISO;
                    const seleccionado = fechaISO === diaSeleccionado;

                    return (
                      <button
                        key={i}
                        onClick={() => setDiaSeleccionado(fechaISO)}
                        className={cn(
                          'aspect-square rounded-lg border-2 p-1 flex flex-col items-center justify-center gap-1 transition-colors relative',
                          esHoy && 'bg-accent border-accent',
                          !esHoy && seleccionado && 'border-accent bg-accent/15',
                          !esHoy && !seleccionado && 'border-border-color hover:border-accent/50 hover:bg-bg-elevated'
                        )}
                      >
                        <span className={cn(
                          'text-sm font-semibold',
                          esHoy ? 'text-text-inverse' : seleccionado ? 'text-accent' : 'text-text-primary'
                        )}>
                          {dia}
                        </span>
                        {eventosDia.length > 0 && (
                          <div className="flex gap-1 items-center">
                            {eventosDia.slice(0, 3).map((e, j) => (
                              <span
                                key={j}
                                className={cn(
                                  'size-2 rounded-full',
                                  esHoy ? 'bg-text-inverse' : TIPO_CONFIG[e.tipo].bg
                                )}
                              />
                            ))}
                            {eventosDia.length > 3 && (
                              <span className={cn('text-[9px] font-bold', esHoy ? 'text-text-inverse' : 'text-text-muted')}>
                                +{eventosDia.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-border-color">
              {Object.entries(TIPO_CONFIG).map(([tipo, cfg]) => (
                <span key={tipo} className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <span className={cn('size-2 rounded-full', cfg.bg)} />
                  {cfg.label}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
              <CalendarDays className="size-4 text-accent" />
              {diaSeleccionado
                ? new Date(diaSeleccionado + 'T00:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })
                : 'Selecciona un día'}
            </p>

            {!diaSeleccionado && (
              <p className="text-xs text-text-muted">Toca un día del calendario para ver sus eventos.</p>
            )}

            {diaSeleccionado && eventosDelDiaSeleccionado.length === 0 && (
              <p className="text-xs text-text-muted">Sin eventos ese día.</p>
            )}

            <div className="space-y-2">
              {eventosDelDiaSeleccionado.map((e) => {
                const cfg = TIPO_CONFIG[e.tipo];
                const Icon = cfg.icon;
                return (
                  <div
                    key={`${e.tipo}-${e.id}`}
                    className={cn('flex items-start gap-2.5 p-2.5 rounded-lg border-l-4', cfg.bg + '/10', cfg.border)}
                  >
                    <div className={cn('size-8 rounded-md flex items-center justify-center shrink-0', cfg.bg)}>
                      <Icon className="size-4 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary">{e.titulo}</p>
                      <p className={cn('text-xs font-medium mt-0.5', cfg.color)}>
                        {cfg.label}
                        {e.monto != null && ` · S/ ${Number(e.monto).toFixed(2)}`}
                        {e.tipo === 'incumplimiento' && (e.resuelto ? ' · Resuelto' : ' · Pendiente')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
  );
}

// ----------------------------------------------------------------------------
// Resumen del personal — junta recepción, limpieza y lavandería en un
// vistazo, cada uno con enlace directo a su pantalla de detalle.
// ----------------------------------------------------------------------------

interface ProgresoTurno {
  turno_id: number;
  turno_nombre: string;
  total: number;
  hechos: number;
}

interface ResumenPersonalData {
  recepcion: ProgresoTurno[];
  limpieza: ProgresoTurno[];
  lavanderia: ProgresoTurno[];
}

function ResumenPersonal() {
  const { data, loading } = useApi<ResumenPersonalData>(() => api.get('/calendario/resumen-personal'));

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <GrupoPersonal
        titulo="Recepción"
        turnos={data?.recepcion ?? []}
        enlace="/recepcion-checklist"
      />
      <GrupoPersonal
        titulo="Limpieza"
        turnos={data?.limpieza ?? []}
        enlace="/personal"
      />
      <GrupoPersonal
        titulo="Lavandería"
        turnos={data?.lavanderia ?? []}
        enlace="/lavanderia"
      />
    </div>
  );
}

const ROL_DESTINO_LABEL: Record<RolDestinoComunicado, string> = {
  admin: 'Admin',
  todos: 'Todos',
  recepcionista: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

function ComunicadosAdmin() {
  const { data, loading, refetch } = useApi<Comunicado[]>(() => api.get('/comunicados'));
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Comunicado | null>(null);

  async function cancelar(c: Comunicado) {
    if (!confirm(`¿Cancelar el comunicado "${c.titulo}"?`)) return;
    try {
      await api.delete(`/comunicados/${c.id}`);
      toast.success('Comunicado cancelado');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cancelar');
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  const comunicados = data ?? [];
  const ahora = new Date();

  function estadoDe(c: Comunicado): { label: string; tone: string } {
    if (!c.activo) return { label: 'Cancelado', tone: 'bg-danger/15 text-danger' };
    if (new Date(c.fecha_desde) > ahora) return { label: 'Programado', tone: 'bg-info/15 text-info' };
    if (c.fecha_hasta && new Date(c.fecha_hasta) < ahora) return { label: 'Expirado', tone: 'bg-text-muted/15 text-text-muted' };
    return { label: 'Activo', tone: 'bg-success/15 text-success' };
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => { setEditando(null); setModalAbierto(true); }}>
          <Plus className="size-4" />
          Nuevo comunicado
        </Button>
      </div>

      <div className="grid gap-3">
        {comunicados.map((c) => {
          const estado = estadoDe(c);
          return (
            <Card key={c.id}>
              <CardContent className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <p className="text-sm font-semibold text-text-primary">{c.titulo}</p>
                    <span className={cn('text-[11px] font-medium px-2 py-0.5 rounded-full', estado.tone)}>
                      {estado.label}
                    </span>
                  </div>
                  <p className="text-sm text-text-secondary whitespace-pre-wrap">{c.mensaje}</p>
                  <div className="flex items-center gap-2 flex-wrap mt-2 text-xs text-text-muted">
                    <span>Desde {new Date(c.fecha_desde).toLocaleString('es-PE')}</span>
                    {c.fecha_hasta && <span>· Hasta {new Date(c.fecha_hasta).toLocaleString('es-PE')}</span>}
                    <span>· Para: {c.roles.map((r) => ROL_DESTINO_LABEL[r]).join(', ')}</span>
                  </div>
                </div>
                {c.activo === 1 && (
                  <div className="flex gap-1 shrink-0">
                    <button
                      onClick={() => { setEditando(c); setModalAbierto(true); }}
                      className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-accent"
                      title="Editar"
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      onClick={() => cancelar(c)}
                      className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-danger"
                      title="Cancelar"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}

        {comunicados.length === 0 && (
          <p className="text-sm text-text-muted text-center py-8">No hay comunicados creados todavía.</p>
        )}
      </div>

      {modalAbierto && (
        <ComunicadoFormModal
          comunicado={editando}
          onClose={() => setModalAbierto(false)}
          onGuardado={refetch}
        />
      )}
    </div>
  );
}

function GrupoPersonal({ titulo, turnos, enlace }: { titulo: string; turnos: ProgresoTurno[]; enlace: string }) {
  const totalHechos = turnos.reduce((s, t) => s + t.hechos, 0);
  const totalGeneral = turnos.reduce((s, t) => s + t.total, 0);
  const pct = totalGeneral > 0 ? Math.min(100, (totalHechos / totalGeneral) * 100) : 0;
  const completo = totalGeneral > 0 && totalHechos >= totalGeneral;

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-text-primary">{titulo}</p>
          <Link to={enlace} className="text-text-muted hover:text-accent transition-colors" title="Ver detalle">
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        <div className="flex items-baseline gap-2 mb-1">
          <span className={cn('text-2xl font-bold tabular-nums', completo ? 'text-success' : 'text-text-primary')}>
            {totalHechos}
          </span>
          <span className="text-sm text-text-muted">/ {totalGeneral} hoy</span>
        </div>
        <div className="h-1.5 rounded-full bg-bg-elevated overflow-hidden mb-3">
          <div
            className={cn('h-full rounded-full transition-all', completo ? 'bg-success' : 'bg-accent')}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="space-y-1.5">
          {turnos.map((t) => (
            <div key={t.turno_id} className="flex items-center justify-between text-xs">
              <span className="text-text-secondary">{t.turno_nombre}</span>
              <span className={cn('font-medium tabular-nums', t.hechos >= t.total && t.total > 0 ? 'text-success' : 'text-text-muted')}>
                {t.hechos}/{t.total}
              </span>
            </div>
          ))}
          {turnos.length === 0 && (
            <p className="text-xs text-text-muted">Sin turnos configurados.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
