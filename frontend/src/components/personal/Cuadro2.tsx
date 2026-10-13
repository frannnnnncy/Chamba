// ============================================================================
// Cuadro2.tsx — RF-31: Cuota de limpieza + seguimiento en vivo + Cuadro 2
// UBICACIÓN: src/components/personal/Cuadro2.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Target, AlertOctagon, Check, Clock, Sparkles } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';
import { formatFechaLocal } from '../../lib/fecha';

interface CuotaLimpieza {
  id: number;
  turno_id: number;
  turno_nombre: string;
  cantidad_objetivo: number;
  hora_reporte_limite: string;
}

interface ProgresoHoy {
  turno_id: number;
  turno_nombre: string;
  hora_inicio: string;
  hora_fin: string;
  cantidad_objetivo: number;
  hora_reporte_limite: string;
  cantidad_limpiadas: number;
  ya_paso_la_hora: boolean;
  cumplido: boolean;
  objetivo_fijo: boolean;
}

interface Cuadro2Activacion {
  id: number;
  turno_nombre: string;
  hora_inicio: string;
  hora_fin: string;
  fecha: string;
  cantidad_limpiadas: number;
  cantidad_objetivo: number;
  observaciones: string | null;
  resuelto: number;
}

function formatHora(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  const periodo = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${periodo}` : `${h12}:${String(m).padStart(2, '0')} ${periodo}`;
}

function formatHorario(horaInicio: string, horaFin: string): string {
  return `${formatHora(horaInicio)} – ${formatHora(horaFin)}`;
}

export function Cuadro2() {
  const cuotas = useApi<CuotaLimpieza[]>(() => api.get('/personal/cuota-limpieza'));
  const progreso = useApi<ProgresoHoy[]>(() => api.get('/personal/cuota-limpieza/progreso-hoy'));
  const activaciones = useApi<Cuadro2Activacion[]>(() => api.get('/personal/cuadro2'));

  const [editandoTurnoId, setEditandoTurnoId] = useState<number | null>(null);
  const [cantidadEditada, setCantidadEditada] = useState('');
  const [horaEditada, setHoraEditada] = useState('');

  async function guardarCuota(turnoId: number) {
    const cuotaExistente = (cuotas.data ?? []).find((c) => c.turno_id === turnoId);
    try {
      if (cuotaExistente) {
        await api.put(`/personal/cuota-limpieza/${cuotaExistente.id}`, {
          cantidad_objetivo: Number(cantidadEditada),
          hora_reporte_limite: horaEditada,
        });
      }
      toast.success('Meta actualizada');
      setEditandoTurnoId(null);
      cuotas.refetch();
      progreso.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    }
  }

  async function marcarRevisado(id: number) {
    try {
      await api.post(`/personal/cuadro2/${id}/resolver`, {});
      toast.success('Marcado como revisado');
      activaciones.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    }
  }

  if (cuotas.loading || progreso.loading || activaciones.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const cuotaIdPorTurno = new Map((cuotas.data ?? []).map((c) => [c.turno_id, c.id]));

  return (
    <div className="space-y-8">
      {/* Cuota + progreso en vivo por turno */}
      <div>
        <h3 className="text-sm font-semibold text-text-primary mb-1 flex items-center gap-2">
          <Target className="size-4 text-accent" />
          Meta de limpieza por turno
        </h3>
        <p className="text-xs text-text-muted mb-3">
          Cuántas habitaciones debe dejar limpias cada turno antes de su hora tope. Mañana 1 y
          Mañana 2 tienen una meta fija confirmada por Gerencia. Tarde 1, Tarde 2 y Nochero se
          calculan solos cada día, según cuántas habitaciones se van desocupando (esto es lo que
          en el hotel se conoce como "Cuadro 2").
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(progreso.data ?? []).map((p) => {
            const porcentaje = p.cantidad_objetivo > 0 ? Math.min(100, (p.cantidad_limpiadas / p.cantidad_objetivo) * 100) : 100;
            const colorBarra = p.cumplido ? 'bg-success' : p.ya_paso_la_hora ? 'bg-danger' : 'bg-accent';
            const cuotaId = cuotaIdPorTurno.get(p.turno_id);

            return (
              <Card key={p.turno_id}>
                <CardContent className="p-4">
                  <div className="flex items-baseline justify-between mb-2">
                    <p className="text-sm font-medium text-text-primary">{p.turno_nombre}</p>
                    <span className="text-xs text-text-muted">{formatHorario(p.hora_inicio, p.hora_fin)}</span>
                  </div>

                  {editandoTurnoId === p.turno_id ? (
                    <div className="space-y-2">
                      <input
                        type="number"
                        min={1}
                        value={cantidadEditada}
                        onChange={(e) => setCantidadEditada(e.target.value)}
                        className="w-full rounded-md border border-border-color bg-bg-elevated px-2 py-1 text-sm text-text-primary"
                        placeholder="Cantidad de habitaciones"
                      />
                      <input
                        type="time"
                        value={horaEditada}
                        onChange={(e) => setHoraEditada(e.target.value)}
                        className="w-full rounded-md border border-border-color bg-bg-elevated px-2 py-1 text-sm text-text-primary"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => guardarCuota(p.turno_id)}
                          className="flex-1 flex items-center justify-center gap-1 rounded-md bg-success/15 text-success py-1 text-xs"
                        >
                          <Check className="size-3.5" /> Guardar
                        </button>
                        <button
                          onClick={() => setEditandoTurnoId(null)}
                          className="flex-1 rounded-md bg-bg-elevated text-text-secondary py-1 text-xs"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="mb-3">
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-2xl font-semibold tabular-nums text-text-primary">
                            {p.cantidad_limpiadas}
                            <span className="text-sm text-text-muted"> / {p.cantidad_objetivo}</span>
                          </span>
                          {p.cumplido ? (
                            <span className="text-xs text-success flex items-center gap-1">
                              <Check className="size-3.5" /> Meta cumplida
                            </span>
                          ) : p.ya_paso_la_hora ? (
                            <span className="text-xs text-danger flex items-center gap-1">
                              <AlertOctagon className="size-3.5" /> No se cumplió a tiempo
                            </span>
                          ) : (
                            <span className="text-xs text-text-muted flex items-center gap-1">
                              <Clock className="size-3.5" /> En curso
                            </span>
                          )}
                        </div>
                        <div className="h-1.5 rounded-full bg-bg-base overflow-hidden">
                          <div className={cn('h-full rounded-full transition-all', colorBarra)} style={{ width: `${porcentaje}%` }} />
                        </div>
                      </div>

                      {p.objetivo_fijo && cuotaId ? (
                        <button
                          onClick={() => {
                            setEditandoTurnoId(p.turno_id);
                            setCantidadEditada(String(p.cantidad_objetivo));
                            setHoraEditada(p.hora_reporte_limite.slice(0, 5));
                          }}
                          className="text-xs text-text-muted hover:text-accent underline decoration-dotted"
                        >
                          Meta: {p.cantidad_objetivo} habitaciones antes de las {formatHora(p.hora_reporte_limite)} — editar
                        </button>
                      ) : (
                        <p className="text-xs text-text-muted flex items-center gap-1">
                          <Sparkles className="size-3 shrink-0" />
                          Calculado automáticamente según lo que se ensució hoy en este turno
                        </p>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Historial de incumplimientos */}
      <div>
        <h3 className="text-sm font-semibold text-text-primary mb-1 flex items-center gap-2">
          <AlertOctagon className="size-4 text-danger" />
          Turnos que no cumplieron la meta a tiempo
        </h3>
        <p className="text-xs text-text-muted mb-3">
          Aquí queda el registro cuando un turno no llega a la cantidad de habitaciones antes de
          su hora tope. Revísalo y márcalo como revisado una vez que hayas conversado con el
          personal correspondiente.
        </p>
        {(activaciones.data ?? []).length === 0 ? (
          <p className="text-sm text-text-muted">Ningún turno ha incumplido su meta todavía.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {(activaciones.data ?? []).map((a) => (
              <Card key={a.id} className={cn(!a.resuelto && 'border-danger/40')}>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-text-primary">
                      {a.turno_nombre}{' '}
                      <span className="text-text-muted font-normal">({formatHorario(a.hora_inicio, a.hora_fin)})</span>
                      {' — '}{formatFechaRelativa(a.fecha)}
                    </p>
                    <p className="text-xs text-text-secondary">
                      Se limpiaron {a.cantidad_limpiadas} de {a.cantidad_objetivo} habitaciones
                    </p>
                    {a.observaciones && (
                      <p className="text-xs text-text-muted mt-1">{a.observaciones}</p>
                    )}
                  </div>
                  {a.resuelto ? (
                    <span className="text-xs text-success flex items-center gap-1 shrink-0">
                      <Check className="size-3.5" /> Revisado
                    </span>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => marcarRevisado(a.id)}>
                      Marcar como revisado
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatFechaRelativa(fecha: string): string {
  const hoy = new Date();
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const f = fecha;
  const hoyStr = formatFechaLocal(hoy);
  const ayerStr = formatFechaLocal(ayer);
  if (f === hoyStr) return 'Hoy';
  if (f === ayerStr) return 'Ayer';
  return new Date(f + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
