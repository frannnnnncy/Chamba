// ============================================================================
// ClienteIncidentesPanel.tsx — historial de notas/incidentes de recepción
// sobre un cliente (para saber si conviene volver a recibirlo).
// UBICACIÓN: frontend/src/components/clientes/ClienteIncidentesPanel.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';
import { confirmar } from '../dialogs/ConfirmDialog';

interface Incidente {
  id: number;
  tipo: 'nota' | 'incidente';
  descripcion: string;
  creado_en: string;
  creado_por_nombre: string | null;
}

export function ClienteIncidentesPanel({ clienteId }: { clienteId: number }) {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';
  const { data, loading, refetch } = useApi<Incidente[]>(() =>
    api.get(`/clientes/${clienteId}/incidentes`)
  );
  const [formAbierto, setFormAbierto] = useState(false);
  const [tipo, setTipo] = useState<'nota' | 'incidente'>('nota');
  const [descripcion, setDescripcion] = useState('');
  const [busy, setBusy] = useState(false);

  const incidentes = data ?? [];

  async function guardar() {
    if (!descripcion.trim()) {
      toast.error('Escribe una descripción'); return;
    }
    setBusy(true);
    try {
      await api.post(`/clientes/${clienteId}/incidentes`, { tipo, descripcion: descripcion.trim() });
      toast.success(tipo === 'incidente' ? 'Incidente registrado' : 'Nota registrada');
      setDescripcion('');
      setTipo('nota');
      setFormAbierto(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  async function eliminar(id: number) {
    if (!(await confirmar('¿Eliminar este registro?'))) return;
    try {
      await api.delete(`/clientes/incidentes/${id}`);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs font-semibold text-accent uppercase tracking-wide">
          Notas e incidentes de recepción
        </h3>
        <Button size="sm" variant="outline" onClick={() => setFormAbierto((v) => !v)}>
          <Plus className="size-3.5" />Agregar
        </Button>
      </div>

      {formAbierto && (
        <div className="mb-3 p-3 bg-bg-elevated rounded-md space-y-2">
          <div className="flex gap-2">
            <button type="button" onClick={() => setTipo('nota')}
              className={cn('flex-1 py-1.5 rounded-md border text-xs font-medium transition',
                tipo === 'nota' ? 'bg-accent/15 border-accent/50 text-accent' : 'bg-bg-surface border-border-color text-text-secondary'
              )}
            >
              Nota general
            </button>
            <button type="button" onClick={() => setTipo('incidente')}
              className={cn('flex-1 py-1.5 rounded-md border text-xs font-medium transition',
                tipo === 'incidente' ? 'bg-danger/15 border-danger/50 text-danger' : 'bg-bg-surface border-border-color text-text-secondary'
              )}
            >
              ⚠ Incidente
            </button>
          </div>
          <textarea
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            placeholder={tipo === 'incidente' ? 'Ej: Causó daños al mobiliario de la habitación 12...' : 'Ej: Suele pedir cama extra...'}
            className="w-full px-2.5 py-2 rounded-md border border-border-color bg-bg-surface text-sm text-text-primary resize-none"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setFormAbierto(false)} disabled={busy}>Cancelar</Button>
            <Button size="sm" onClick={guardar} isLoading={busy}>Guardar</Button>
          </div>
        </div>
      )}

      {loading && <p className="text-xs text-text-muted">Cargando...</p>}

      {!loading && incidentes.length === 0 && (
        <p className="text-xs text-text-muted">Sin notas ni incidentes registrados.</p>
      )}

      {!loading && incidentes.length > 0 && (
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {incidentes.map((i) => (
            <div
              key={i.id}
              className={cn(
                'p-2.5 rounded-md border text-sm',
                i.tipo === 'incidente' ? 'bg-danger/5 border-danger/30' : 'bg-bg-elevated border-border-color'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {i.tipo === 'incidente'
                    ? <AlertTriangle className="size-3.5 text-danger shrink-0" />
                    : <MessageSquare className="size-3.5 text-text-muted shrink-0" />}
                  <span className={cn('text-xs font-semibold', i.tipo === 'incidente' ? 'text-danger' : 'text-text-secondary')}>
                    {i.tipo === 'incidente' ? 'Incidente' : 'Nota'}
                  </span>
                </div>
                {esAdmin && (
                  <button onClick={() => eliminar(i.id)} className="text-text-muted hover:text-danger shrink-0">
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <p className="text-text-primary mt-1 whitespace-pre-wrap">{i.descripcion}</p>
              <p className="text-[11px] text-text-muted mt-1">
                {i.creado_por_nombre ?? 'Desconocido'} · {new Date(i.creado_en).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
