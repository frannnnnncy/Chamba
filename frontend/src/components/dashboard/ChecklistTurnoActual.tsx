// ============================================================================
// ChecklistTurnoActual.tsx — checklist de HOY, solo del turno que está
// corriendo ahora mismo (no los 4 juntos). Se inserta en RecepcionDashboard.
// UBICACIÓN: frontend/src/components/dashboard/ChecklistTurnoActual.tsx
// ============================================================================

import { useState } from 'react';
import { CheckSquare, Check, Loader2, MessageSquare } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { ObservacionTurno } from '../shared/ObservacionTurno';
import { cn } from '../../lib/cn';

interface ChecklistItem {
  item_id: number;
  etiqueta: string;
  completado: boolean;
  notas: string | null;
  completado_por_nombre: string | null;
}

interface TurnoChecklist {
  turno_id: number;
  turno_nombre: string;
  hora_inicio: string; // 'HH:MM:SS'
  hora_fin: string;
  items: ChecklistItem[];
}

function turnoActivoAhora(t: TurnoChecklist): boolean {
  const ahora = new Date();
  const horaActual = ahora.toTimeString().slice(0, 8);
  const cruzaMedianoche = t.hora_inicio > t.hora_fin;
  return cruzaMedianoche
    ? horaActual >= t.hora_inicio || horaActual < t.hora_fin
    : horaActual >= t.hora_inicio && horaActual < t.hora_fin;
}

export function ChecklistTurnoActual() {
  const { data, loading, refetch } = useApi(() =>
    api.get<TurnoChecklist[]>('/recepcion/checklist/hoy')
  );
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notaAbierta, setNotaAbierta] = useState<number | null>(null);
  const [textoNota, setTextoNota] = useState('');

  if (loading || !data) return null;

  const turno = data.find(turnoActivoAhora);
  if (!turno) return null; // fuera de cualquier ventana de turno definida

  const total = turno.items.length;
  const hechos = turno.items.filter((i) => i.completado).length;
  const completo = hechos === total;

  async function marcar(itemId: number, completadoActual: boolean, notas?: string) {
    setBusyId(itemId);
    try {
      await api.post('/recepcion/checklist/marcar', {
        turno_id: turno!.turno_id,
        item_id: itemId,
        completado: !completadoActual,
        ...(notas !== undefined ? { notas } : {}),
      });
      refetch();
    } finally {
      setBusyId(null);
    }
  }

  async function guardarNota(item: ChecklistItem) {
    setBusyId(item.item_id);
    try {
      await api.post('/recepcion/checklist/marcar', {
        turno_id: turno!.turno_id,
        item_id: item.item_id,
        completado: item.completado,
        notas: textoNota,
      });
      setNotaAbierta(null);
      refetch();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className={cn('border', completo ? 'border-success/40' : 'border-warning/40')}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
            <CheckSquare className="size-4 text-accent" />
            Checklist de tu turno — {turno.turno_nombre}
          </p>
          <span
            className={cn(
              'text-xs font-medium px-2 py-0.5 rounded-full',
              completo ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
            )}
          >
            {hechos} / {total}
          </span>
        </div>

        <div className="grid gap-1.5">
          {turno.items.map((item) => (
            <div key={item.item_id}>
              <button
                type="button"
                onClick={() => marcar(item.item_id, item.completado)}
                disabled={busyId === item.item_id}
                className={cn(
                  'w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-md text-sm transition-colors',
                  item.completado
                    ? 'bg-success/10 text-text-primary'
                    : 'bg-bg-elevated text-text-secondary hover:text-text-primary'
                )}
              >
                <span
                  className={cn(
                    'flex items-center justify-center size-4 rounded shrink-0 border',
                    item.completado ? 'bg-success border-success text-white' : 'border-border-color'
                  )}
                >
                  {item.completado && <Check className="size-3" />}
                </span>
                <span className="flex-1">{item.etiqueta}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTextoNota(item.notas ?? '');
                    setNotaAbierta(notaAbierta === item.item_id ? null : item.item_id);
                  }}
                  className={cn('shrink-0', item.notas ? 'text-accent' : 'text-text-muted hover:text-accent')}
                  title="Agregar observación a este ítem"
                >
                  <MessageSquare className="size-3.5" />
                </span>
                {busyId === item.item_id && <Loader2 className="size-3.5 animate-spin shrink-0" />}
              </button>

              {notaAbierta === item.item_id && (
                <div className="mt-1 ml-6 flex gap-1.5">
                  <input
                    type="text"
                    value={textoNota}
                    onChange={(e) => setTextoNota(e.target.value)}
                    placeholder="Observación de este punto..."
                    className="flex-1 px-2 py-1 rounded-md border border-border-color bg-bg-surface text-xs text-text-primary"
                    autoFocus
                    onKeyDown={(e) => e.key === 'Enter' && guardarNota(item)}
                  />
                  <button
                    onClick={() => guardarNota(item)}
                    className="px-2 py-1 rounded-md bg-accent/15 text-accent text-xs font-medium"
                  >
                    OK
                  </button>
                </div>
              )}

              {item.notas && notaAbierta !== item.item_id && (
                <p className="text-[11px] text-text-muted ml-6 mt-0.5 italic">"{item.notas}"</p>
              )}
            </div>
          ))}
        </div>

        <ObservacionTurno area="recepcion" turnoId={turno.turno_id} className="mt-3" />
      </CardContent>
    </Card>
  );
}
