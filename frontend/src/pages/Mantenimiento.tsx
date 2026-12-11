// ============================================================================
// Mantenimiento.tsx — RF-32: Mantenimiento mensual/anual por habitación
// Izquierda: mapa de habitaciones por piso (color sólido según lo pendiente).
// Derecha: las tareas de la habitación elegida, en una lista compacta.
// UBICACIÓN: src/pages/Mantenimiento.tsx
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Wrench, Loader2, Check, CheckCheck, UserPlus, Info } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { ObservacionesDeLimpieza } from '../components/limpieza/ObservacionesDeLimpieza';
import { Card, CardContent } from '../components/ui/Card';
import { cn } from '../lib/cn';
import { confirmar } from '../components/dialogs/ConfirmDialog';

interface EstadoItem {
  habitacion_id: number;
  habitacion_numero: string;
  tarea_id: number;
  tarea_nombre: string;
  periodicidad: 'mensual' | 'semestral' | 'anual';
  fecha_realizado: string | null;
  fecha_proxima: string | null;
  vencido: number;
}

interface Asignacion {
  id: number;
  habitacion_id: number;
  tarea_id: number;
  asignado_a: number;
  asignado_a_nombre: string;
  notas: string | null;
}

interface Empleado {
  id: number;
  nombres: string;
  apellidos: string;
  rol: string;
}

type Periodicidad = EstadoItem['periodicidad'];

const PERIODICIDAD_LABEL: Record<Periodicidad, string> = {
  mensual: 'Cada mes',
  semestral: 'Cada 6 meses',
  anual: 'Cada año',
};
const PERIODICIDADES: Periodicidad[] = ['mensual', 'semestral', 'anual'];

import { CatalogoActividades } from '../components/mantenimiento/CatalogoActividades';

export default function MantenimientoPage() {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';

  const estado = useApi<EstadoItem[]>(() => api.get('/mantenimiento/estado'));
  const asignaciones = useApi<Asignacion[]>(() => api.get('/mantenimiento/asignaciones-pendientes'));
  const [limpiadores, setLimpiadores] = useState<Empleado[]>([]);

  const [filtroPeriodicidad, setFiltroPeriodicidad] = useState<'todas' | Periodicidad>('todas');
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [guardandoTodas, setGuardandoTodas] = useState(false);
  const [asignandoId, setAsignandoId] = useState<string | null>(null);
  const [habitacionActiva, setHabitacionActiva] = useState<string | null>(null);

  useEffect(() => {
    if (!esAdmin) return;
    api.get<Empleado[]>('/personal?rol=limpieza')
      .then((res: any) => setLimpiadores(Array.isArray(res) ? res : res?.data ?? []))
      .catch(() => setLimpiadores([]));
  }, [esAdmin]);

  const todosLosItems = estado.data ?? [];

  const asignacionPorClave = useMemo(
    () => new Map((asignaciones.data ?? []).map((a) => [`${a.habitacion_id}-${a.tarea_id}`, a])),
    [asignaciones.data]
  );

  // Resumen por habitación para el mapa
  const habitaciones = useMemo(() => {
    const acc: Record<string, { numero: string; pendientes: number; total: number; nunca: number }> = {};
    for (const it of todosLosItems) {
      const h = (acc[it.habitacion_numero] ??= { numero: it.habitacion_numero, pendientes: 0, total: 0, nunca: 0 });
      h.total += 1;
      if (it.vencido) h.pendientes += 1;
      if (!it.fecha_realizado) h.nunca += 1;
    }
    return Object.values(acc).sort((a, b) => a.numero.localeCompare(b.numero));
  }, [todosLosItems]);

  // Por piso: el primer dígito del número (201 → piso 2)
  const porPiso = useMemo(() => {
    const m = new Map<string, typeof habitaciones>();
    for (const h of habitaciones) {
      const piso = h.numero.charAt(0);
      m.set(piso, [...(m.get(piso) ?? []), h]);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [habitaciones]);

  // Al cargar, se abre la primera habitación con pendientes
  useEffect(() => {
    if (!habitacionActiva && habitaciones.length > 0) {
      setHabitacionActiva((habitaciones.find((h) => h.pendientes > 0) ?? habitaciones[0]).numero);
    }
  }, [habitaciones, habitacionActiva]);

  async function marcarRealizado(item: EstadoItem, avisar = true) {
    const clave = `${item.habitacion_id}-${item.tarea_id}`;
    setGuardandoId(clave);
    try {
      await api.post('/mantenimiento/registro', {
        habitacion_id: item.habitacion_id,
        tarea_id: item.tarea_id,
      });
      if (avisar) {
        toast.success(`✓ ${item.tarea_nombre} — Hab. ${item.habitacion_numero}`);
        estado.refetch();
        asignaciones.refetch();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al guardar');
      throw err;
    } finally {
      setGuardandoId(null);
    }
  }

  async function marcarTodas(lista: EstadoItem[]) {
    if (lista.length === 0) return;
    if (!(await confirmar(`¿Marcar como realizadas las ${lista.length} tareas que se ven en la lista?`))) return;
    setGuardandoTodas(true);
    try {
      for (const it of lista) await marcarRealizado(it, false);
      toast.success(`✓ ${lista.length} tareas marcadas como realizadas`);
    } catch {
      /* el error ya se mostró */
    } finally {
      setGuardandoTodas(false);
      estado.refetch();
      asignaciones.refetch();
    }
  }

  async function asignarTarea(item: EstadoItem, usuarioId: number) {
    setAsignandoId(null);
    try {
      await api.post('/mantenimiento/asignar', {
        habitacion_id: item.habitacion_id,
        tarea_id: item.tarea_id,
        asignado_a: usuarioId,
      });
      toast.success(`Asignada a ${limpiadores.find((l) => l.id === usuarioId)?.nombres ?? 'trabajador'}`);
      asignaciones.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al asignar');
    }
  }

  if (estado.loading) {
    return (
      <>
        <Header title="Mantenimiento" description="Las tareas de cada habitación y cuáles están pendientes" />
        <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>
      </>
    );
  }

  const totalPendientes = todosLosItems.filter((it) => it.vencido).length;
  const nuncaRegistradas = todosLosItems.filter((it) => !it.fecha_realizado).length;
  const vencidasReales = totalPendientes - todosLosItems.filter((it) => it.vencido && !it.fecha_realizado).length;
  const habitacionesConPendientes = habitaciones.filter((h) => h.pendientes > 0).length;

  const itemsHabitacion = todosLosItems.filter((it) => it.habitacion_numero === habitacionActiva);
  const itemsVisibles = itemsHabitacion
    .filter((it) => filtroPeriodicidad === 'todas' || it.periodicidad === filtroPeriodicidad)
    .filter((it) => !soloPendientes || it.vencido);
  const pendientesVisibles = itemsVisibles.filter((it) => it.vencido);
  const activa = habitaciones.find((h) => h.numero === habitacionActiva);

  return (
    <>
      <Header title="Mantenimiento" description="Las tareas de cada habitación y cuáles están pendientes" />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <p className="flex items-start gap-2 text-sm text-text-secondary">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          <span>
            Elige una habitación y marca las tareas que ya se hicieron (cada mes, cada 6 meses o cada año).{' '}
            <strong className="text-text-primary">Rojo</strong> = tiene tareas pendientes, <strong className="text-text-primary">verde</strong> = todo al día.
          </span>
        </p>

        <ObservacionesDeLimpieza destino="mantenimiento" />
        {esAdmin && <CatalogoActividades onCambio={() => estado.refetch()} />}

        {/* Resumen por prioridad */}
        <div className="flex flex-wrap gap-2">
          <div className={cn('px-4 py-2 rounded-lg text-sm font-semibold', habitacionesConPendientes > 0 ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white')}>
            {habitacionesConPendientes} de {habitaciones.length} habitaciones con tareas pendientes
          </div>
          {vencidasReales > 0 && (
            <div className="px-4 py-2 rounded-lg text-sm font-semibold bg-amber-500 text-slate-900">
              {vencidasReales} vencida{vencidasReales !== 1 ? 's' : ''} (ya les tocaba)
            </div>
          )}
          {nuncaRegistradas > 0 && (
            <div className="px-4 py-2 rounded-lg text-sm bg-bg-surface border border-border-color text-text-primary">
              <strong className="tabular-nums">{nuncaRegistradas}</strong> todavía sin registrar por primera vez
            </div>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] items-start">
          {/* Mapa por piso */}
          <div className="space-y-3">
            {porPiso.map(([piso, hs]) => (
              <div key={piso}>
                <p className="text-xs font-bold text-text-secondary uppercase tracking-wide mb-1.5">Piso {piso}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {hs.map((h) => {
                    const esActiva = habitacionActiva === h.numero;
                    const pendiente = h.pendientes > 0;
                    return (
                      <button
                        key={h.numero}
                        type="button"
                        onClick={() => setHabitacionActiva(h.numero)}
                        title={`Hab. ${h.numero}: ${h.pendientes} de ${h.total} tareas pendientes`}
                        className={cn(
                          'rounded-lg px-1 py-2 flex flex-col items-center justify-center font-bold transition border-2',
                          pendiente ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white',
                          esActiva ? 'border-white ring-2 ring-accent scale-105' : 'border-transparent hover:brightness-110'
                        )}
                      >
                        <span className="text-base leading-none">{h.numero}</span>
                        <span className="text-[10px] font-semibold opacity-90 mt-0.5">
                          {pendiente ? `${h.pendientes} pend.` : 'Al día'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Detalle de la habitación */}
          <Card className="lg:sticky lg:top-4">
            <CardContent className="p-0">
              <div className="px-4 py-3 border-b border-border-color flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-text-primary mr-auto">
                  Habitación {habitacionActiva}
                  {activa && (
                    <span className={cn('ml-2 px-2 py-0.5 rounded-md text-xs font-bold', activa.pendientes > 0 ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white')}>
                      {activa.pendientes > 0 ? `${activa.pendientes} pendientes` : 'Al día'}
                    </span>
                  )}
                </h3>
                <select
                  value={filtroPeriodicidad}
                  onChange={(e) => setFiltroPeriodicidad(e.target.value as 'todas' | Periodicidad)}
                  className="rounded-lg border border-border-color bg-bg-surface px-2.5 py-1.5 text-sm text-text-primary"
                >
                  <option value="todas">Todas las tareas</option>
                  {PERIODICIDADES.map((p) => <option key={p} value={p}>{PERIODICIDAD_LABEL[p]}</option>)}
                </select>
                <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border-color bg-bg-surface text-sm text-text-primary cursor-pointer">
                  <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} className="accent-accent" />
                  Solo pendientes
                </label>
                {pendientesVisibles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => marcarTodas(pendientesVisibles)}
                    disabled={guardandoTodas}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-text-inverse text-sm font-semibold disabled:opacity-50"
                  >
                    {guardandoTodas ? <Loader2 className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}
                    Marcar todas hechas
                  </button>
                )}
              </div>

              {itemsVisibles.length === 0 ? (
                <div className="p-10 text-center">
                  <Wrench className="size-10 text-text-muted mx-auto mb-2" />
                  <p className="text-text-secondary">
                    {soloPendientes ? 'Esta habitación no tiene tareas pendientes. ¡Todo al día!' : 'No hay tareas con este filtro.'}
                  </p>
                </div>
              ) : (
                <div className="max-h-[calc(100vh-14rem)] overflow-y-auto">
                  {PERIODICIDADES.map((per) => {
                    const grupo = itemsVisibles.filter((it) => it.periodicidad === per);
                    if (grupo.length === 0) return null;
                    return (
                      <div key={per}>
                        <p className="px-4 py-1.5 bg-bg-surface-2 text-xs font-bold uppercase tracking-wide text-text-secondary sticky top-0 z-10">
                          {PERIODICIDAD_LABEL[per]} · {grupo.length}
                        </p>
                        {grupo.map((it) => {
                          const clave = `${it.habitacion_id}-${it.tarea_id}`;
                          const asignacion = asignacionPorClave.get(clave);
                          return (
                            <div key={clave} className="px-4 py-2 border-b border-border-color/50 flex items-center gap-3">
                              <span className={cn('size-3 rounded-full shrink-0', it.vencido ? 'bg-red-600' : 'bg-emerald-600')} title={it.vencido ? 'Pendiente' : 'Al día'} />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-text-primary truncate">{it.tarea_nombre}</p>
                                <p className="text-xs text-text-muted">
                                  {it.fecha_realizado ? `Última vez: ${formatFecha(it.fecha_realizado)}` : 'Nunca registrada'}
                                  {asignacion && <span className="text-info"> · Asignada a {asignacion.asignado_a_nombre}</span>}
                                </p>
                              </div>
                              {esAdmin && it.vencido && !asignacion && (
                                asignandoId === clave ? (
                                  <select
                                    autoFocus
                                    onChange={(e) => e.target.value && asignarTarea(it, Number(e.target.value))}
                                    onBlur={() => setAsignandoId(null)}
                                    className="rounded-md border border-accent/40 bg-bg-elevated px-1 py-1 text-xs text-text-primary"
                                  >
                                    <option value="">¿A quién?</option>
                                    {limpiadores.map((l) => <option key={l.id} value={l.id}>{l.nombres} {l.apellidos}</option>)}
                                  </select>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setAsignandoId(clave)}
                                    className="shrink-0 p-1.5 rounded-md border border-border-color text-text-secondary hover:border-accent/50 hover:text-accent"
                                    title="Asignar a alguien de limpieza"
                                  >
                                    <UserPlus className="size-4" />
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() => marcarRealizado(it)}
                                disabled={guardandoId === clave || guardandoTodas}
                                className={cn(
                                  'shrink-0 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50',
                                  it.vencido ? 'bg-accent text-text-inverse hover:bg-accent-hover' : 'border border-border-color text-text-secondary hover:border-accent/50'
                                )}
                              >
                                <Check className="size-3.5" />
                                {guardandoId === clave ? 'Guardando…' : 'Hecha'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function formatFecha(s: string): string {
  return new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
