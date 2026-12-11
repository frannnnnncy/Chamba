import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, X, ListPlus, ChevronDown, ChevronUp } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { confirmar } from '../dialogs/ConfirmDialog';

interface Actividad { id: number; nombre: string; periodicidad: 'mensual' | 'semestral' | 'anual'; descripcion: string | null }
const FREQ = { mensual: 'Cada mes', semestral: 'Cada 6 meses', anual: 'Cada año' } as const;

/** El administrador agrega, cambia y quita las actividades que luego le salen al personal de limpieza */
export function CatalogoActividades({ onCambio }: { onCambio: () => void }) {
  const { data, refetch } = useApi<Actividad[]>(() => api.get('/mantenimiento/tareas'));
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [freq, setFreq] = useState<Actividad['periodicidad']>('mensual');
  const [busy, setBusy] = useState(false);

  async function agregar() {
    if (nombre.trim().length < 3) { toast.error('Escribe el nombre de la actividad'); return; }
    setBusy(true);
    try {
      await api.post('/mantenimiento/tareas', { nombre: nombre.trim(), periodicidad: freq });
      toast.success('Actividad agregada: ya les sale al personal según la fecha');
      setNombre('');
      refetch(); onCambio();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo agregar');
    } finally { setBusy(false); }
  }

  async function quitar(a: Actividad) {
    if (!(await confirmar(`¿Quitar la actividad "${a.nombre}"? Dejará de pedirse (se conserva el historial).`))) return;
    try { await api.delete(`/mantenimiento/tareas/${a.id}`); refetch(); onCambio(); toast.success('Actividad quitada'); }
    catch (e) { toast.error(e instanceof ApiError ? e.message : 'No se pudo quitar'); }
  }

  return (
    <div className="rounded-xl border border-border-color bg-bg-surface">
      <button type="button" onClick={() => setAbierto((v) => !v)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 font-semibold text-text-primary"><ListPlus className="size-4 text-accent" />Actividades que se piden al personal ({(data ?? []).length}) · agregar o quitar</span>
        {abierto ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>
      {abierto && (
        <div className="px-4 pb-4 space-y-3 border-t border-border-color pt-3">
          <div className="flex flex-wrap gap-2">
            {(data ?? []).map((a) => (
              <span key={a.id} className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full border border-border-color bg-bg-elevated text-sm">
                <span className="font-medium text-text-primary">{a.nombre}</span><span className="text-xs text-text-muted">{FREQ[a.periodicidad]}</span>
                <button type="button" onClick={() => quitar(a)} className="size-6 rounded-full hover:bg-danger/15 text-text-muted hover:text-danger flex items-center justify-center" aria-label={`Quitar ${a.nombre}`}><X className="size-3.5" /></button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[14rem]">
              <label className="text-xs text-text-muted" htmlFor="act-nombre">Nueva actividad</label>
              <Input id="act-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') agregar(); }} placeholder="Ej. Limpiar el aire acondicionado" className="mt-1" />
            </div>
            <div>
              <label className="text-xs text-text-muted" htmlFor="act-freq">Cada cuánto</label>
              <select id="act-freq" value={freq} onChange={(e) => setFreq(e.target.value as Actividad['periodicidad'])} className="mt-1 h-10 rounded-md bg-bg-elevated border border-border-color px-3 text-sm text-text-primary">
                {(Object.keys(FREQ) as Array<Actividad['periodicidad']>).map((k) => <option key={k} value={k}>{FREQ[k]}</option>)}
              </select>
            </div>
            <Button onClick={agregar} isLoading={busy}><Plus className="size-4" />Agregar</Button>
          </div>
        </div>
      )}
    </div>
  );
}
