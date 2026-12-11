import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Calendar, Clock, Loader2, Pencil, Plus, Trash2, ToggleLeft, ToggleRight, PartyPopper } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { confirmar } from '../dialogs/ConfirmDialog';

type TipoPeriodo = 'semana' | 'fiestas' | 'agosto' | 'personalizado';

interface PeriodoEspecial {
  id: number;
  nombre: string;
  tipo: TipoPeriodo;
  fecha_inicio: string;
  fecha_fin: string;
  recargo_monto: number | string;
  hora_desde: string | null;
  hora_hasta: string | null;
  activo: number;
  created_at: string;
}

const TIPO_LABEL: Record<TipoPeriodo, string> = {
  semana: 'Semana especial',
  fiestas: 'Fiestas / feriado',
  agosto: 'Agosto / Fiestas Patrias',
  personalizado: 'Otro',
};

const TIPO_COLOR: Record<TipoPeriodo, string> = {
  semana: 'bg-blue-600 text-white',
  fiestas: 'bg-orange-600 text-white',
  agosto: 'bg-red-600 text-white',
  personalizado: 'bg-purple-600 text-white',
};

const dia = (s: string) => s.slice(0, 10);

function formatDate(s: string): string {
  return new Date(dia(s) + 'T00:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
}

const hora12 = (hhmm: string) => {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number);
  const suf = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${suf}`;
};

/** Texto corto de cuándo rige el período */
function cuandoRige(p: PeriodoEspecial): string {
  const fechas = dia(p.fecha_inicio) === dia(p.fecha_fin) ? `Solo el ${formatDate(p.fecha_inicio)}` : `Del ${formatDate(p.fecha_inicio)} al ${formatDate(p.fecha_fin)}`;
  const horas = p.hora_desde && p.hora_hasta ? ` · de ${hora12(p.hora_desde)} a ${hora12(p.hora_hasta)}` : ' · todo el día';
  return fechas + horas;
}

interface FormState {
  id: number | null;
  nombre: string;
  tipo: TipoPeriodo;
  inicio: string;
  fin: string;
  unSoloDia: boolean;
  recargo: string;
  soloHorario: boolean;
  desde: string;
  hasta: string;
}

const FORM_VACIO: FormState = {
  id: null, nombre: '', tipo: 'fiestas', inicio: '', fin: '', unSoloDia: false, recargo: '10', soloHorario: false, desde: '18:00', hasta: '06:00',
};

export function TarifasPorTemporada() {
  const [periodos, setPeriodos] = useState<PeriodoEspecial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setLoading(true);
    try {
      setPeriodos(await api.get<PeriodoEspecial[]>('/tarifas/periodos'));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al cargar períodos');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggle(p: PeriodoEspecial) {
    const nuevoActivo = !p.activo;
    try {
      await api.put(`/tarifas/periodos/${p.id}`, { activo: nuevoActivo });
      setPeriodos((prev) => prev.map((x) => (x.id === p.id ? { ...x, activo: nuevoActivo ? 1 : 0 } : x)));
      toast.success(nuevoActivo ? `"${p.nombre}" ACTIVADO: ya se aplica en las reservas` : `"${p.nombre}" desactivado: se cobra la tarifa normal`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  }

  async function handleEliminar(p: PeriodoEspecial) {
    if (!(await confirmar(`¿Eliminar el período "${p.nombre}"?`))) return;
    try {
      await api.delete(`/tarifas/periodos/${p.id}`);
      setPeriodos((prev) => prev.filter((x) => x.id !== p.id));
      toast.success('Período eliminado');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  }

  function editar(p: PeriodoEspecial) {
    setForm({
      id: p.id, nombre: p.nombre, tipo: p.tipo, inicio: dia(p.fecha_inicio), fin: dia(p.fecha_fin),
      unSoloDia: dia(p.fecha_inicio) === dia(p.fecha_fin),
      recargo: String(Number(p.recargo_monto)),
      soloHorario: !!(p.hora_desde && p.hora_hasta),
      desde: p.hora_desde?.slice(0, 5) ?? '18:00', hasta: p.hora_hasta?.slice(0, 5) ?? '06:00',
    });
  }

  async function guardar() {
    if (!form) return;
    const fin = form.unSoloDia ? form.inicio : form.fin;
    if (!form.nombre.trim() || !form.inicio || !fin) { toast.error('Falta el nombre o las fechas'); return; }
    if (form.inicio > fin) { toast.error('La fecha de inicio debe ser antes que la de fin'); return; }
    const recargo = Number(form.recargo || 0);
    if (!(recargo >= 0)) { toast.error('El recargo no puede ser negativo'); return; }
    if (form.soloHorario && (!form.desde || !form.hasta || form.desde === form.hasta)) { toast.error('Indica de qué hora a qué hora'); return; }
    const cuerpo = {
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      fecha_inicio: form.inicio,
      fecha_fin: fin,
      recargo_monto: recargo,
      hora_desde: form.soloHorario ? form.desde : null,
      hora_hasta: form.soloHorario ? form.hasta : null,
    };
    setSaving(true);
    try {
      if (form.id) {
        const actualizado = await api.put<PeriodoEspecial>(`/tarifas/periodos/${form.id}`, cuerpo);
        setPeriodos((prev) => prev.map((x) => (x.id === form.id ? actualizado : x)));
        toast.success('Período actualizado');
      } else {
        const nuevo = await api.post<PeriodoEspecial>('/tarifas/periodos', { ...cuerpo, activo: false });
        setPeriodos((prev) => [nuevo, ...prev]);
        toast.success(`Período "${nuevo.nombre}" creado (queda apagado: actívalo cuando corresponda)`);
      }
      setForm(null);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  if (error) return <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">Error: {error}</div>;

  const activos = periodos.filter((p) => p.activo);
  const inactivos = periodos.filter((p) => !p.activo);
  const set = (cambios: Partial<FormState>) => setForm((f) => (f ? { ...f, ...cambios } : f));

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-accent/30 bg-accent/5 p-4 text-sm text-text-secondary space-y-1.5">
        <p className="font-semibold text-text-primary flex items-center gap-2"><PartyPopper className="size-4 text-accent" />Precios por fiestas y feriados</p>
        <p>1. Crea el período con sus <strong>fechas</strong> (un solo día o un rango) y cuánto <strong>suma</strong> a las estancias por horas (ej. + S/ 10).</p>
        <p>2. Si solo rige en ciertas horas (ej. de 6 pm a 6 am), marca <strong>"Solo en cierto horario"</strong>.</p>
        <p>3. El período nace <strong>apagado</strong>. Enciende el interruptor <strong>Activo</strong> cuando quieras que se cobre, y apágalo cuando termine. Solo cobra mientras estén dentro de sus fechas.</p>
      </div>

      <div className="flex justify-end">
        <Button onClick={() => setForm({ ...FORM_VACIO })}>
          <Plus className="size-4" />
          Nuevo período especial
        </Button>
      </div>

      {form && (
        <Card>
          <CardContent className="p-4 space-y-4">
            <h3 className="text-base font-semibold text-text-primary">{form.id ? 'Editar período especial' : 'Nuevo período especial'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <Label htmlFor="p-nombre">Nombre *</Label>
                <Input id="p-nombre" value={form.nombre} onChange={(e) => set({ nombre: e.target.value })} placeholder="Ej: Fiestas Patrias, Día de la Madre, Año Nuevo" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="p-tipo">Tipo</Label>
                <select id="p-tipo" value={form.tipo} onChange={(e) => set({ tipo: e.target.value as TipoPeriodo })}
                  className="w-full h-10 px-3 mt-1 rounded-md bg-bg-elevated border border-border-color text-text-primary text-sm">
                  {(Object.keys(TIPO_LABEL) as TipoPeriodo[]).map((t) => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="p-recargo">Suma a cada estancia por horas (S/)</Label>
                <Input id="p-recargo" type="number" min="0" step="1" value={form.recargo} onChange={(e) => set({ recargo: e.target.value })} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label>¿Qué días rige? *</Label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Input type="date" value={form.inicio} onChange={(e) => set({ inicio: e.target.value })} className="h-10 w-44" aria-label="Desde" />
                  {!form.unSoloDia && (<><span className="text-text-muted text-sm">hasta</span>
                    <Input type="date" value={form.fin} onChange={(e) => set({ fin: e.target.value })} className="h-10 w-44" aria-label="Hasta" /></>)}
                  <label className="flex items-center gap-2 text-sm text-text-secondary cursor-pointer ml-1">
                    <input type="checkbox" checked={form.unSoloDia} onChange={(e) => set({ unSoloDia: e.target.checked })} className="size-4" />
                    Es un solo día
                  </label>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-sm font-medium text-text-primary cursor-pointer">
                  <input type="checkbox" checked={form.soloHorario} onChange={(e) => set({ soloHorario: e.target.checked })} className="size-4" />
                  <Clock className="size-4 text-accent" /> Solo en cierto horario (si no, rige todo el día)
                </label>
                {form.soloHorario && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                    <span className="text-sm text-text-secondary">Desde las</span>
                    <Input type="time" value={form.desde} onChange={(e) => set({ desde: e.target.value })} className="h-10 w-36" />
                    <span className="text-sm text-text-secondary">hasta las</span>
                    <Input type="time" value={form.hasta} onChange={(e) => set({ hasta: e.target.value })} className="h-10 w-36" />
                    <span className="text-xs text-text-muted">Cuenta la hora a la que ENTRA el huésped. Puede cruzar la medianoche (ej. 6 pm → 6 am).</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setForm(null)}>Cancelar</Button>
              <Button onClick={guardar} isLoading={saving}>{form.id ? 'Guardar cambios' : 'Crear período'}</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {activos.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-success mb-2">🟢 Activos ahora (se están cobrando)</h3>
          <div className="space-y-2">
            {activos.map((p) => <PeriodoCard key={p.id} periodo={p} onToggle={handleToggle} onEditar={editar} onEliminar={handleEliminar} />)}
          </div>
        </div>
      ) : (
        <div className="p-3 bg-bg-elevated border border-border-color rounded-md text-sm text-text-muted text-center">
          No hay períodos especiales activos: se cobra la tarifa normal
        </div>
      )}

      {inactivos.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-text-secondary mb-2">Apagados (no se cobran)</h3>
          <div className="space-y-2">
            {inactivos.map((p) => <PeriodoCard key={p.id} periodo={p} onToggle={handleToggle} onEditar={editar} onEliminar={handleEliminar} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function PeriodoCard({
  periodo, onToggle, onEditar, onEliminar,
}: {
  periodo: PeriodoEspecial;
  onToggle: (p: PeriodoEspecial) => void;
  onEditar: (p: PeriodoEspecial) => void;
  onEliminar: (p: PeriodoEspecial) => void;
}) {
  const recargo = Number(periodo.recargo_monto);
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border-2 ${periodo.activo ? 'bg-success/5 border-success/40' : 'bg-bg-surface border-border-color'}`}>
      <div className="flex items-start gap-3 min-w-0">
        <Calendar className={`size-5 mt-0.5 shrink-0 ${periodo.activo ? 'text-success' : 'text-text-muted'}`} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-text-primary">{periodo.nombre}</p>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${TIPO_COLOR[periodo.tipo]}`}>{TIPO_LABEL[periodo.tipo]}</span>
            {recargo > 0 && <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500 text-slate-900">+ S/ {recargo.toFixed(2)} por estancia</span>}
          </div>
          <p className="text-sm text-text-secondary mt-0.5">{cuandoRige(periodo)}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onToggle(periodo)}
          title={periodo.activo ? 'Apagar este período' : 'Encender este período'}
          className={`flex items-center gap-1.5 px-3.5 h-10 rounded-lg text-sm font-bold transition ${
            periodo.activo ? 'bg-success text-white hover:bg-emerald-600' : 'bg-bg-elevated border-2 border-border-color text-text-secondary hover:border-accent'
          }`}
        >
          {periodo.activo ? <><ToggleRight className="size-5" /> Activo</> : <><ToggleLeft className="size-5" /> Apagado</>}
        </button>
        <button type="button" onClick={() => onEditar(periodo)} title="Editar fechas, horario o recargo"
          className="size-10 rounded-lg text-text-muted hover:text-accent hover:bg-bg-elevated transition flex items-center justify-center">
          <Pencil className="size-4" />
        </button>
        <button type="button" onClick={() => onEliminar(periodo)} title="Eliminar"
          className="size-10 rounded-lg text-text-muted hover:text-danger hover:bg-danger/10 transition flex items-center justify-center">
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}
