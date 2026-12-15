// ============================================================================
// AdministracionGeneral.tsx — Calendario de notificaciones
// UBICACIÓN: frontend/src/pages/AdministracionGeneral.tsx
// ============================================================================

import { useState } from 'react';
import { CreditCard, ShoppingBag, AlertOctagon, ChevronLeft, ChevronRight, Loader2, CalendarDays, CheckSquare, Check, ListTodo, Users2, ExternalLink, Megaphone, Plus, Pencil, Trash2, Wallet, History, X, Download, CalendarClock, Mail, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { ComunicadoFormModal } from '../components/dashboard/ComunicadoFormModal';
import { AgendaFormModal, type FechaAgenda } from '../components/dashboard/AgendaFormModal';
import { ReporteOtrasAreas } from '../components/dashboard/ReporteOtrasAreas';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';
import type { Comunicado, RolDestinoComunicado, EmpleadoPago, UnidadFrecuenciaPago, TipoPagoTrabajador, PagoTrabajadorRegistro } from '../types';
import { confirmar } from '../components/dialogs/ConfirmDialog';

interface EventoCalendario {
  id: number;
  tipo: 'pago' | 'compra' | 'incumplimiento' | 'evento';
  fecha: string;
  titulo: string;
  monto: number | null;
  resuelto: 0 | 1 | null;
  /** Solo en las fechas que programa el administrador (tipo 'evento') */
  hora?: string | null;
  nota?: string | null;
  avisar_dias?: number | null;
}

const TIPO_CONFIG = {
  pago: { icon: CreditCard, color: 'text-info', bg: 'bg-info', tinte: 'bg-info/10', border: 'border-info', label: 'Pago' },
  compra: { icon: ShoppingBag, color: 'text-warning', bg: 'bg-warning', tinte: 'bg-warning/10', border: 'border-warning', label: 'Compra' },
  incumplimiento: { icon: AlertOctagon, color: 'text-danger', bg: 'bg-danger', tinte: 'bg-danger/10', border: 'border-danger', label: 'Incumplimiento' },
  evento: { icon: CalendarClock, color: 'text-violet-600 dark:text-violet-300', bg: 'bg-violet-500', tinte: 'bg-violet-500/10', border: 'border-violet-500', label: 'Mi fecha' },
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
  const [tab, setTab] = useState<'calendario' | 'actividades' | 'personal' | 'comunicados' | 'pagos'>('calendario');

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Administración General" description="Calendario de notificaciones y actividades diarias" />

      <div className="p-4 md:p-6">
        <div className="flex gap-1 mb-5 border-b border-border-color overflow-x-auto">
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
          <TabButton active={tab === 'pagos'} onClick={() => setTab('pagos')} icon={Wallet}>
            Pagos de trabajadores
          </TabButton>
        </div>

        {tab === 'calendario' && <CalendarioNotificaciones />}
        {tab === 'actividades' && (
          <div className="space-y-4">
            <ChecklistAdmin />
            <ReporteOtrasAreas />
          </div>
        )}
        {tab === 'personal' && <ResumenPersonal />}
        {tab === 'comunicados' && <ComunicadosAdmin />}
        {tab === 'pagos' && <PagosTrabajadoresAdmin />}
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
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0',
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

        <div className="grid grid-cols-1 gap-2">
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
  const { data: eventos, loading, refetch } = useApi<EventoCalendario[]>(
    () => api.get(`/calendario/eventos?mes=${anio}-${mesStr}`),
    { immediate: true, deps: [anio, mesStr] }
  );
  // null = cerrado · 'nueva' = fecha nueva · con datos = editar
  const [formAgenda, setFormAgenda] = useState<'nueva' | FechaAgenda | null>(null);

  async function marcarHecha(e: EventoCalendario) {
    try {
      await api.put(`/calendario/agenda/${e.id}`, { hecho: !e.resuelto });
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo actualizar');
    }
  }

  async function borrarFecha(e: EventoCalendario) {
    if (!(await confirmar(`¿Borrar "${e.titulo}" de tu calendario?`))) return;
    try {
      await api.delete(`/calendario/agenda/${e.id}`);
      toast.success('Fecha borrada');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo borrar');
    }
  }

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

  const hoyISO = formatFechaLocal(hoy);
  const eventosDelDiaSeleccionado = diaSeleccionado ? eventosPorDia.get(diaSeleccionado) ?? [] : [];

  return (
    <>
    <div className="grid lg:grid-cols-[1fr_320px] gap-6">
      <Card>
          <CardContent className="p-4">
            <div className="flex justify-end mb-3">
              <Button size="sm" onClick={() => setFormAgenda('nueva')}>
                <Plus className="size-4" />
                Nueva fecha
              </Button>
            </div>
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

        <div className="space-y-4 content-start">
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
            {diaSeleccionado && (
              <button
                type="button"
                onClick={() => setFormAgenda('nueva')}
                className="mb-3 w-full flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-violet-500/50 py-2 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/10"
              >
                <Plus className="size-3.5" />
                Agregar una fecha este día
              </button>
            )}

            <div className="space-y-2">
              {eventosDelDiaSeleccionado.map((e) => {
                const cfg = TIPO_CONFIG[e.tipo];
                const Icon = cfg.icon;
                return (
                  <div
                    key={`${e.tipo}-${e.id}`}
                    className={cn('flex items-start gap-2.5 p-2.5 rounded-lg border-l-4', cfg.tinte, cfg.border)}
                  >
                    <div className={cn('size-8 rounded-md flex items-center justify-center shrink-0', cfg.bg)}>
                      <Icon className="size-4 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm font-semibold text-text-primary', e.tipo === 'evento' && e.resuelto ? 'line-through opacity-60' : '')}>{e.titulo}</p>
                      <p className={cn('text-xs font-medium mt-0.5', cfg.color)}>
                        {cfg.label}
                        {e.hora && ` · ${e.hora}`}
                        {e.monto != null && ` · S/ ${Number(e.monto).toFixed(2)}`}
                        {e.tipo === 'incumplimiento' && (e.resuelto ? ' · Resuelto' : ' · Pendiente')}
                        {e.tipo === 'evento' && e.resuelto ? ' · Hecho' : ''}
                      </p>
                      {e.tipo === 'evento' && e.nota && <p className="text-xs text-text-secondary mt-0.5">{e.nota}</p>}
                      {e.tipo === 'evento' && (
                        <div className="flex items-center gap-1 mt-1.5 -ml-1">
                          <button type="button" onClick={() => marcarHecha(e)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-text-secondary hover:bg-bg-elevated hover:text-success">
                            <Check className="size-3.5" />{e.resuelto ? 'Reabrir' : 'Hecho'}
                          </button>
                          <button type="button" onClick={() => setFormAgenda({ id: e.id, titulo: e.titulo, fecha: e.fecha, hora: e.hora, nota: e.nota, avisar_dias: e.avisar_dias })} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-text-secondary hover:bg-bg-elevated hover:text-accent">
                            <Pencil className="size-3.5" />Editar
                          </button>
                          <button type="button" onClick={() => borrarFecha(e)} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-text-secondary hover:bg-bg-elevated hover:text-danger">
                            <Trash2 className="size-3.5" />Borrar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <AvisosPorCorreo />
        </div>
      </div>

      {formAgenda && (
        <AgendaFormModal
          editar={formAgenda === 'nueva' ? null : formAgenda}
          fechaInicial={formAgenda === 'nueva' ? diaSeleccionado ?? undefined : undefined}
          onClose={() => setFormAgenda(null)}
          onGuardado={refetch}
        />
      )}
    </>
  );
}

function AvisosPorCorreo() {
  const { data } = useApi<{ correo_configurado: boolean; destinos: string[] }>(() => api.get('/calendario/avisos/estado'));
  const [enviando, setEnviando] = useState(false);

  async function probar() {
    setEnviando(true);
    try {
      const r = await api.post<{ enviado: boolean; motivo?: string; pagos: number; eventos: number }>('/calendario/avisos/enviar', {});
      if (r.enviado) toast.success(`Correo enviado (${r.pagos} pago${r.pagos === 1 ? '' : 's'} y ${r.eventos} fecha${r.eventos === 1 ? '' : 's'} pendientes)`);
      else if (r.motivo === 'correo_no_configurado') toast.error('El servidor todavía no tiene el correo configurado');
      else if (r.motivo === 'sin_destinatarios') toast.error('Ningún administrador tiene correo registrado (se agrega en Cuentas de Usuario)');
      else toast.error('No se pudo enviar el correo. Revisa la configuración del servidor.');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo enviar');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-2">
          <Mail className="size-4 text-accent" />
          Avisos por correo
        </p>
        {data && !data.correo_configurado && (
          <p className="text-xs text-warning mb-2">El servidor todavía no tiene el correo configurado: los avisos no saldrán hasta entonces.</p>
        )}
        <p className="text-xs text-text-secondary mb-3">
          Cada mañana recibes un solo resumen con los <strong>pagos</strong> por vencer o atrasados y tus <strong>fechas</strong> programadas.
          {data && data.destinos.length > 0 ? <> Llega a: {data.destinos.join(', ')}.</> : <> Aún no hay un correo de administrador registrado.</>}
        </p>
        <Button size="sm" variant="outline" onClick={probar} isLoading={enviando}>
          <Send className="size-3.5" />
          Enviarme un correo ahora
        </Button>
      </CardContent>
    </Card>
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
    if (!(await confirmar(`¿Cancelar el comunicado "${c.titulo}"?`))) return;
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

      <div className="grid grid-cols-1 gap-3">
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

// ----------------------------------------------------------------------------
// TAB — Pagos de trabajadores
// ----------------------------------------------------------------------------

interface PresetFrecuencia {
  label: string;
  unidad: UnidadFrecuenciaPago;
  intervalo: number | null;
}

const PRESETS_FRECUENCIA: PresetFrecuencia[] = [
  { label: 'Por horas', unidad: 'horas', intervalo: null },
  { label: 'Diario', unidad: 'dias', intervalo: 1 },
  { label: 'Semanal', unidad: 'dias', intervalo: 7 },
  { label: 'Quincenal', unidad: 'dias', intervalo: 15 },
  { label: 'Mensual', unidad: 'meses', intervalo: 1 },
  { label: 'Trimestral', unidad: 'meses', intervalo: 3 },
  { label: 'Semestral', unidad: 'meses', intervalo: 6 },
  { label: 'Anual', unidad: 'meses', intervalo: 12 },
];

function labelFrecuencia(unidad: UnidadFrecuenciaPago, intervalo: number | null): string {
  if (unidad === 'horas') return 'Por horas (sin fecha fija)';
  const preset = PRESETS_FRECUENCIA.find((p) => p.unidad === unidad && p.intervalo === intervalo);
  if (preset) return preset.label;
  return unidad === 'dias' ? `Cada ${intervalo} días` : `Cada ${intervalo} meses`;
}

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ultimoDiaMes(anio: number, mes0: number): number {
  return new Date(anio, mes0 + 1, 0).getDate();
}

// Próximo pago = último pago regular + (unidad × intervalo). Si nunca se
// pagó, se considera pendiente desde hoy (no hay una fecha ancla artificial).
// Los empleados "por horas" no tienen fecha fija: cada pago es ad-hoc.
function proximaFechaPago(unidad: UnidadFrecuenciaPago, intervalo: number | null, ultimoPagoISO: string | null): string | null {
  if (unidad === 'horas' || !intervalo) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  if (!ultimoPagoISO) return toISODate(hoy);

  const base = new Date(ultimoPagoISO + 'T00:00:00');
  if (unidad === 'dias') {
    const next = new Date(base);
    next.setDate(next.getDate() + intervalo);
    return toISODate(next);
  }
  let anio = base.getFullYear();
  let mes0 = base.getMonth() + intervalo;
  anio += Math.floor(mes0 / 12);
  mes0 = ((mes0 % 12) + 12) % 12;
  const dia = Math.min(base.getDate(), ultimoDiaMes(anio, mes0));
  return toISODate(new Date(anio, mes0, dia));
}

function diasHastaFecha(fechaISO: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const fecha = new Date(fechaISO + 'T00:00:00');
  return Math.round((fecha.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
}

function formatFechaCorta(fechaISO: string): string {
  return new Date(fechaISO + 'T00:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function PagosTrabajadoresAdmin() {
  const { data, loading, refetch } = useApi<EmpleadoPago[]>(() => api.get('/pagos-trabajadores'));
  const [configEmpleado, setConfigEmpleado] = useState<EmpleadoPago | null>(null);
  const [pagoEmpleado, setPagoEmpleado] = useState<EmpleadoPago | null>(null);
  const [historialEmpleado, setHistorialEmpleado] = useState<EmpleadoPago | null>(null);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  const empleados = data ?? [];

  function exportarPDF() {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const ahora = new Date().toLocaleString('es-PE');
    doc.setFillColor(20, 30, 50);
    doc.rect(0, 0, 210, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('PAGOS A TRABAJADORES', 14, 15);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generado: ${ahora}`, 14, 22);

    autoTable(doc, {
      startY: 32,
      head: [['Trabajador', 'Rol', 'Frecuencia', 'Último pago', 'Monto', 'Próximo pago']],
      body: empleados.map((e) => {
        const sinConfigurar = !e.unidad;
        const proxima = !sinConfigurar ? proximaFechaPago(e.unidad!, e.intervalo, e.ultimo_pago_fecha) : null;
        return [
          e.nombre,
          e.rol,
          !sinConfigurar ? labelFrecuencia(e.unidad!, e.intervalo) : 'Sin configurar',
          e.ultimo_pago_fecha ? formatFechaCorta(e.ultimo_pago_fecha) : '—',
          e.ultimo_pago_monto != null ? `S/ ${Number(e.ultimo_pago_monto).toFixed(2)}` : '—',
          proxima ? formatFechaCorta(proxima) : '—',
        ];
      }),
      theme: 'striped',
      headStyles: { fillColor: [20, 30, 50], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });

    doc.save(`pagos_trabajadores_${toISODate(new Date())}.pdf`);
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={exportarPDF} disabled={empleados.length === 0}>
          <Download className="size-3.5" />
          Descargar reporte
        </Button>
      </div>

      {empleados.map((e) => {
        const sinConfigurar = !e.unidad;
        const proxima = !sinConfigurar ? proximaFechaPago(e.unidad!, e.intervalo, e.ultimo_pago_fecha) : null;
        const dias = proxima ? diasHastaFecha(proxima) : null;
        const vencido = dias !== null && dias < 0;
        return (
          <Card key={e.usuario_id} className={cn(vencido && 'border-l-4 border-danger')}>
            <CardContent className="p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-text-primary">{e.nombre}</p>
                <p className="text-xs text-text-muted capitalize">
                  {e.rol}
                  {!sinConfigurar ? ` · ${labelFrecuencia(e.unidad!, e.intervalo!)}` : ' · Sin frecuencia configurada'}
                  {e.ultimo_pago_fecha &&
                    ` · Último pago: ${formatFechaCorta(e.ultimo_pago_fecha)} (S/ ${Number(e.ultimo_pago_monto).toFixed(2)})`}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!sinConfigurar && proxima && (
                  <span
                    className={cn(
                      'text-xs font-medium px-2.5 py-1 rounded-full whitespace-nowrap',
                      vencido ? 'bg-danger/15 text-danger' : 'bg-info/15 text-info'
                    )}
                  >
                    {vencido ? `Vencido hace ${Math.abs(dias!)} d.` : `Próximo: ${formatFechaCorta(proxima)}`}
                  </span>
                )}

                <button
                  onClick={() => setConfigEmpleado(e)}
                  className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-accent"
                  title="Configurar frecuencia"
                >
                  <Pencil className="size-4" />
                </button>

                <Button size="sm" onClick={() => setPagoEmpleado(e)}>
                  <Check className="size-3.5" />
                  Registrar pago
                </Button>

                <button
                  onClick={() => setHistorialEmpleado(e)}
                  className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-accent"
                  title="Ver historial"
                >
                  <History className="size-4" />
                </button>
              </div>
            </CardContent>
          </Card>
        );
      })}

      {empleados.length === 0 && (
        <p className="text-sm text-text-muted text-center py-8">No hay empleados activos.</p>
      )}

      {configEmpleado && (
        <ModalConfigurarFrecuencia
          empleado={configEmpleado}
          onClose={() => setConfigEmpleado(null)}
          onGuardado={refetch}
        />
      )}
      {pagoEmpleado && (
        <ModalRegistrarPagoTrabajador
          empleado={pagoEmpleado}
          onClose={() => setPagoEmpleado(null)}
          onGuardado={refetch}
        />
      )}
      {historialEmpleado && (
        <ModalHistorialPagos empleado={historialEmpleado} onClose={() => setHistorialEmpleado(null)} onCambio={refetch} />
      )}
    </div>
  );
}

function ModalConfigurarFrecuencia({
  empleado,
  onClose,
  onGuardado,
}: {
  empleado: EmpleadoPago;
  onClose: () => void;
  onGuardado: () => void;
}) {
  const [unidad, setUnidad] = useState<UnidadFrecuenciaPago>(empleado.unidad ?? 'meses');
  const [intervalo, setIntervalo] = useState<number>(empleado.intervalo ?? 1);
  const [busy, setBusy] = useState(false);

  async function guardar() {
    if (unidad !== 'horas' && (!intervalo || intervalo < 1)) {
      toast.error('Ingresa un intervalo válido');
      return;
    }
    setBusy(true);
    try {
      await api.put(`/pagos-trabajadores/config/${empleado.usuario_id}`, {
        unidad,
        intervalo: unidad === 'horas' ? null : intervalo,
      });
      toast.success('Frecuencia de pago actualizada');
      onGuardado();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-4">
            <h3 className="text-base font-semibold text-text-primary">Frecuencia de pago — {empleado.nombre}</h3>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary">
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 mb-4">
            <div>
              <Label>Opciones rápidas</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1">
                {PRESETS_FRECUENCIA.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setUnidad(p.unidad);
                      if (p.intervalo != null) setIntervalo(p.intervalo);
                    }}
                    className={cn(
                      'py-2 rounded-md border text-sm font-medium transition-colors',
                      unidad === p.unidad && (p.unidad === 'horas' || intervalo === p.intervalo)
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-border-color text-text-secondary hover:border-accent/50'
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {unidad === 'horas' && (
                <p className="text-xs text-text-muted mt-1">
                  Sin fecha fija de pago. Los pagos se registran de forma manual cada vez (ej. reemplazos por turno).
                </p>
              )}
            </div>

            {unidad !== 'horas' && (
              <div>
                <Label>Personalizado</Label>
                <div className="grid grid-cols-2 gap-2 mt-1">
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={intervalo}
                    onChange={(e) => setIntervalo(Number(e.target.value))}
                    placeholder="Cada..."
                  />
                  <select
                    value={unidad}
                    onChange={(e) => setUnidad(e.target.value as UnidadFrecuenciaPago)}
                    className="px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                  >
                    <option value="dias">Días</option>
                    <option value="meses">Meses</option>
                  </select>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  Ej. cada 10 días o cada 4 meses, para casos que no calcen en las opciones rápidas.
                </p>
              </div>
            )}
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={guardar} isLoading={busy}>
              <Check className="size-4" />
              Guardar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModalRegistrarPagoTrabajador({
  empleado,
  onClose,
  onGuardado,
}: {
  empleado: EmpleadoPago;
  onClose: () => void;
  onGuardado: () => void;
}) {
  const [tipo, setTipo] = useState<TipoPagoTrabajador>(empleado.unidad === 'horas' ? 'horas' : 'regular');
  const [monto, setMonto] = useState('');
  const [horas, setHoras] = useState('');
  const [dias, setDias] = useState('1');
  const [notas, setNotas] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirmar() {
    const n = Number(monto);
    if (!monto.trim() || Number.isNaN(n) || n <= 0) {
      toast.error('Ingresa un monto válido');
      return;
    }
    setBusy(true);
    try {
      await api.post('/pagos-trabajadores/registrar', {
        usuario_id: empleado.usuario_id,
        tipo,
        monto_pagado: n,
        horas_trabajadas: tipo === 'horas' && horas.trim() ? Number(horas) : null,
        dias_trabajados: tipo === 'dia' ? (Number(dias) > 0 ? Number(dias) : 1) : null,
        notas: notas.trim() || null,
      });
      toast.success(`Pago registrado para ${empleado.nombre}`);
      onGuardado();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo registrar el pago');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-4">
            <h3 className="text-base font-semibold text-text-primary">Registrar pago — {empleado.nombre}</h3>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary">
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 mb-4">
            <div>
              <Label>Tipo de pago</Label>
              <div className="grid grid-cols-3 gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setTipo('regular')}
                  className={cn(
                    'py-2 rounded-md border text-sm font-medium transition-colors',
                    tipo === 'regular'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border-color text-text-secondary hover:border-accent/50'
                  )}
                >
                  Pago regular
                </button>
                <button
                  type="button"
                  onClick={() => setTipo('horas')}
                  className={cn(
                    'py-2 rounded-md border text-sm font-medium transition-colors',
                    tipo === 'horas'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border-color text-text-secondary hover:border-accent/50'
                  )}
                >
                  Por horas (reemplazo)
                </button>
                <button
                  type="button"
                  onClick={() => setTipo('dia')}
                  className={cn(
                    'py-2 rounded-md border text-sm font-medium transition-colors',
                    tipo === 'dia'
                      ? 'border-accent bg-accent/10 text-accent'
                      : 'border-border-color text-text-secondary hover:border-accent/50'
                  )}
                >
                  Por día (jornal)
                </button>
              </div>
            </div>

            {tipo === 'dia' && (
              <div>
                <Label htmlFor="pago-dias">¿Cuántos días cubre este pago?</Label>
                <Input id="pago-dias" type="number" min={1} step="0.5" value={dias} onChange={(e) => setDias(e.target.value)} placeholder="Ej. 1" className="mt-1" />
              </div>
            )}

            {tipo === 'horas' && (
              <div>
                <Label htmlFor="pago-horas">Cantidad de horas (referencial)</Label>
                <Input
                  id="pago-horas"
                  type="number"
                  min={0}
                  step="0.5"
                  value={horas}
                  onChange={(e) => setHoras(e.target.value)}
                  placeholder="Ej. 4"
                  className="mt-1"
                />
              </div>
            )}

            <div>
              <Label htmlFor="pago-monto">Monto pagado (S/)</Label>
              <Input
                id="pago-monto"
                type="number"
                min={0}
                step="0.01"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="Ej. 1500.00"
                className="mt-1"
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="pago-notas">Notas (opcional)</Label>
              <Input
                id="pago-notas"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Ej. Cubrió turno de Fanny"
                className="mt-1"
              />
            </div>
            <p className="text-xs text-text-muted">Se registrará con la fecha de hoy.</p>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={confirmar} isLoading={busy}>
              <Check className="size-4" />
              Registrar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ModalHistorialPagos({
  empleado,
  onClose,
  onCambio,
}: {
  empleado: EmpleadoPago;
  onClose: () => void;
  onCambio: () => void;
}) {
  const { data, loading, refetch } = useApi<PagoTrabajadorRegistro[]>(() =>
    api.get(`/pagos-trabajadores/historial/${empleado.usuario_id}`)
  );

  async function eliminar(id: number) {
    if (!(await confirmar('¿Eliminar este registro de pago? Esta acción no se puede deshacer.'))) return;
    try {
      await api.delete(`/pagos-trabajadores/registrar/${id}`);
      toast.success('Registro eliminado');
      refetch();
      onCambio();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar');
    }
  }

  function exportarPDF() {
    const registros = data ?? [];
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const ahora = new Date().toLocaleString('es-PE');
    doc.setFillColor(20, 30, 50);
    doc.rect(0, 0, 210, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(`HISTORIAL DE PAGOS — ${empleado.nombre.toUpperCase()}`, 14, 15);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generado: ${ahora}`, 14, 22);

    autoTable(doc, {
      startY: 32,
      head: [['Fecha', 'Tipo', 'Monto', 'Horas', 'Registrado por', 'Notas']],
      body: registros.map((p) => [
        formatFechaCorta(p.fecha_pago),
        p.tipo === 'horas' ? 'Por horas' : p.tipo === 'dia' ? 'Por día' : 'Regular',
        `S/ ${Number(p.monto_pagado).toFixed(2)}`,
        p.horas_trabajadas ? `${p.horas_trabajadas}h` : p.dias_trabajados ? `${p.dias_trabajados} día(s)` : '—',
        p.registrado_por_nombre,
        p.notas || '—',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [20, 30, 50], fontSize: 8 },
      bodyStyles: { fontSize: 8 },
      margin: { left: 14, right: 14 },
    });

    doc.save(`historial_pagos_${empleado.nombre.replace(/\s+/g, '_')}_${toISODate(new Date())}.pdf`);
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-lg max-h-[80vh] flex flex-col">
        <CardContent className="p-5 flex flex-col min-h-0">
          <div className="flex items-start justify-between mb-4 shrink-0">
            <h3 className="text-base font-semibold text-text-primary">Historial de pagos — {empleado.nombre}</h3>
            <div className="flex items-center gap-1">
              <button
                onClick={exportarPDF}
                disabled={(data ?? []).length === 0}
                className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-accent disabled:opacity-40 disabled:hover:bg-transparent"
                title="Descargar reporte PDF"
              >
                <Download className="size-4" />
              </button>
              <button onClick={onClose} className="text-text-muted hover:text-text-primary">
                <X className="size-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto grid gap-2">
            {loading && (
              <div className="flex justify-center py-8">
                <Loader2 className="size-5 text-accent animate-spin" />
              </div>
            )}

            {!loading &&
              (data ?? []).map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-3 py-2 border-b border-border-color last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary flex items-center gap-1.5 flex-wrap">
                      {formatFechaCorta(p.fecha_pago)} · S/ {Number(p.monto_pagado).toFixed(2)}
                      {p.tipo === 'horas' && (
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-warning/15 text-warning">
                          Por horas{p.horas_trabajadas ? ` (${p.horas_trabajadas}h)` : ''}
                        </span>
                      )}
                      {p.tipo === 'dia' && (
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-full bg-info/15 text-info">
                          Por día{p.dias_trabajados ? ` (${p.dias_trabajados})` : ''}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-text-muted truncate">
                      Registrado por {p.registrado_por_nombre}
                      {p.notas ? ` · ${p.notas}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => eliminar(p.id)}
                    className="p-2 rounded-md hover:bg-bg-elevated text-text-muted hover:text-danger shrink-0"
                    title="Eliminar"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}

            {!loading && (data ?? []).length === 0 && (
              <p className="text-sm text-text-muted text-center py-8">Sin pagos registrados todavía.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
