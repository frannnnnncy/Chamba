// ============================================================================
// CobroHoraExtraModal.tsx — Registrar cobro/no-cobro de horas extra
// UBICACIÓN: frontend/src/components/dashboard/CobroHoraExtraModal.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { X, Check, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';

interface TarifaHoraExtra {
  horas_extra: number;
  precio: string | number;
}

interface Props {
  reservaId: number;
  clienteNombre: string;
  habitacionNumero: string;
  onClose: () => void;
  onGuardado: () => void;
}

export function CobroHoraExtraModal({ reservaId, clienteNombre, habitacionNumero, onClose, onGuardado }: Props) {
  const [tarifas, setTarifas] = useState<TarifaHoraExtra[]>([]);
  const [horasExtra, setHorasExtra] = useState<number | null>(null);
  const [decision, setDecision] = useState<'cobrar' | 'no_cobrar' | null>(null);
  const [justificacion, setJustificacion] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingTarifas, setLoadingTarifas] = useState(true);

  useEffect(() => {
    api.get<TarifaHoraExtra[]>(`/cobros-hora-extra/tarifa?reserva_id=${reservaId}`)
      .then(setTarifas)
      .finally(() => setLoadingTarifas(false));
  }, [reservaId]);

  const montoSeleccionado = tarifas.find((t) => t.horas_extra === horasExtra)?.precio ?? 0;

  async function guardar() {
    if (!horasExtra || !decision) {
      toast.error('Selecciona las horas extra y si se cobra o no');
      return;
    }
    if (justificacion.trim().length < 5) {
      toast.error('Escribe una justificación (mínimo 5 caracteres)');
      return;
    }
    setBusy(true);
    try {
      await api.post('/cobros-hora-extra', {
        reserva_id: reservaId,
        horas_extra: horasExtra,
        monto: Number(montoSeleccionado),
        cobrado: decision === 'cobrar',
        justificacion: justificacion.trim(),
      });
      toast.success(decision === 'cobrar' ? 'Cobro extra registrado' : 'Registrado sin cobro');
      onGuardado();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-text-primary flex items-center gap-2">
                <AlertTriangle className="size-4 text-warning" />
                Hora extra — Hab. {habitacionNumero}
              </h3>
              <p className="text-xs text-text-secondary mt-0.5">{clienteNombre}</p>
            </div>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary">
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 mb-4">
            <div>
              <Label>¿Cuántas horas se pasó?</Label>
              {loadingTarifas ? (
                <p className="text-xs text-text-muted mt-1">Cargando tarifas...</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-1">
                  {tarifas.map((t) => (
                    <button
                      key={t.horas_extra}
                      onClick={() => setHorasExtra(t.horas_extra)}
                      className={`py-2 rounded-md border text-sm font-medium transition-colors ${
                        horasExtra === t.horas_extra
                          ? 'border-accent bg-accent/10 text-accent'
                          : 'border-border-color text-text-secondary hover:border-accent/50'
                      }`}
                    >
                      {t.horas_extra}h · S/{Number(t.precio).toFixed(0)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <Label>¿Se cobra o no?</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                <button
                  onClick={() => setDecision('cobrar')}
                  className={`py-2 rounded-md border text-sm font-medium transition-colors ${
                    decision === 'cobrar'
                      ? 'border-success bg-success/10 text-success'
                      : 'border-border-color text-text-secondary hover:border-success/50'
                  }`}
                >
                  Sí, cobrar
                </button>
                <button
                  onClick={() => setDecision('no_cobrar')}
                  className={`py-2 rounded-md border text-sm font-medium transition-colors ${
                    decision === 'no_cobrar'
                      ? 'border-warning bg-warning/10 text-warning'
                      : 'border-border-color text-text-secondary hover:border-warning/50'
                  }`}
                >
                  No cobrar
                </button>
              </div>
            </div>

            <div>
              <Label htmlFor="justificacion-hora-extra">Justificación (obligatoria)</Label>
              <textarea
                id="justificacion-hora-extra"
                value={justificacion}
                onChange={(e) => setJustificacion(e.target.value)}
                rows={3}
                placeholder="Ej. Cliente se estaba alistando para salir, no correspondía cobrar..."
                className="mt-1 w-full px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary resize-none"
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={guardar} isLoading={busy}>
              <Check className="size-4" />
              Guardar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
