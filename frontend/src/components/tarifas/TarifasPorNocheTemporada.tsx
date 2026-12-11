// ============================================================================
// TarifasPorNocheTemporada.tsx — precios por noche (estancias por_noche) que
// cambian según temporada (fiestas patrias, año nuevo, etc.). Antes esto
// existía solo a medias: la tabla y el tipo del lado del frontend ya
// asumían esta forma, pero no había rutas de backend ni UI para editarla.
// UBICACIÓN: frontend/src/components/tarifas/TarifasPorNocheTemporada.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Calendar, Loader2, Plus, Trash2, ToggleLeft, ToggleRight, ChevronDown, ChevronUp } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { PrecioEditable } from './PrecioEditable';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { TemporadaConTarifas, TipoHabitacion } from '../../types';
import { confirmar } from '../dialogs/ConfirmDialog';

const TIPOS: TipoHabitacion[] = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
];

const TIPO_TEMPORADA_LABEL: Record<string, string> = {
  regular: 'Regular',
  fiestas_patrias: 'Fiestas Patrias',
  ano_nuevo: 'Año Nuevo',
  semana_santa: 'Semana Santa',
  temporada_alta: 'Temporada alta',
  otro: 'Otro',
};

function formatDate(s: string): string {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function TarifasPorNocheTemporada() {
  const [temporadas, setTemporadas] = useState<TemporadaConTarifas[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandidaId, setExpandidaId] = useState<number | null>(null);

  const [mostrarForm, setMostrarForm] = useState(false);
  const [formNombre, setFormNombre] = useState('');
  const [formTipo, setFormTipo] = useState('otro');
  const [formInicio, setFormInicio] = useState('');
  const [formFin, setFormFin] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  useEffect(() => { cargar(); }, []);

  async function cargar() {
    setLoading(true);
    try {
      const data = await api.get<TemporadaConTarifas[]>('/tarifas/temporadas');
      setTemporadas(data);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error al cargar temporadas');
    } finally {
      setLoading(false);
    }
  }

  async function handleToggle(temporada: TemporadaConTarifas) {
    const nuevoActivo = !temporada.activo;
    try {
      await api.put(`/tarifas/temporadas/${temporada.id}`, { activo: nuevoActivo });
      setTemporadas((prev) =>
        prev.map((t) => (t.id === temporada.id ? { ...t, activo: nuevoActivo ? 1 : 0 } : t))
      );
      toast.success(`Temporada "${temporada.nombre}" ${nuevoActivo ? 'activada' : 'desactivada'}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  }

  async function handleEliminar(temporada: TemporadaConTarifas) {
    if (!(await confirmar(`¿Eliminar la temporada "${temporada.nombre}"?`))) return;
    try {
      await api.delete(`/tarifas/temporadas/${temporada.id}`);
      setTemporadas((prev) => prev.filter((t) => t.id !== temporada.id));
      toast.success('Temporada eliminada');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  }

  async function handleCrear() {
    if (!formNombre.trim() || !formInicio || !formFin) {
      toast.error('Llena todos los campos');
      return;
    }
    if (formInicio > formFin) {
      toast.error('La fecha de inicio debe ser antes que la de fin');
      return;
    }
    setSavingForm(true);
    try {
      const nueva = await api.post<TemporadaConTarifas>('/tarifas/temporadas', {
        nombre: formNombre.trim(),
        tipo: formTipo,
        fecha_inicio: formInicio,
        fecha_fin: formFin,
      });
      setTemporadas((prev) => [nueva, ...prev]);
      setMostrarForm(false);
      setFormNombre('');
      setFormInicio('');
      setFormFin('');
      setExpandidaId(nueva.id);
      toast.success(`Temporada "${nueva.nombre}" creada — edita sus precios abajo`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error al crear');
    } finally {
      setSavingForm(false);
    }
  }

  async function handleGuardarPrecio(temporadaId: number, tarifaId: number, nuevoPrecio: number | null) {
    if (nuevoPrecio === null) return;
    try {
      await api.put(`/tarifas/temporadas/precios/${tarifaId}`, { precio: nuevoPrecio });
      setTemporadas((prev) =>
        prev.map((t) =>
          t.id !== temporadaId
            ? t
            : { ...t, tarifas: t.tarifas.map((tf) => (tf.id === tarifaId ? { ...tf, precio: String(nuevoPrecio) } : tf)) }
        )
      );
      toast.success('Precio actualizado');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error al guardar');
      throw e;
    }
  }

  if (loading) return (
    <div className="flex justify-center py-12">
      <Loader2 className="size-6 text-accent animate-spin" />
    </div>
  );

  if (error) return (
    <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
      Error: {error}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="p-3 bg-info/5 border border-info/20 rounded-md text-xs text-text-secondary space-y-1">
        <p>📅 Estos precios se aplican a estancias <strong>por noche</strong> cuando la fecha de check-in cae dentro de una temporada <strong>activa</strong>.</p>
        <p>💡 Click en cualquier precio de la tabla para editarlo.</p>
      </div>

      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setMostrarForm(!mostrarForm)}>
          <Plus className="size-4" />
          Nueva temporada
        </Button>
      </div>

      {mostrarForm && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">Nueva temporada</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <Label htmlFor="t-nombre">Nombre *</Label>
                <Input id="t-nombre" value={formNombre} onChange={(e) => setFormNombre(e.target.value)} placeholder="Ej: Fiestas Patrias 2026" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="t-tipo">Tipo *</Label>
                <select
                  id="t-tipo"
                  value={formTipo}
                  onChange={(e) => setFormTipo(e.target.value)}
                  className="w-full h-10 px-3 mt-1 rounded-md bg-bg-elevated border border-border-color text-text-primary text-sm"
                >
                  {Object.entries(TIPO_TEMPORADA_LABEL).map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Rango de fechas *</Label>
                <div className="flex gap-2 mt-1">
                  <Input type="date" value={formInicio} onChange={(e) => setFormInicio(e.target.value)} className="h-10" />
                  <Input type="date" value={formFin} onChange={(e) => setFormFin(e.target.value)} className="h-10" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setMostrarForm(false)}>Cancelar</Button>
              <Button size="sm" onClick={handleCrear} isLoading={savingForm}>Crear temporada</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {temporadas.length === 0 && (
        <div className="p-3 bg-bg-elevated border border-border-color rounded-md text-sm text-text-muted text-center">
          No hay temporadas configuradas — se cobra el precio base de cada habitación
        </div>
      )}

      <div className="space-y-2">
        {temporadas.map((t) => {
          const expandida = expandidaId === t.id;
          return (
            <div key={t.id} className={`rounded-md border ${t.activo ? 'bg-success/5 border-success/30' : 'bg-bg-elevated border-border-color'}`}>
              <div className="flex items-center justify-between p-3">
                <button type="button" onClick={() => setExpandidaId(expandida ? null : t.id)} className="flex items-center gap-3 flex-1 text-left min-w-0">
                  <Calendar className={`size-4 shrink-0 ${t.activo ? 'text-success' : 'text-text-muted'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary truncate">{t.nombre}</p>
                    <p className="text-xs text-text-secondary">
                      {formatDate(t.fecha_inicio)} — {formatDate(t.fecha_fin)} · {TIPO_TEMPORADA_LABEL[t.tipo] ?? t.tipo}
                    </p>
                  </div>
                  {expandida ? <ChevronUp className="size-4 text-text-muted shrink-0" /> : <ChevronDown className="size-4 text-text-muted shrink-0" />}
                </button>
                <div className="flex items-center gap-2 shrink-0 ml-2">
                  <button
                    type="button"
                    onClick={() => handleToggle(t)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
                      t.activo ? 'bg-success/10 text-success hover:bg-success/20' : 'bg-bg-surface text-text-secondary hover:bg-bg-elevated'
                    }`}
                  >
                    {t.activo ? <><ToggleRight className="size-4" /> Activa</> : <><ToggleLeft className="size-4" /> Inactiva</>}
                  </button>
                  <button type="button" onClick={() => handleEliminar(t)} className="p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>

              {expandida && (
                <div className="px-3 pb-3">
                  <div className="overflow-x-auto rounded-md border border-border-color">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-color bg-bg-surface">
                          <th className="text-left text-xs font-medium text-text-muted uppercase py-2 px-3">Tipo de habitación</th>
                          <th className="text-right text-xs font-medium text-text-muted uppercase py-2 px-3">Precio por noche</th>
                        </tr>
                      </thead>
                      <tbody>
                        {TIPOS.map((tipo) => {
                          const tarifa = t.tarifas.find((tf) => tf.tipo_habitacion === tipo);
                          return (
                            <tr key={tipo} className="border-b border-border-color/50 last:border-0">
                              <td className="py-2 px-3 text-sm text-text-primary font-medium">{TIPO_HABITACION_LABEL[tipo]}</td>
                              <td className="py-1 px-1 text-right">
                                {tarifa ? (
                                  <PrecioEditable
                                    precio={Number(tarifa.precio)}
                                    onSave={(nuevo) => handleGuardarPrecio(t.id, tarifa.id, nuevo)}
                                  />
                                ) : (
                                  <span className="text-text-muted italic text-sm px-2">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
