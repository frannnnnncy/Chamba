// ============================================================================
// TurnosYBloqueos.tsx — 3ra pestaña de la página Personal
// UBICACIÓN: src/components/personal/TurnosYBloqueos.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Lock, Clock, Check } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';

interface Asignado {
  usuario_id: number;
  usuario_nombre: string;
  dia_semana: string | null;
  es_titular: number;
  observaciones: string | null;
}

interface Turno {
  id: number;
  area: 'recepcion' | 'limpieza' | 'lavanderia';
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  orden: number;
  asignados: Asignado[];
}

interface Bloqueo {
  id: number;
  hora_bloqueo: string;
  descripcion: string | null;
  area: string;
  turno_nombre: string;
}

const AREA_LABEL: Record<string, string> = {
  recepcion: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

export function TurnosYBloqueos() {
  const turnos = useApi<Turno[]>(() => api.get('/personal/turnos'));
  const bloqueos = useApi<Bloqueo[]>(() => api.get('/personal/bloqueos'));
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [horaEditada, setHoraEditada] = useState('');

  async function guardarHora(b: Bloqueo) {
    try {
      await api.put(`/personal/bloqueos/${b.id}`, {
        hora_bloqueo: horaEditada,
        descripcion: b.descripcion,
      });
      toast.success('Hora de bloqueo actualizada');
      setEditandoId(null);
      bloqueos.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al guardar');
    }
  }

  if (turnos.loading || bloqueos.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const porArea = (turnos.data ?? []).reduce<Record<string, Turno[]>>((acc, t) => {
    (acc[t.area] ??= []).push(t);
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      {/* Turnos por área */}
      {Object.entries(porArea).map(([area, lista]) => (
        <div key={area}>
          <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-2">
            <Clock className="size-4 text-accent" />
            {AREA_LABEL[area] ?? area}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((t) => (
              <Card key={t.id}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-text-primary">{t.nombre}</p>
                    <span className="text-xs text-text-muted tabular-nums">
                      {t.hora_inicio.slice(0, 5)} – {t.hora_fin.slice(0, 5)}
                    </span>
                  </div>
                  {t.asignados.length === 0 ? (
                    <p className="text-xs text-text-muted">Sin personal asignado</p>
                  ) : (
                    <ul className="space-y-1">
                      {t.asignados.map((a, i) => (
                        <li key={i} className="text-xs text-text-secondary flex items-center justify-between">
                          <span>
                            {a.usuario_nombre}
                            {a.dia_semana && <span className="text-text-muted"> · {a.dia_semana}</span>}
                          </span>
                          {!a.es_titular && (
                            <span className="rounded-full bg-info/10 px-2 py-0.5 text-[10px] text-info">suplente</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}

      {/* Bloqueos de sistema */}
      <div>
        <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-2">
          <Lock className="size-4 text-warning" />
          Bloqueos de sistema
        </h3>
        <p className="text-xs text-text-muted mb-3">
          Toca la hora para editarla — se puede ajustar cuando cambien los turnos.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(bloqueos.data ?? []).map((b) => (
            <Card key={b.id} className="border-warning/30">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-1">
                  {editandoId === b.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="time"
                        value={horaEditada}
                        onChange={(e) => setHoraEditada(e.target.value)}
                        className="rounded-md border border-border-color bg-bg-elevated px-2 py-1 text-sm text-text-primary"
                        autoFocus
                      />
                      <button onClick={() => guardarHora(b)} className="text-success hover:opacity-70">
                        <Check className="size-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setEditandoId(b.id); setHoraEditada(b.hora_bloqueo.slice(0, 5)); }}
                      className="text-lg font-semibold text-warning tabular-nums hover:opacity-70"
                      title="Click para editar la hora"
                    >
                      {b.hora_bloqueo.slice(0, 5)}
                    </button>
                  )}
                  <span className="text-xs text-text-muted">{AREA_LABEL[b.area] ?? b.area} · {b.turno_nombre}</span>
                </div>
                {b.descripcion && <p className="text-xs text-text-secondary">{b.descripcion}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
