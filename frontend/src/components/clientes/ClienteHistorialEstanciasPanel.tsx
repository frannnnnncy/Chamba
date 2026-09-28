// ============================================================================
// ClienteHistorialEstanciasPanel.tsx — historial de estancias de un cliente
// (búsqueda por DNI ya existe en Clientes.tsx; esto muestra el detalle de
// cada estancia una vez encontrado el cliente).
// UBICACIÓN: frontend/src/components/clientes/ClienteHistorialEstanciasPanel.tsx
// ============================================================================

import { BedDouble, Calendar } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { ESTADO_RESERVA_LABEL, TIPO_HABITACION_LABEL } from '../../types';
import type { Reserva } from '../../types';
import { cn } from '../../lib/cn';

const ESTADO_COLOR: Record<string, string> = {
  activa: 'bg-info/15 text-info',
  check_out: 'bg-success/15 text-success',
  cancelada: 'bg-danger/15 text-danger',
  fecha_abierta: 'bg-purple-500/15 text-purple-400',
  no_show: 'bg-bg-elevated text-text-secondary',
};

export function ClienteHistorialEstanciasPanel({ clienteId }: { clienteId: number }) {
  const { data, loading } = useApi<Reserva[]>(() => api.get(`/reservas?cliente_id=${clienteId}`));
  const reservas = (data ?? []).slice().sort((a, b) => b.fecha_check_in.localeCompare(a.fecha_check_in));

  return (
    <div>
      <h3 className="text-xs font-semibold text-accent uppercase tracking-wide mb-2">
        Historial de estancias
      </h3>

      {loading && <p className="text-xs text-text-muted">Cargando...</p>}

      {!loading && reservas.length === 0 && (
        <p className="text-xs text-text-muted">Sin estancias registradas todavía.</p>
      )}

      {!loading && reservas.length > 0 && (
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {reservas.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-bg-elevated border border-border-color">
              <div className="flex items-center gap-2 min-w-0">
                <BedDouble className="size-3.5 text-accent shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-text-primary truncate">
                    Hab. {r.habitacion_numero} · {TIPO_HABITACION_LABEL[r.habitacion_tipo]}
                  </p>
                  <p className="text-[11px] text-text-muted flex items-center gap-1">
                    <Calendar className="size-3" />
                    {new Date(r.fecha_check_in).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {r.fecha_check_out && ` — ${new Date(r.fecha_check_out).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' })}`}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className={cn('block text-xs font-medium px-2 py-0.5 rounded-full mb-1', ESTADO_COLOR[r.estado])}>
                  {ESTADO_RESERVA_LABEL[r.estado]}
                </span>
                <span className="text-xs text-text-secondary tabular-nums">S/ {Number(r.precio_total).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
