// ============================================================================
// GraficosPorTurno.tsx — Ventas por turno + Rendimiento del personal por turno
// UBICACIÓN: frontend/src/components/dashboard/GraficosPorTurno.tsx
// Se inserta en AdminDashboard.tsx
// ============================================================================

import { TrendingUp, Users2 } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { cn } from '../../lib/cn';

interface VentaTurno {
  turno_id: number;
  turno_nombre: string;
  total: number;
}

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

export function GraficosPorTurno() {
  const ventas = useApi<VentaTurno[]>(() => api.get('/calendario/ventas-por-turno'));
  const personal = useApi<ResumenPersonalData>(() => api.get('/calendario/resumen-personal'));

  const maxVenta = Math.max(1, ...(ventas.data ?? []).map((v) => v.total));

  const rendimientoTurnos = [
    ...(personal.data?.recepcion ?? []).map((t) => ({ ...t, area: 'Recepción' })),
    ...(personal.data?.limpieza ?? []).map((t) => ({ ...t, area: 'Limpieza' })),
    ...(personal.data?.lavanderia ?? []).map((t) => ({ ...t, area: 'Lavandería' })),
  ];

  return (
    <div className="grid md:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="size-4 text-accent" />
            Ventas por turno (hoy)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {ventas.loading ? (
            <div className="h-40 rounded bg-bg-elevated animate-pulse" />
          ) : (
            <div className="flex items-end justify-around gap-3 h-40">
              {(ventas.data ?? []).map((v) => {
                const alturaPct = maxVenta > 0 ? (v.total / maxVenta) * 100 : 0;
                return (
                  <div key={v.turno_id} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                    <span className="text-xs font-semibold text-text-primary tabular-nums">
                      S/ {v.total.toFixed(0)}
                    </span>
                    <div
                      className="w-full max-w-12 rounded-t-md bg-accent transition-all"
                      style={{ height: `${Math.max(alturaPct, 3)}%` }}
                    />
                    <span className="text-[11px] text-text-muted text-center">{v.turno_nombre}</span>
                  </div>
                );
              })}
              {(ventas.data ?? []).length === 0 && (
                <p className="text-sm text-text-muted self-center">Sin datos de turnos.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users2 className="size-4 text-accent" />
            Rendimiento por turno (hoy)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {personal.loading ? (
            <div className="h-40 rounded bg-bg-elevated animate-pulse" />
          ) : (
            <div className="space-y-2.5 max-h-40 overflow-y-auto pr-1">
              {rendimientoTurnos.map((t) => {
                const pct = t.total > 0 ? Math.min(100, (t.hechos / t.total) * 100) : 0;
                const completo = t.total > 0 && t.hechos >= t.total;
                return (
                  <div key={`${t.area}-${t.turno_id}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-text-secondary">
                        {t.area} · {t.turno_nombre}
                      </span>
                      <span className={cn('text-xs font-semibold tabular-nums', completo ? 'text-success' : 'text-text-primary')}>
                        {t.hechos}/{t.total}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-bg-elevated overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', completo ? 'bg-success' : 'bg-accent')}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {rendimientoTurnos.length === 0 && (
                <p className="text-sm text-text-muted">Sin datos de personal.</p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
