// ============================================================================
// ReportesPersonal.tsx — Reporte de rendimiento del personal
// UBICACIÓN: frontend/src/pages/ReportesPersonal.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Users2, Loader2, Download, ChevronLeft, ChevronRight, LogIn,
  Sparkles, Clock, CheckCircle2, XCircle, AlertTriangle, Filter, History,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { cn } from '../lib/cn';
import { hoyLocal, formatFechaLocal } from '../lib/fecha';

interface SesionDetalle {
  usuario_id: number;
  nombre: string;
  area: 'recepcion' | 'limpieza' | 'lavanderia';
  turno_nombre: string;
  hora_login: string;
  hora_ultima_actividad: string;
  hora_inicio_turno: string;
  hora_fin_turno: string;
  monto_generado?: number;
  habitaciones_limpiadas?: number;
  checklist_hechos?: number;
  checklist_total?: number;
}

const AREA_LABEL: Record<string, string> = {
  recepcion: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

const AREA_COLOR: Record<string, string> = {
  recepcion: 'bg-info/10 text-info',
  limpieza: 'bg-warning/10 text-warning',
  lavanderia: 'bg-success/10 text-success',
};

function formatHora(fecha: string): string {
  return new Date(fecha).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

function indicadorPrincipal(s: SesionDetalle): { valor: string; label: string } {
  if (s.area === 'recepcion') {
    return { valor: `S/ ${(s.monto_generado ?? 0).toFixed(2)}`, label: 'Generado' };
  }
  if (s.area === 'limpieza') {
    return { valor: String(s.habitaciones_limpiadas ?? 0), label: 'Habitaciones' };
  }
  return { valor: `${s.checklist_hechos ?? 0}/${s.checklist_total ?? 0}`, label: 'Checklist' };
}

type Tab = 'sesiones' | 'historial_limpieza';

export default function ReportesPersonalPage() {
  const [tab, setTab] = useState<Tab>('sesiones');

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Reportes de Personal" description="Sesiones registradas, productividad y estados de habitación" />

      <div className="p-4 md:p-6">
        <div className="flex gap-1 mb-5 border-b border-border-color print:hidden">
          <TabButton active={tab === 'sesiones'} onClick={() => setTab('sesiones')} icon={Users2}>
            Sesiones del día
          </TabButton>
          <TabButton active={tab === 'historial_limpieza'} onClick={() => setTab('historial_limpieza')} icon={History}>
            Historial de limpieza
          </TabButton>
        </div>

        {tab === 'sesiones' ? <SesionesDelDiaTab /> : <HistorialLimpiezaTab />}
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
  icon: typeof Users2;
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

// ============================================================================
// TAB 1 — Sesiones del día (rendimiento por turno)
// ============================================================================

function SesionesDelDiaTab() {
  const [fecha, setFecha] = useState(hoyLocal());
  const { data, loading, error } = useApi<SesionDetalle[]>(
    () => api.get(`/reportes-personal/detalle?fecha=${fecha}`),
    { immediate: true, deps: [fecha] }
  );

  function cambiarDia(delta: number) {
    const d = new Date(fecha + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    setFecha(formatFechaLocal(d));
  }

  const sesiones = data ?? [];
  const maxMonto = Math.max(1, ...sesiones.filter((s) => s.area === 'recepcion').map((s) => s.monto_generado ?? 0));
  const maxHabs = Math.max(1, ...sesiones.filter((s) => s.area === 'limpieza').map((s) => s.habitaciones_limpiadas ?? 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2">
          <button onClick={() => cambiarDia(-1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
            <ChevronLeft className="size-5" />
          </button>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
          />
          <button onClick={() => cambiarDia(1)} className="p-1.5 rounded-md hover:bg-bg-elevated text-text-secondary">
            <ChevronRight className="size-5" />
          </button>
        </div>
        <Button size="sm" variant="outline" onClick={() => window.print()}>
          <Download className="size-4" />
          Descargar PDF
        </Button>
      </div>

      {loading && (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 text-accent animate-spin" />
        </div>
      )}

      {error && (
        <Card className="border-danger/30 bg-danger/5">
          <CardContent className="py-4 text-sm text-danger">{error}</CardContent>
        </Card>
      )}

      {!loading && !error && (
        <>
          <div className="hidden print:block mb-4">
            <h1 className="text-lg font-bold">Reporte de Rendimiento del Personal</h1>
            <p className="text-sm text-text-secondary">
              {new Date(fecha + 'T00:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-4 print:hidden">
            <Card>
              <CardContent className="p-4">
                <p className="text-sm font-semibold text-text-primary mb-3">Monto generado — Recepción</p>
                <div className="flex items-end justify-around gap-2 h-32">
                  {sesiones.filter((s) => s.area === 'recepcion').map((s) => (
                    <div key={s.usuario_id} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                      <span className="text-[11px] font-semibold text-text-primary">
                        S/{(s.monto_generado ?? 0).toFixed(0)}
                      </span>
                      <div
                        className="w-full max-w-10 rounded-t-md bg-info transition-all"
                        style={{ height: `${Math.max(((s.monto_generado ?? 0) / maxMonto) * 100, 3)}%` }}
                      />
                      <span className="text-[10px] text-text-muted text-center truncate w-full">{s.nombre.split(' ')[0]}</span>
                    </div>
                  ))}
                  {sesiones.filter((s) => s.area === 'recepcion').length === 0 && (
                    <p className="text-xs text-text-muted self-center">Sin sesiones de recepción hoy.</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm font-semibold text-text-primary mb-3">Habitaciones limpiadas — Limpieza</p>
                <div className="flex items-end justify-around gap-2 h-32">
                  {sesiones.filter((s) => s.area === 'limpieza').map((s) => (
                    <div key={s.usuario_id} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                      <span className="text-[11px] font-semibold text-text-primary">
                        {s.habitaciones_limpiadas ?? 0}
                      </span>
                      <div
                        className="w-full max-w-10 rounded-t-md bg-warning transition-all"
                        style={{ height: `${Math.max(((s.habitaciones_limpiadas ?? 0) / maxHabs) * 100, 3)}%` }}
                      />
                      <span className="text-[10px] text-text-muted text-center truncate w-full">{s.nombre.split(' ')[0]}</span>
                    </div>
                  ))}
                  {sesiones.filter((s) => s.area === 'limpieza').length === 0 && (
                    <p className="text-xs text-text-muted self-center">Sin sesiones de limpieza hoy.</p>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4">
                <p className="text-sm font-semibold text-text-primary mb-3">Checklist completado — Lavandería</p>
                <div className="flex items-end justify-around gap-2 h-32">
                  {sesiones.filter((s) => s.area === 'lavanderia').map((s) => {
                    const pct = (s.checklist_total ?? 0) > 0
                      ? ((s.checklist_hechos ?? 0) / (s.checklist_total ?? 1)) * 100
                      : 0;
                    return (
                      <div key={s.usuario_id} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                        <span className="text-[11px] font-semibold text-text-primary">
                          {s.checklist_hechos ?? 0}/{s.checklist_total ?? 0}
                        </span>
                        <div
                          className="w-full max-w-10 rounded-t-md bg-success transition-all"
                          style={{ height: `${Math.max(pct, 3)}%` }}
                        />
                        <span className="text-[10px] text-text-muted text-center truncate w-full">{s.nombre.split(' ')[0]}</span>
                      </div>
                    );
                  })}
                  {sesiones.filter((s) => s.area === 'lavanderia').length === 0 && (
                    <p className="text-xs text-text-muted self-center">Sin sesiones de lavandería hoy.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-4">
              <p className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2 print:hidden">
                <Users2 className="size-4 text-accent" />
                Sesiones registradas
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border-color text-left">
                      <th className="py-2 pr-3 font-medium text-text-secondary">Personal</th>
                      <th className="py-2 pr-3 font-medium text-text-secondary">Área</th>
                      <th className="py-2 pr-3 font-medium text-text-secondary">Turno</th>
                      <th className="py-2 pr-3 font-medium text-text-secondary">Ingresó</th>
                      <th className="py-2 pr-3 font-medium text-text-secondary">Última actividad</th>
                      <th className="py-2 pr-3 font-medium text-text-secondary">Rendimiento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sesiones.map((s) => {
                      const ind = indicadorPrincipal(s);
                      return (
                        <tr key={`${s.usuario_id}-${s.area}`} className="border-b border-border-color/50">
                          <td className="py-2.5 pr-3 font-medium text-text-primary">{s.nombre}</td>
                          <td className="py-2.5 pr-3">
                            <span className={cn('text-xs font-semibold px-2 py-0.5 rounded-full', AREA_COLOR[s.area])}>
                              {AREA_LABEL[s.area]}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-text-secondary">{s.turno_nombre}</td>
                          <td className="py-2.5 pr-3 text-text-secondary flex items-center gap-1.5">
                            <LogIn className="size-3.5 text-success print:hidden" />
                            {formatHora(s.hora_login)}
                          </td>
                          <td className="py-2.5 pr-3 text-text-secondary">{formatHora(s.hora_ultima_actividad)}</td>
                          <td className="py-2.5 pr-3">
                            <span className="font-semibold text-text-primary tabular-nums">{ind.valor}</span>
                            <span className="text-text-muted"> {ind.label}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {sesiones.length === 0 && (
                  <p className="text-sm text-text-muted text-center py-8">
                    Nadie inició sesión dentro de su horario de turno este día.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

// ============================================================================
// TAB 2 — Historial de limpieza (movido desde el módulo de Limpieza para no
// mezclar la vista operativa "qué falta limpiar ahora" con el reporte).
// ============================================================================

const ESTADOS_LIMPIEZA = {
  pendiente: { label: 'Por limpiar', color: 'warning', icon: Sparkles },
  en_progreso: { label: 'En progreso', color: 'info', icon: Clock },
  completada_por_limpieza: { label: 'Esperando validación', color: 'accent', icon: AlertTriangle },
  validada_por_recepcion: { label: 'Validada', color: 'success', icon: CheckCircle2 },
  rechazada: { label: 'Rechazada', color: 'danger', icon: XCircle },
} as const;

const TURNO_LABEL: Record<string, string> = {
  mañana: 'Mañana',
  tarde: 'Tarde',
  noche: 'Noche',
};

interface HistorialRegistro {
  id: number;
  estado: string;
  turno: string | null;
  fecha_creacion: string;
  fecha_inicio_limpieza: string | null;
  fecha_fin_limpieza: string | null;
  fecha_validacion: string | null;
  duracion_minutos: number | null;
  habitacion_numero: string;
  habitacion_piso: number;
  empleado_nombre: string | null;
  validador_nombre: string | null;
  notas_limpieza: string | null;
  notas_validacion: string | null;
  motivo_rechazo: string | null;
}

interface EmpleadoLimpieza {
  id: number;
  nombre: string;
}

function HistorialLimpiezaTab() {
  const [historial, setHistorial] = useState<HistorialRegistro[]>([]);
  const [loadingHistorial, setLoadingHistorial] = useState(false);
  const [empleados, setEmpleados] = useState<EmpleadoLimpieza[]>([]);
  const [filtroDesde, setFiltroDesde] = useState('');
  const [filtroHasta, setFiltroHasta] = useState('');
  const [filtroTurno, setFiltroTurno] = useState('');
  const [filtroEmpleado, setFiltroEmpleado] = useState('');

  useEffect(() => {
    cargarEmpleados();
    cargarHistorial();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function cargarEmpleados() {
    try {
      const data = await api.get<EmpleadoLimpieza[]>('/limpieza/empleados');
      setEmpleados(data);
    } catch { }
  }

  async function cargarHistorial() {
    setLoadingHistorial(true);
    try {
      const params = new URLSearchParams();
      if (filtroDesde) params.set('desde', filtroDesde);
      if (filtroHasta) params.set('hasta', filtroHasta);
      if (filtroTurno) params.set('turno', filtroTurno);
      if (filtroEmpleado) params.set('empleado_id', filtroEmpleado);
      const q = params.toString() ? '?' + params.toString() : '';
      const data = await api.get<HistorialRegistro[]>('/limpieza/historial' + q);
      setHistorial(data);
    } catch {
      toast.error('Error cargando historial');
    } finally {
      setLoadingHistorial(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Filter className="size-4 text-accent" />Filtros</CardTitle></CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <Label htmlFor="desde">Desde</Label>
              <Input id="desde" type="date" value={filtroDesde} onChange={e => setFiltroDesde(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="hasta">Hasta</Label>
              <Input id="hasta" type="date" value={filtroHasta} onChange={e => setFiltroHasta(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="turno">Turno</Label>
              <select id="turno" value={filtroTurno} onChange={e => setFiltroTurno(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1 text-sm"
              >
                <option value="">Todos</option>
                <option value="mañana">Mañana</option>
                <option value="tarde">Tarde</option>
                <option value="noche">Noche</option>
              </select>
            </div>
            <div>
              <Label htmlFor="empleado">Empleado</Label>
              <select id="empleado" value={filtroEmpleado} onChange={e => setFiltroEmpleado(e.target.value)}
                className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1 text-sm"
              >
                <option value="">Todos</option>
                {empleados.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <Button size="sm" onClick={cargarHistorial} isLoading={loadingHistorial}>
              <Filter className="size-4" />Aplicar filtros
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Resumen por turno */}
      {historial.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {['mañana', 'tarde', 'noche'].map(turno => {
            const delTurno = historial.filter(h => h.turno === turno);
            const validadas = delTurno.filter(h => h.estado === 'validada_por_recepcion').length;
            return (
              <Card key={turno}>
                <CardContent className="p-4">
                  <p className="text-xs text-text-muted uppercase mb-1">{TURNO_LABEL[turno]}</p>
                  <p className="text-2xl font-bold text-text-primary tabular-nums">{delTurno.length}</p>
                  <p className="text-xs text-success mt-1">{validadas} validadas</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Lista historial */}
      {loadingHistorial && <div className="flex justify-center py-8"><Loader2 className="size-6 text-accent animate-spin" /></div>}

      {!loadingHistorial && historial.length === 0 && (
        <Card>
          <CardContent className="p-12 text-center text-text-secondary">No hay registros para los filtros seleccionados.</CardContent>
        </Card>
      )}

      {!loadingHistorial && historial.length > 0 && (
        <div className="space-y-2">
          {historial.map(h => {
            const meta = ESTADOS_LIMPIEZA[h.estado as keyof typeof ESTADOS_LIMPIEZA] ?? { label: h.estado, color: 'default', icon: Sparkles };
            const Icon = meta.icon;
            const colorText = {
              warning: 'text-warning', info: 'text-info', accent: 'text-accent',
              success: 'text-success', danger: 'text-danger', default: 'text-text-secondary',
            }[meta.color as string] ?? 'text-text-secondary';

            return (
              <Card key={h.id}>
                <CardContent className="p-4 flex items-center gap-4 flex-wrap">
                  <div className="size-12 rounded-lg bg-bg-elevated border border-border-color flex items-center justify-center shrink-0">
                    <span className="text-lg font-bold text-text-primary">{h.habitacion_numero}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-text-primary">Hab. {h.habitacion_numero} · Piso {h.habitacion_piso}</p>
                      <span className={cn('flex items-center gap-1 text-xs font-medium', colorText)}>
                        <Icon className="size-3" />{meta.label}
                      </span>
                      {h.turno && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-bg-elevated border border-border-color text-text-secondary">
                          {TURNO_LABEL[h.turno] ?? h.turno}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-text-secondary mt-1 flex gap-3 flex-wrap">
                      {h.empleado_nombre && <span>👤 {h.empleado_nombre}</span>}
                      {h.duracion_minutos && <span>⏱ {h.duracion_minutos} min</span>}
                      {h.validador_nombre && <span>✓ {h.validador_nombre}</span>}
                      <span>{new Date(h.fecha_creacion).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {h.motivo_rechazo && (
                      <p className="text-xs text-danger mt-1">Rechazada: {h.motivo_rechazo}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
