import { useState } from 'react';
import { toast } from 'sonner';
import { Wrench, Check, Loader2, CalendarClock } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { cn } from '../../lib/cn';

interface Tarea {
  habitacion_id: number;
  habitacion_numero: string;
  tarea_id: number;
  tarea_nombre: string;
  periodicidad: 'mensual' | 'semestral' | 'anual';
  fecha_proxima: string | null;
  vencido: boolean;
  asignada: boolean;
}

const FREQ = { mensual: 'cada mes', semestral: 'cada 6 meses', anual: 'cada año' } as const;

function fechaCorta(s: string | null): string {
  if (!s) return 'nunca registrada';
  const d = new Date(s.slice(0, 10) + 'T00:00:00');
  return d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
}

/** Actividades de mantenimiento que le tocan HOY al personal de limpieza (según sus habitaciones y la fecha) */
export function MisTareasMantenimiento() {
  const { data, loading, error, refetch } = useApi<Tarea[]>(() => api.get('/mantenimiento/mis-tareas'));
  const [busy, setBusy] = useState<string | null>(null);
  const [verTodas, setVerTodas] = useState(false);

  async function hecha(t: Tarea) {
    const clave = `${t.habitacion_id}-${t.tarea_id}`;
    setBusy(clave);
    try {
      await api.post('/mantenimiento/registro', { habitacion_id: t.habitacion_id, tarea_id: t.tarea_id });
      toast.success(`✓ ${t.tarea_nombre} · habitación ${t.habitacion_numero} registrada`);
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo registrar');
    } finally {
      setBusy(null);
    }
  }

  if (loading && !data) return <div className="flex justify-center py-6"><Loader2 className="size-5 text-accent animate-spin" /></div>;
  if (error || !data || data.length === 0) return null;
  const LIMITE = 5;
  const visibles = verTodas ? data : data.slice(0, LIMITE);

  return (
    <section className="rounded-xl border-2 border-info/40 bg-info/5 p-4 space-y-3">
      <div>
        <h2 className="text-base font-bold text-text-primary flex items-center gap-2"><Wrench className="size-5 text-info" />Actividades extra de tus habitaciones <span className="px-2 py-0.5 rounded-full bg-info text-white text-xs font-bold">{data.length}</span></h2>
        <p className="text-sm text-text-secondary">Salen solas según la fecha. Toca "Hecha" cuando termines; la administración lo ve.</p>
      </div>
      <div className="space-y-2">
        {visibles.map((t) => {
          const clave = `${t.habitacion_id}-${t.tarea_id}`;
          return (
            <div key={clave} className={cn('flex items-center gap-3 rounded-xl border-2 p-3 bg-bg-surface', t.vencido ? 'border-danger/50' : 'border-border-color')}>
              <span className="size-11 rounded-lg bg-bg-elevated border border-border-color flex items-center justify-center font-extrabold text-text-primary shrink-0">{t.habitacion_numero}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-text-primary leading-snug">{t.tarea_nombre}{t.asignada && <span className="ml-2 px-1.5 py-0.5 rounded bg-accent text-text-inverse text-[10px] font-bold uppercase align-middle">Te la asignaron</span>}</p>
                <p className={cn('text-xs flex items-center gap-1', t.vencido ? 'text-danger font-medium' : 'text-text-secondary')}>
                  <CalendarClock className="size-3.5" />
                  {t.fecha_proxima === null ? 'Nunca registrada' : t.vencido ? `Vencida desde el ${fechaCorta(t.fecha_proxima)}` : `Toca el ${fechaCorta(t.fecha_proxima)}`} · {FREQ[t.periodicidad]}
                </p>
              </div>
              <button type="button" onClick={() => hecha(t)} disabled={busy === clave}
                className="h-11 px-4 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center gap-1.5 hover:bg-emerald-700 disabled:opacity-60 shrink-0">
                {busy === clave ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Hecha
              </button>
            </div>
          );
        })}
      </div>
      {data.length > LIMITE && (
        <button type="button" onClick={() => setVerTodas((v) => !v)} className="w-full h-11 rounded-xl border-2 border-info/50 text-info font-semibold text-sm hover:bg-info/10">
          {verTodas ? 'Ver menos' : `Ver las ${data.length - LIMITE} actividades restantes`}
        </button>
      )}
    </section>
  );
}
