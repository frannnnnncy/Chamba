// ============================================================================
// Mantenimiento.tsx — RF-32: Mantenimiento mensual/anual por habitación
// Con mapa resumen visual y asignación de tareas a personal de limpieza
// UBICACIÓN: src/pages/Mantenimiento.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Wrench, Loader2, Check, AlertTriangle, CalendarClock, UserPlus } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { cn } from '../lib/cn';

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

const PERIODICIDAD_LABEL: Record<string, string> = {
  mensual: 'Mensual',
  semestral: 'Cada 6 meses',
  anual: 'Anual',
};

export default function MantenimientoPage() {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';

  const estado = useApi<EstadoItem[]>(() => api.get('/mantenimiento/estado'));
  const asignaciones = useApi<Asignacion[]>(() => api.get('/mantenimiento/asignaciones-pendientes'));
  const [limpiadores, setLimpiadores] = useState<Empleado[]>([]);

  const [filtroPeriodicidad, setFiltroPeriodicidad] = useState<'todas' | 'mensual' | 'semestral' | 'anual'>('todas');
  const [soloVencidas, setSoloVencidas] = useState(true);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [asignandoId, setAsignandoId] = useState<string | null>(null);
  const [habitacionActiva, setHabitacionActiva] = useState<string | null>(null);

  useEffect(() => {
    if (!esAdmin) return;
    api.get<Empleado[]>('/personal?rol=limpieza')
      .then((res: any) => setLimpiadores(Array.isArray(res) ? res : res?.data ?? []))
      .catch(() => setLimpiadores([]));
  }, [esAdmin]);

  async function marcarRealizado(item: EstadoItem) {
    const clave = `${item.habitacion_id}-${item.tarea_id}`;
    setGuardandoId(clave);
    try {
      await api.post('/mantenimiento/registro', {
        habitacion_id: item.habitacion_id,
        tarea_id: item.tarea_id,
      });
      toast.success(`✓ ${item.tarea_nombre} — Hab. ${item.habitacion_numero}`);
      estado.refetch();
      asignaciones.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al guardar');
    } finally {
      setGuardandoId(null);
    }
  }

  async function asignarTarea(item: EstadoItem, usuarioId: number) {
    const clave = `${item.habitacion_id}-${item.tarea_id}`;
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
        <Header title="Mantenimiento" description="Mantenimiento mensual y anual por habitación" />
        <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>
      </>
    );
  }

  const todosLosItems = estado.data ?? [];
  const asignacionPorClave = new Map(
    (asignaciones.data ?? []).map((a) => [`${a.habitacion_id}-${a.tarea_id}`, a])
  );

  // Resumen por habitación (para el mapa de arriba)
  const resumenPorHabitacion = todosLosItems.reduce<Record<string, { numero: string; vencidas: number; total: number }>>((acc, it) => {
    const key = it.habitacion_numero;
    if (!acc[key]) acc[key] = { numero: it.habitacion_numero, vencidas: 0, total: 0 };
    acc[key].total++;
    if (it.vencido) acc[key].vencidas++;
    return acc;
  }, {});
  const habitacionesOrdenadas = Object.values(resumenPorHabitacion).sort((a, b) => a.numero.localeCompare(b.numero));

  const items = todosLosItems
    .filter((it) => filtroPeriodicidad === 'todas' || it.periodicidad === filtroPeriodicidad)
    .filter((it) => !soloVencidas || it.vencido)
    .filter((it) => !habitacionActiva || it.habitacion_numero === habitacionActiva);

  const totalVencidas = todosLosItems.filter((it) => it.vencido).length;

  const porHabitacion = items.reduce<Record<string, EstadoItem[]>>((acc, it) => {
    (acc[it.habitacion_numero] ??= []).push(it);
    return acc;
  }, {});

  return (
    <>
      <Header title="Mantenimiento" description="Mantenimiento mensual y anual por habitación" />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        {totalVencidas > 0 && (
          <div className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
            <AlertTriangle className="size-4 shrink-0" />
            {totalVencidas} tarea{totalVencidas !== 1 ? 's' : ''} de mantenimiento pendiente{totalVencidas !== 1 ? 's' : ''} o nunca registrada{totalVencidas !== 1 ? 's' : ''}
          </div>
        )}

        {/* Mapa resumen — un vistazo rápido de todas las habitaciones */}
        <div>
          <p className="text-xs text-text-muted mb-2">
            Toca una habitación para ver el detalle. Rojo = tiene tareas pendientes.
          </p>
          <div className="grid grid-cols-5 sm:grid-cols-8 lg:grid-cols-10 gap-1.5">
            {habitacionesOrdenadas.map((h) => {
              const activa = habitacionActiva === h.numero;
              const tieneVencidas = h.vencidas > 0;
              return (
                <button
                  key={h.numero}
                  onClick={() => setHabitacionActiva(activa ? null : h.numero)}
                  className={cn(
                    'aspect-square rounded-md border text-xs font-medium flex flex-col items-center justify-center transition',
                    activa ? 'ring-2 ring-accent' : '',
                    tieneVencidas
                      ? 'bg-warning/15 border-warning/40 text-warning'
                      : 'bg-success/10 border-success/30 text-success'
                  )}
                  title={`Hab. ${h.numero} — ${h.vencidas} de ${h.total} pendientes`}
                >
                  <span>{h.numero}</span>
                  {tieneVencidas && <span className="text-[10px]">{h.vencidas}</span>}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filtroPeriodicidad}
            onChange={(e) => setFiltroPeriodicidad(e.target.value as any)}
            className="rounded-lg border border-border-color bg-bg-surface px-3 py-2 text-sm text-text-primary"
          >
            <option value="todas">Todas las periodicidades</option>
            <option value="mensual">Mensual</option>
            <option value="semestral">Cada 6 meses</option>
            <option value="anual">Anual</option>
          </select>
          <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border-color bg-bg-surface text-sm text-text-primary cursor-pointer">
            <input type="checkbox" checked={soloVencidas} onChange={(e) => setSoloVencidas(e.target.checked)} className="accent-accent" />
            Solo pendientes/vencidas
          </label>
          {habitacionActiva && (
            <button
              onClick={() => setHabitacionActiva(null)}
              className="text-xs text-accent underline decoration-dotted"
            >
              Quitar filtro de Hab. {habitacionActiva}
            </button>
          )}
        </div>

        {Object.keys(porHabitacion).length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <Wrench className="size-12 text-text-muted mx-auto mb-3" />
              <p className="text-text-secondary">
                {soloVencidas ? 'No hay tareas pendientes con este filtro.' : 'No hay tareas con este filtro.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          Object.entries(porHabitacion).map(([numero, tareas]) => (
            <div key={numero}>
              <h3 className="text-sm font-semibold text-text-primary mb-2">Habitación {numero}</h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {tareas.map((it) => {
                  const clave = `${it.habitacion_id}-${it.tarea_id}`;
                  const asignacion = asignacionPorClave.get(clave);
                  return (
                    <Card key={clave} className={cn(it.vencido && 'border-warning/40')}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <p className="text-sm font-medium text-text-primary">{it.tarea_nombre}</p>
                            <p className="text-xs text-text-muted">{PERIODICIDAD_LABEL[it.periodicidad]}</p>
                          </div>
                          {it.vencido ? (
                            <span className="text-xs text-warning shrink-0">Pendiente</span>
                          ) : (
                            <span className="text-xs text-success shrink-0">Al día</span>
                          )}
                        </div>
                        {it.fecha_realizado ? (
                          <p className="text-xs text-text-secondary flex items-center gap-1 mb-1">
                            <CalendarClock className="size-3" />
                            Última vez: {formatFecha(it.fecha_realizado)}
                          </p>
                        ) : (
                          <p className="text-xs text-text-muted mb-1">Nunca registrada</p>
                        )}

                        {asignacion && (
                          <p className="text-xs text-info mb-2">
                            Asignada a {asignacion.asignado_a_nombre}
                          </p>
                        )}

                        <div className="flex gap-1.5">
                          <button
                            onClick={() => marcarRealizado(it)}
                            disabled={guardandoId === clave}
                            className="flex-1 flex items-center justify-center gap-1.5 rounded-md bg-bg-elevated border border-border-color py-1.5 text-xs text-text-primary hover:border-accent/50 disabled:opacity-50"
                          >
                            <Check className="size-3.5" />
                            {guardandoId === clave ? 'Guardando…' : 'Marcar realizada'}
                          </button>

                          {esAdmin && it.vencido && !asignacion && (
                            asignandoId === clave ? (
                              <select
                                autoFocus
                                onChange={(e) => e.target.value && asignarTarea(it, Number(e.target.value))}
                                onBlur={() => setAsignandoId(null)}
                                className="flex-1 rounded-md border border-accent/40 bg-bg-elevated px-1 text-xs text-text-primary"
                              >
                                <option value="">¿A quién?</option>
                                {limpiadores.map((l) => (
                                  <option key={l.id} value={l.id}>{l.nombres} {l.apellidos}</option>
                                ))}
                              </select>
                            ) : (
                              <button
                                onClick={() => setAsignandoId(clave)}
                                className="shrink-0 flex items-center justify-center gap-1 rounded-md bg-bg-elevated border border-border-color px-2 text-xs text-text-secondary hover:border-accent/50"
                                title="Asignar a alguien de limpieza"
                              >
                                <UserPlus className="size-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
}

function formatFecha(s: string): string {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
