// ============================================================================
// ReportesPersonal.tsx — Reporte de rendimiento del personal
// UBICACIÓN: frontend/src/pages/ReportesPersonal.tsx
// ============================================================================

import { useState } from 'react';
import { Users2, Loader2, Download, ChevronLeft, ChevronRight, LogIn } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { cn } from '../lib/cn';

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

export default function ReportesPersonalPage() {
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const { data, loading, error } = useApi<SesionDetalle[]>(
    () => api.get(`/reportes-personal/detalle?fecha=${fecha}`),
    { immediate: true }
  );

  function cambiarDia(delta: number) {
    const d = new Date(fecha + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    setFecha(d.toISOString().slice(0, 10));
  }

  const sesiones = data ?? [];
  const maxMonto = Math.max(1, ...sesiones.filter((s) => s.area === 'recepcion').map((s) => s.monto_generado ?? 0));
  const maxHabs = Math.max(1, ...sesiones.filter((s) => s.area === 'limpieza').map((s) => s.habitaciones_limpiadas ?? 0));

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Reportes de Personal" subtitle="Sesiones registradas y productividad real por turno" />

      <div className="p-4 md:p-6 space-y-4">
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
    </div>
  );
}
