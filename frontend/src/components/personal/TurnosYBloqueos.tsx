// ============================================================================
// TurnosYBloqueos.tsx — 3ra pestaña de la página Personal
// UBICACIÓN: src/components/personal/TurnosYBloqueos.tsx
//
// Vista de línea de tiempo (24h) por área, con bloques de color por turno
// + edición inline de nombre/horas para el admin, con confirmación.
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Lock, Clock, Check, Pencil, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';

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

const COLOR_CICLO = [
  { bg: 'bg-accent/15', border: 'border-accent/40', text: 'text-accent', dot: 'bg-accent' },
  { bg: 'bg-info/15', border: 'border-info/40', text: 'text-info', dot: 'bg-info' },
  { bg: 'bg-success/15', border: 'border-success/40', text: 'text-success', dot: 'bg-success' },
  { bg: 'bg-warning/15', border: 'border-warning/40', text: 'text-warning', dot: 'bg-warning' },
  { bg: 'bg-pink-500/15', border: 'border-pink-500/40', text: 'text-pink-500', dot: 'bg-pink-500' },
];

function horaAMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

function formatHora12(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  const periodo = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${periodo}` : `${h12}:${String(m).padStart(2, '0')}${periodo}`;
}

function segmentosDelTurno(t: Turno): { leftPct: number; widthPct: number }[] {
  const inicio = horaAMinutos(t.hora_inicio);
  const fin = horaAMinutos(t.hora_fin);
  const TOTAL = 24 * 60;

  if (fin > inicio) {
    return [{ leftPct: (inicio / TOTAL) * 100, widthPct: ((fin - inicio) / TOTAL) * 100 }];
  }
  return [
    { leftPct: (inicio / TOTAL) * 100, widthPct: ((TOTAL - inicio) / TOTAL) * 100 },
    { leftPct: 0, widthPct: (fin / TOTAL) * 100 },
  ];
}

export function TurnosYBloqueos() {
  const turnos = useApi<Turno[]>(() => api.get('/personal/turnos'));
  const bloqueos = useApi<Bloqueo[]>(() => api.get('/personal/bloqueos'));

  const [editandoTurnoId, setEditandoTurnoId] = useState<number | null>(null);
  const [nombreEditado, setNombreEditado] = useState('');
  const [horaInicioEditada, setHoraInicioEditada] = useState('');
  const [horaFinEditada, setHoraFinEditada] = useState('');
  const [busyTurno, setBusyTurno] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const [editandoBloqueoId, setEditandoBloqueoId] = useState<number | null>(null);
  const [horaEditada, setHoraEditada] = useState('');

  function abrirEdicionTurno(t: Turno) {
    setEditandoTurnoId(t.id);
    setNombreEditado(t.nombre);
    setHoraInicioEditada(t.hora_inicio.slice(0, 5));
    setHoraFinEditada(t.hora_fin.slice(0, 5));
    setConfirmando(false);
  }

  async function confirmarGuardarTurno(id: number) {
    setBusyTurno(true);
    try {
      await api.put(`/personal/turnos/${id}`, {
        nombre: nombreEditado.trim(),
        hora_inicio: horaInicioEditada,
        hora_fin: horaFinEditada,
      });
      toast.success('Turno actualizado');
      setEditandoTurnoId(null);
      setConfirmando(false);
      turnos.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar el turno');
    } finally {
      setBusyTurno(false);
    }
  }

  async function guardarHora(b: Bloqueo) {
    try {
      await api.put(`/personal/bloqueos/${b.id}`, {
        hora_bloqueo: horaEditada,
        descripcion: b.descripcion,
      });
      toast.success('Hora de bloqueo actualizada');
      setEditandoBloqueoId(null);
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

  const marcasHora = [0, 6, 12, 18, 24];

  return (
    <div className="space-y-8">
      {Object.entries(porArea).map(([area, lista]) => (
        <div key={area}>
          <h3 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
            <Clock className="size-4 text-accent" />
            {AREA_LABEL[area] ?? area}
          </h3>

          <Card>
            <CardContent className="p-4">
              <div className="flex flex-wrap gap-x-4 gap-y-1 mb-3">
                {lista.map((t, idx) => {
                  const color = COLOR_CICLO[idx % COLOR_CICLO.length];
                  return (
                    <span key={t.id} className="flex items-center gap-1.5 text-xs text-text-secondary">
                      <span className={cn('size-2.5 rounded-full', color.dot)} />
                      {t.nombre}
                    </span>
                  );
                })}
              </div>

              <div className="relative h-4 mb-1">
                {marcasHora.map((h) => (
                  <span
                    key={h}
                    className="absolute text-[10px] text-text-muted -translate-x-1/2"
                    style={{ left: `${(h / 24) * 100}%` }}
                  >
                    {h === 0 ? '12am' : h === 12 ? '12pm' : h < 12 ? `${h}am` : `${h - 12}pm`}
                  </span>
                ))}
              </div>

              <div className="relative h-2 rounded-full bg-bg-elevated overflow-hidden mb-4">
                {marcasHora.slice(1, -1).map((h) => (
                  <div
                    key={h}
                    className="absolute top-0 bottom-0 w-px bg-border-color"
                    style={{ left: `${(h / 24) * 100}%` }}
                  />
                ))}
              </div>

              <div className="space-y-3">
                {lista.map((t, idx) => {
                  const color = COLOR_CICLO[idx % COLOR_CICLO.length];
                  const segmentos = segmentosDelTurno(t);
                  const enEdicion = editandoTurnoId === t.id;

                  return (
                    <div key={t.id}>
                      <div className="relative h-9 rounded-md bg-bg-elevated/50 mb-1.5">
                        {segmentos.map((s, i) => {
                          const esElMasAncho =
                            segmentos.length === 1 || s.widthPct >= Math.max(...segmentos.map((x) => x.widthPct));
                          return (
                            <div
                              key={i}
                              className={cn(
                                'absolute top-0 bottom-0 rounded-md border flex items-center justify-center px-2 overflow-hidden',
                                color.bg,
                                color.border
                              )}
                              style={{ left: `${s.leftPct}%`, width: `${s.widthPct}%` }}
                            >
                              {esElMasAncho && s.widthPct > 6 && (
                                <span className={cn('text-xs font-medium truncate', color.text)}>
                                  {t.nombre}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {enEdicion ? (
                        <Card className="mt-2">
                          <CardContent className="p-3">
                            {!confirmando ? (
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={nombreEditado}
                                  onChange={(e) => setNombreEditado(e.target.value)}
                                  placeholder="Nombre del turno"
                                  className="w-full rounded-md border border-border-color bg-bg-elevated px-2 py-1.5 text-sm text-text-primary"
                                  autoFocus
                                />
                                <div className="flex items-center gap-2">
                                  <input
                                    type="time"
                                    value={horaInicioEditada}
                                    onChange={(e) => setHoraInicioEditada(e.target.value)}
                                    className="flex-1 rounded-md border border-border-color bg-bg-elevated px-2 py-1.5 text-sm text-text-primary"
                                  />
                                  <span className="text-text-muted text-xs">a</span>
                                  <input
                                    type="time"
                                    value={horaFinEditada}
                                    onChange={(e) => setHoraFinEditada(e.target.value)}
                                    className="flex-1 rounded-md border border-border-color bg-bg-elevated px-2 py-1.5 text-sm text-text-primary"
                                  />
                                </div>
                                <div className="flex gap-2 pt-1">
                                  <Button
                                    size="sm"
                                    onClick={() => setConfirmando(true)}
                                    disabled={!nombreEditado.trim() || !horaInicioEditada || !horaFinEditada}
                                    className="flex-1"
                                  >
                                    <Check className="size-3.5" />
                                    Guardar
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setEditandoTurnoId(null)}>
                                    <X className="size-3.5" />
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-3">
                                <p className="text-sm text-text-primary">
                                  ¿Confirmas guardar <span className="font-medium">{nombreEditado}</span>{' '}
                                  ({horaInicioEditada} – {horaFinEditada})? Esto cambia el horario para{' '}
                                  {t.asignados.length > 0
                                    ? t.asignados.map((a) => a.usuario_nombre).join(', ')
                                    : 'este turno'}.
                                </p>
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    onClick={() => confirmarGuardarTurno(t.id)}
                                    isLoading={busyTurno}
                                    className="flex-1"
                                  >
                                    Sí, guardar
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setConfirmando(false)}
                                    disabled={busyTurno}
                                  >
                                    Volver
                                  </Button>
                                </div>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                      ) : (
                        <div className="flex items-center justify-between px-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={cn('text-xs font-medium shrink-0', color.text)}>
                              {formatHora12(t.hora_inicio)}–{formatHora12(t.hora_fin)}
                            </span>
                            <span className="text-xs text-text-muted truncate">
                              {t.asignados.length === 0
                                ? 'Sin personal asignado'
                                : t.asignados
                                    .map((a) => a.usuario_nombre + (a.es_titular ? '' : ' (suplente)'))
                                    .join(', ')}
                            </span>
                          </div>
                          <button
                            onClick={() => abrirEdicionTurno(t)}
                            className="text-text-muted hover:text-accent transition-colors shrink-0 ml-2"
                            title="Editar nombre y horario"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      ))}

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
                  {editandoBloqueoId === b.id ? (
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
                      onClick={() => { setEditandoBloqueoId(b.id); setHoraEditada(b.hora_bloqueo.slice(0, 5)); }}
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
