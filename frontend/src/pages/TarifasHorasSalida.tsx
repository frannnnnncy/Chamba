// ============================================================================
// TarifasHorasSalida.tsx — Carga de tarifas por hora de entrada/salida
// UBICACIÓN: frontend/src/pages/TarifasHorasSalida.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2, Save, Loader2 } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';

const TIPOS = [
  { value: 'matrimonial_privada_ducha', label: 'Matrimonial privada con ducha' },
  { value: 'matrimonial_bano', label: 'Matrimonial privada solo con baño' },
  { value: 'tv_cable', label: 'Matrimonial con TV cable' },
  { value: 'simple', label: 'Simple' },
  { value: 'doble_privada', label: 'Matrimonial doble privada' },
  { value: 'doble_tv_cable', label: 'Matrimonial doble simple/TV cable' },
];

interface TarifaFila {
  id: number;
  tipo_habitacion: string;
  hora_entrada: string;
  hora_salida: string;
  precio: string;
}

interface FilaNueva {
  hora_salida: string;
  precio: string;
}

export default function TarifasHorasSalidaPage() {
  const [tipo, setTipo] = useState(TIPOS[0].value);
  const [horaEntrada, setHoraEntrada] = useState('22:00');
  const [filasNuevas, setFilasNuevas] = useState<FilaNueva[]>([{ hora_salida: '', precio: '' }]);
  const [busy, setBusy] = useState(false);

  const { data: existentes, loading, refetch } = useApi<TarifaFila[]>(
    () => api.get(`/tarifas-horas-salida?tipo=${tipo}`),
    { immediate: true, deps: [tipo] }
  );

  const existentesDeEstaHora = (existentes ?? []).filter((f) => f.hora_entrada.slice(0, 5) === horaEntrada);

  function agregarFilaVacia() {
    setFilasNuevas((prev) => [...prev, { hora_salida: '', precio: '' }]);
  }

  function quitarFilaNueva(idx: number) {
    setFilasNuevas((prev) => prev.filter((_, i) => i !== idx));
  }

  function actualizarFila(idx: number, campo: keyof FilaNueva, valor: string) {
    setFilasNuevas((prev) => prev.map((f, i) => (i === idx ? { ...f, [campo]: valor } : f)));
  }

  async function guardarLote() {
    const filasValidas = filasNuevas.filter((f) => f.hora_salida && f.precio.trim() !== '');
    if (filasValidas.length === 0) {
      toast.error('Completa al menos una hora de salida y precio');
      return;
    }
    setBusy(true);
    try {
      await api.post('/tarifas-horas-salida/lote', {
        tipo_habitacion: tipo,
        hora_entrada: horaEntrada,
        filas: filasValidas.map((f) => ({ hora_salida: f.hora_salida, precio: Number(f.precio) })),
      });
      toast.success(`${filasValidas.length} tarifa(s) guardada(s)`);
      setFilasNuevas([{ hora_salida: '', precio: '' }]);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  async function eliminarExistente(id: number) {
    try {
      await api.delete(`/tarifas-horas-salida/${id}`);
      toast.success('Eliminada');
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar');
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Tarifas por hora" description="Precio según hora de entrada y hora de salida, por tipo de habitación" />

      <div className="p-4 md:p-6 grid gap-4 max-w-3xl">
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="tipo-hab">Tipo de habitación</Label>
                <select
                  id="tipo-hab"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                >
                  {TIPOS.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="hora-entrada">Hora de entrada</Label>
                <input
                  id="hora-entrada"
                  type="time"
                  value={horaEntrada}
                  onChange={(e) => setHoraEntrada(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-text-secondary mb-2">
                Hora de salida → precio (agrega varias filas para esta hora de entrada)
              </p>
              <div className="space-y-2">
                {filasNuevas.map((fila, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="time"
                      value={fila.hora_salida}
                      onChange={(e) => actualizarFila(idx, 'hora_salida', e.target.value)}
                      className="h-9 px-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                    />
                    <span className="text-text-muted text-xs">→</span>
                    <div className="flex items-center gap-1">
                      <span className="text-text-muted text-sm">S/</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={fila.precio}
                        onChange={(e) => actualizarFila(idx, 'precio', e.target.value)}
                        placeholder="0.00"
                        className="h-9 w-24 px-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                      />
                    </div>
                    {filasNuevas.length > 1 && (
                      <button onClick={() => quitarFilaNueva(idx)} className="text-text-muted hover:text-danger">
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-3">
                <Button size="sm" variant="outline" onClick={agregarFilaVacia}>
                  <Plus className="size-3.5" />
                  Otra fila
                </Button>
                <Button size="sm" onClick={guardarLote} isLoading={busy}>
                  <Save className="size-3.5" />
                  Guardar
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-text-primary mb-3">
              Ya guardadas — {TIPOS.find((t) => t.value === tipo)?.label}, entrada {horaEntrada}
            </p>
            {loading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 text-accent animate-spin" />
              </div>
            ) : (
              <div className="grid gap-1.5">
                {existentesDeEstaHora.map((f) => (
                  <div key={f.id} className="flex items-center justify-between px-3 py-2 rounded-md bg-bg-elevated text-sm">
                    <span className="text-text-primary">
                      Salida {f.hora_salida.slice(0, 5)} → <span className="font-semibold">S/ {Number(f.precio).toFixed(2)}</span>
                    </span>
                    <button onClick={() => eliminarExistente(f.id)} className="text-text-muted hover:text-danger">
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                ))}
                {existentesDeEstaHora.length === 0 && (
                  <p className="text-xs text-text-muted text-center py-4">
                    Todavía no hay tarifas guardadas para esta hora de entrada.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
