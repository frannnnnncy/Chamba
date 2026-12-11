// ============================================================================
// ObservacionesDeLimpieza.tsx — Lo que el personal de limpieza reportó a un área
// (Mantenimiento, Lavandería o Compras) al registrar una limpieza. Se atiende desde aquí.
// Si no hay nada pendiente (o la persona no tiene acceso a esa bandeja) no muestra nada.
// UBICACIÓN: frontend/src/components/limpieza/ObservacionesDeLimpieza.tsx
// ============================================================================

import { toast } from 'sonner';
import { Check, SprayCan } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { cn } from '../../lib/cn';

type Destino = 'mantenimiento' | 'lavanderia' | 'compras';

interface Observacion {
  id: number;
  texto: string;
  prioridad: 'normal' | 'urgente';
  creado_en: string;
  habitacion_numero: string;
  habitacion_piso: number;
  reportado_por: string | null;
}

const AREA: Record<Destino, string> = { mantenimiento: 'Mantenimiento', lavanderia: 'Lavandería', compras: 'Compras' };

function hace(fecha: string): string {
  const t = new Date(fecha.replace(' ', 'T')).getTime();
  if (isNaN(t)) return '';
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  if (min < 1440) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} d`;
}

export function ObservacionesDeLimpieza({ destino }: { destino: Destino }) {
  const { data, refetch } = useApi<Observacion[]>(() => api.get(`/limpieza/observaciones-enviadas?destino=${destino}`));

  async function atender(o: Observacion) {
    try {
      await api.post(`/limpieza/observaciones-enviadas/${o.id}/atender`, {});
      toast.success(`Listo: "${o.texto}" de la habitación ${o.habitacion_numero} atendido`);
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo marcar como atendido');
    }
  }

  const lista = data ?? [];
  if (lista.length === 0) return null;

  return (
    <div className="rounded-xl border-2 border-amber-500 bg-amber-500/10 p-4 space-y-3">
      <p className="flex items-center gap-2 font-bold text-text-primary">
        <SprayCan className="size-5 text-amber-500" />
        Avisos del personal de limpieza para {AREA[destino]}
        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-900 text-xs font-extrabold">{lista.length}</span>
      </p>
      <div className="space-y-2">
        {lista.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-bg-surface border border-border-color px-3 py-2">
            <span className={cn('size-10 rounded-lg flex items-center justify-center text-sm font-extrabold shrink-0', o.prioridad === 'urgente' ? 'bg-red-600 text-white' : 'bg-amber-500 text-slate-900')}>
              {o.habitacion_numero}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-text-primary">
                {o.texto}
                {o.prioridad === 'urgente' && <span className="ml-2 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase">Urgente</span>}
              </p>
              <p className="text-xs text-text-muted">Piso {o.habitacion_piso} · reportó {o.reportado_por ?? 'limpieza'} · {hace(o.creado_en)}</p>
            </div>
            <button
              type="button"
              onClick={() => atender(o)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:brightness-110"
            >
              <Check className="size-4" />Atendido
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
