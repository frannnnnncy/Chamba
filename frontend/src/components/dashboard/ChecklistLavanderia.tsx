// ============================================================================
// ChecklistLavanderia.tsx — checklist diario de lavandería, con notas por
// ítem. Se inserta en MiTurno.tsx, visible solo para el rol lavandería.
// UBICACIÓN: frontend/src/components/dashboard/ChecklistLavanderia.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { CheckSquare, Check, Loader2, MessageSquare, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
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

  // Borrador local: los toggles/notas solo se mandan al servidor cuando se
  // pulsa "Guardar cambios", así nada se pierde ni se desmarca solo mientras
  // se está llenando el checklist.
  const [draft, setDraft] = useState<ItemLavanderia[]>([]);
  const [notaAbierta, setNotaAbierta] = useState<number | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (data?.turno_id) setDraft(data.items);
  }, [data?.turno_id, data?.items]);

  if (loading || !data || !data.turno_id) return null;

  const total = draft.length;
  const hechos = draft.filter((i) => i.completado).length;
  const completo = total > 0 && hechos === total;
  const hayCambios = JSON.stringify(draft) !== JSON.stringify(data.items);

  function toggle(itemId: number) {
    setDraft((prev) =>
      prev.map((i) => (i.item_id === itemId ? { ...i, completado: !i.completado } : i))
    );
  }

  function actualizarNota(itemId: number, notas: string) {
    setDraft((prev) => prev.map((i) => (i.item_id === itemId ? { ...i, notas } : i)));
  }

  async function guardarCambios() {
    setGuardando(true);
    try {
      await Promise.all(
        draft.map((item) =>
          api.post('/lavanderia-checklist/marcar', {
            turno_id: data!.turno_id,
            item_id: item.item_id,
            completado: item.completado,
            notas: item.notas,
          })
        )
      );
      toast.success('Checklist guardado');
      setNotaAbierta(null);
      refetch();
    } catch {
      toast.error('No se pudo guardar el checklist');
    } finally {
      setGuardando(false);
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
          {draft.map((item) => (
            <div key={item.item_id}>
              <button
                type="button"
                onClick={() => toggle(item.item_id)}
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
                    setNotaAbierta(notaAbierta === item.item_id ? null : item.item_id);
                  }}
                  className={cn('shrink-0', item.notas ? 'text-accent' : 'text-text-muted hover:text-accent')}
                  title="Agregar observación a este ítem"
                >
                  <MessageSquare className="size-3.5" />
                </span>
              </button>

              {notaAbierta === item.item_id && (
                <div className="mt-1 ml-6 flex gap-1.5">
                  <input
                    type="text"
                    value={item.notas ?? ''}
                    onChange={(e) => actualizarNota(item.item_id, e.target.value)}
                    placeholder="Observación de este punto..."
                    className="flex-1 px-2 py-1 rounded-md border border-border-color bg-bg-surface text-xs text-text-primary"
                    autoFocus
                    onKeyDown={(e) => e.key === 'Enter' && setNotaAbierta(null)}
                  />
                  <button
                    onClick={() => setNotaAbierta(null)}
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

        <Button
          size="sm"
          onClick={guardarCambios}
          disabled={!hayCambios}
          isLoading={guardando}
          className="w-full mt-3"
        >
          {guardando ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {hayCambios ? 'Guardar cambios' : 'Sin cambios por guardar'}
        </Button>

        <ObservacionTurno area="lavanderia" turnoId={data.turno_id} className="mt-3" />
      </CardContent>
    </Card>
  );
}
