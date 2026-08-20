// ============================================================================
// ChecklistLavanderia.tsx — checklist diario de lavandería, con notas por
// ítem. Se inserta en MiTurno.tsx, visible solo para el rol lavandería.
// UBICACIÓN: frontend/src/components/dashboard/ChecklistLavanderia.tsx
// ============================================================================

import { useState } from 'react';
import { CheckSquare, Check, Loader2, MessageSquare } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { ObservacionTurno } from '../shared/ObservacionTurno';
import { cn } from '../../lib/cn';

interface ItemLavanderia {
  item_id: number;
  etiqueta: string;
  completado: boolean;
  notas: string | null;
}

interface ChecklistLavanderiaData {
  turno_id: number | null;
  turno_nombre: string | null;
  items: ItemLavanderia[];
}

export function ChecklistLavanderia() {
  const { data, loading, refetch } = useApi<ChecklistLavanderiaData>(() =>
    api.get('/lavanderia-checklist/hoy')
  );
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notaAbierta, setNotaAbierta] = useState<number | null>(null);
  const [textoNota, setTextoNota] = useState('');

  if (loading || !data || !data.turno_id) return null;

  const total = data.items.length;
  const hechos = data.items.filter((i) => i.completado).length;
  const completo = hechos === total;

  async function marcar(item: ItemLavanderia, notas?: string) {
    setBusyId(item.item_id);
    try {
      await api.post('/lavanderia-checklist/marcar', {
        turno_id: data!.turno_id,
        item_id: item.item_id,
        completado: !item.completado,
        ...(notas !== undefined ? { notas } : {}),
      });
      refetch();
    } finally {
      setBusyId(null);
    }
  }

  async function guardarNota(item: ItemLavanderia) {
    setBusyId(item.item_id);
    try {
      await api.post('/lavanderia-checklist/marcar', {
        turno_id: data!.turno_id,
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
            Checklist de lavandería — {data.turno_nombre}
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
          {data.items.map((item) => (
            <div key={item.item_id}>
              <button
                type="button"
                onClick={() => marcar(item)}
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

        <ObservacionTurno area="lavanderia" turnoId={data.turno_id} className="mt-3" />
      </CardContent>
    </Card>
  );
}
