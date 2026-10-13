// ============================================================================
// MiTurno.tsx — vista de solo lectura de turnos y horarios
// UBICACIÓN: frontend/src/pages/MiTurno.tsx
//
// Si el usuario que consulta es titular o suplente hoy de algún turno, se le
// muestra un aviso personal destacado (clave para el personal de reemplazo).
// ============================================================================

import { Clock, Users, Loader2, AlertTriangle, UserCheck } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { ChecklistLavanderia } from '../components/dashboard/ChecklistLavanderia';
import { ObservacionTurno } from '../components/shared/ObservacionTurno';
import { ComunicadosPanel } from '../components/shared/ComunicadosPanel';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';

interface TurnoConEquipo {
  id: number;
  area: 'limpieza' | 'lavanderia' | 'recepcion';
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  orden: number;
  personal_asignado: string | null;
  soy_titular: boolean;
  soy_suplente_hoy: boolean;
}

const AREA_LABEL: Record<string, string> = {
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
  recepcion: 'Recepción',
};

function formatHora(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  const periodo = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${periodo}` : `${h12}:${String(m).padStart(2, '0')} ${periodo}`;
}

function esMiTurnoAhora(t: TurnoConEquipo): boolean {
  const ahora = new Date().toTimeString().slice(0, 8);
  const cruzaMedianoche = t.hora_inicio > t.hora_fin;
  return cruzaMedianoche
    ? ahora >= t.hora_inicio || ahora < t.hora_fin
    : ahora >= t.hora_inicio && ahora < t.hora_fin;
}

export default function MiTurnoPage() {
  const { user } = useAuth();
  const { data, loading, error } = useApi<TurnoConEquipo[]>(() => api.get('/turnos/mi-equipo'));

  const soloUnArea = user?.rol === 'limpieza' || user?.rol === 'lavanderia';
  const turnosMios = (data ?? []).filter((t) => t.soy_titular || t.soy_suplente_hoy);
  const turnoReemplazoHoy = turnosMios.find((t) => t.soy_suplente_hoy && !t.soy_titular);

  return (
    <div className="flex-1 flex flex-col">
      <Header
        title="Turnos y Horarios"
        description={soloUnArea ? 'Tu equipo y horario de trabajo' : 'Horarios de limpieza y lavandería'}
      />

      <div className="p-4 md:p-6">
        {loading && (
          <div className="flex items-center justify-center py-16 text-text-secondary">
            <Loader2 className="size-6 animate-spin" />
          </div>
        )}

        {error && (
          <Card className="border-danger/30 bg-danger/5">
            <CardContent className="flex items-center gap-2 py-4 text-sm text-danger">
              <AlertTriangle className="size-4 shrink-0" />
              {error}
            </CardContent>
          </Card>
        )}

        {!loading && !error && (
          <div className="grid grid-cols-1 gap-6">
            <ComunicadosPanel />

            {user?.rol === 'lavanderia' && <ChecklistLavanderia />}

            {user?.rol === 'limpieza' && (() => {
              const miTurno = (data ?? []).find(
                (t) => t.area === 'limpieza' && (t.soy_titular || t.soy_suplente_hoy) && esMiTurnoAhora(t)
              );
              return miTurno ? <ObservacionTurno area="limpieza" turnoId={miTurno.id} /> : null;
            })()}

            {turnoReemplazoHoy && (
              <Card className="border-accent/50 bg-accent/10">
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="size-9 rounded-full bg-accent/20 flex items-center justify-center shrink-0">
                    <UserCheck className="size-4 text-accent" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      Hoy te toca cubrir el turno {turnoReemplazoHoy.nombre}
                    </p>
                    <p className="text-xs text-text-secondary">
                      {formatHora(turnoReemplazoHoy.hora_inicio)} – {formatHora(turnoReemplazoHoy.hora_fin)} · Reemplazo
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {Object.entries(
              (data ?? []).reduce<Record<string, TurnoConEquipo[]>>((acc, t) => {
                (acc[t.area] ??= []).push(t);
                return acc;
              }, {})
            ).map(([area, lista]) => (
              <div key={area}>
                {!soloUnArea && (
                  <h2 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-2">
                    <Users className="size-4 text-accent" />
                    {AREA_LABEL[area] ?? area}
                  </h2>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {lista.map((t) => {
                    const activo = esMiTurnoAhora(t);
                    const esMio = t.soy_titular || t.soy_suplente_hoy;
                    return (
                      <Card
                        key={t.id}
                        className={cn(
                          activo && 'border-accent/50 bg-accent/5',
                          esMio && !activo && 'border-success/40'
                        )}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between mb-2 gap-2">
                            <p className="text-base font-semibold text-text-primary">{t.nombre}</p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {esMio && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-success/15 text-success">
                                  {t.soy_titular ? 'Tu turno' : 'Tu reemplazo'}
                                </span>
                              )}
                              {activo && (
                                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                                  Ahora
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="flex items-center gap-1.5 text-sm text-text-secondary mb-3">
                            <Clock className="size-3.5" />
                            {formatHora(t.hora_inicio)} – {formatHora(t.hora_fin)}
                          </p>
                          <p className="text-xs text-text-muted">
                            {t.personal_asignado ? t.personal_asignado : 'Sin personal asignado'}
                          </p>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}

            {(data ?? []).length === 0 && (
              <Card>
                <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                  <AlertTriangle className="size-5 text-warning" />
                  <p className="text-sm text-text-secondary">No hay turnos configurados todavía.</p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
