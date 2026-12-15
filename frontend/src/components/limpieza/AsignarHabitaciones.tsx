// ============================================================================
// AsignarHabitaciones.tsx — Recepción y admin reparten las habitaciones de cada turno
// entre las trabajadoras de limpieza. Cada trabajadora solo ve (y puede registrar) las suyas.
// UBICACIÓN: frontend/src/components/limpieza/AsignarHabitaciones.tsx
// ============================================================================

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Users, Wand2, X, ChevronDown, ChevronUp, Plus, Loader2 } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';
import type { Habitacion } from '../../types';

interface Turno { id: number; nombre: string; hora_inicio: string; hora_fin: string }
interface Empleado { id: number; nombre: string }
interface Asignacion {
  id: number;
  habitacion_id: number;
  usuario_id: number | null;
  habitacion_numero: string;
  usuario_nombre: string | null;
}

export function AsignarHabitaciones() {
  const [abierto, setAbierto] = useState(false);
  const turnos = useApi<Turno[]>(() => api.get('/limpieza/turnos-activos'));
  const empleados = useApi<Empleado[]>(() => api.get('/limpieza/empleados'));
  const habitaciones = useApi<Habitacion[]>(() => api.get('/habitaciones'));

  const [turnoElegido, setTurnoElegido] = useState<number | null>(null);
  const turnoId = turnoElegido ?? turnos.data?.[0]?.id ?? null;

  const asignaciones = useApi<Asignacion[]>(
    () => (turnoId ? api.get(`/limpieza/asignaciones?turno_id=${turnoId}`) : Promise.resolve([])),
    { deps: [turnoId] }
  );

  const [persona, setPersona] = useState<string>('');
  const [seleccion, setSeleccion] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const lista = asignaciones.data ?? [];
  const porPersona = useMemo(() => {
    const m = new Map<string, Asignacion[]>();
    for (const a of lista) {
      const clave = a.usuario_nombre ?? 'Todo el turno (sin persona fija)';
      m.set(clave, [...(m.get(clave) ?? []), a]);
    }
    return Array.from(m.entries());
  }, [lista]);
  const asignadas = new Set(lista.map((a) => a.habitacion_id));

  async function ejecutar(fn: () => Promise<{ mensaje?: string; asignadas?: number } | unknown>, ok: (r: any) => string) {
    setBusy(true);
    try {
      const r = await fn();
      toast.success(ok(r));
      asignaciones.refetch();
      setSeleccion([]);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar la asignación');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="rounded-2xl">
      <CardContent className="p-0">
        <button type="button" onClick={() => setAbierto((v) => !v)} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
          <span className="flex items-center gap-2 font-bold text-text-primary">
            <span className="size-9 rounded-xl bg-accent/10 flex items-center justify-center"><Users className="size-[18px] text-accent" aria-hidden /></span>Asignación de habitaciones de hoy
            <span className="text-xs font-normal text-text-muted hidden sm:inline">(quién limpia qué en cada turno)</span>
          </span>
          {abierto ? <ChevronUp className="size-5 text-text-muted" /> : <ChevronDown className="size-5 text-text-muted" />}
        </button>

        {abierto && (
          <div className="px-4 pb-4 space-y-4 border-t border-border-color pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm text-text-secondary">
                Turno
                <select
                  value={turnoId ?? ''}
                  onChange={(e) => { setTurnoElegido(Number(e.target.value)); setSeleccion([]); }}
                  className="mt-1 block h-10 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                >
                  {(turnos.data ?? []).map((t) => (
                    <option key={t.id} value={t.id}>{t.nombre} · {t.hora_inicio}–{t.hora_fin}</option>
                  ))}
                </select>
              </label>
              <Button
                variant="outline"
                disabled={!turnoId || busy}
                onClick={() => ejecutar(
                  () => api.post('/limpieza/asignaciones/repartir', { turno_id: turnoId }),
                  (r) => (r.asignadas > 0 ? `Se repartieron ${r.asignadas} habitaciones entre ${r.trabajadoras} trabajadora(s)` : 'Todas las habitaciones ya estaban asignadas')
                )}
              >
                <Wand2 className="size-4" />Repartir las que faltan automáticamente
              </Button>
            </div>

            {asignaciones.loading && <Loader2 className="size-5 text-accent animate-spin" />}

            {porPersona.length === 0 && !asignaciones.loading && (
              <p className="text-sm text-text-muted">Este turno todavía no tiene habitaciones asignadas hoy. Reparte automáticamente o asigna a mano abajo.</p>
            )}

            <div className="space-y-3">
              {porPersona.map(([nombre, items]) => (
                <div key={nombre} className="rounded-xl border border-border-color bg-bg-surface-2/40 p-3">
                  <p className="text-sm font-bold text-text-primary mb-2">{nombre} <span className="font-normal text-text-muted">· {items.length} habitaciones</span></p>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((a) => (
                      <span key={a.id} className="inline-flex items-center gap-1 rounded-lg bg-bg-surface border border-border-color pl-2.5 pr-1 py-1 text-sm font-semibold text-text-primary">
                        {a.habitacion_numero}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => ejecutar(() => api.delete(`/limpieza/asignaciones/${a.id}`), () => `Habitación ${a.habitacion_numero} quitada del turno`)}
                          className="p-0.5 rounded text-text-muted hover:text-danger"
                          title="Quitar de este turno"
                        >
                          <X className="size-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Asignar a mano */}
            <div className="rounded-xl bg-bg-surface-2/50 border border-border-color p-3 space-y-3">
              <p className="text-sm font-bold text-text-primary">Asignar a mano</p>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm text-text-secondary">
                  A quién
                  <select value={persona} onChange={(e) => setPersona(e.target.value)} className="mt-1 block h-10 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary">
                    <option value="">Todo el turno (sin persona fija)</option>
                    {(empleados.data ?? []).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                  </select>
                </label>
                <Button
                  disabled={!turnoId || seleccion.length === 0 || busy}
                  onClick={() => ejecutar(
                    () => api.post('/limpieza/asignaciones', { turno_id: turnoId, usuario_id: persona ? Number(persona) : null, habitaciones: seleccion }),
                    (r) => `${r.asignadas} habitación(es) asignada(s)`
                  )}
                >
                  <Plus className="size-4" />Asignar {seleccion.length > 0 ? `(${seleccion.length})` : ''}
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(habitaciones.data ?? []).slice().sort((a, b) => a.numero.localeCompare(b.numero)).map((h) => {
                  const marcada = seleccion.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSeleccion((p) => (p.includes(h.id) ? p.filter((x) => x !== h.id) : [...p, h.id]))}
                      className={cn(
                        'min-w-[3rem] rounded-lg border px-2 py-1.5 text-sm font-bold transition',
                        marcada ? 'bg-accent border-accent text-text-inverse'
                          : asignadas.has(h.id) ? 'bg-bg-elevated border-border-color text-text-muted'
                          : 'bg-bg-surface border-border-color text-text-primary hover:border-accent'
                      )}
                      title={asignadas.has(h.id) ? 'Ya asignada en este turno (se puede reasignar)' : 'Sin asignar'}
                    >
                      {h.numero}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
