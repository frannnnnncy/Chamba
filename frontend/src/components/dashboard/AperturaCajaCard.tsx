// ============================================================================
// AperturaCajaCard.tsx — RF-04: Conformidad de apertura de caja por turno
// UBICACIÓN: src/components/dashboard/AperturaCajaCard.tsx
// Se muestra en el Dashboard de recepción/admin. Si el turno actual todavía
// no confirmó su apertura hoy, pide contar el dinero y confirmar.
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Wallet, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';

interface TurnoActual {
  id: number;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
}

interface EstadoApertura {
  abierta: boolean;
  apertura: { usuario_nombre: string; monto_contado: number; conforme: number } | null;
  monto_esperado: number;
}

export function AperturaCajaCard() {
  const [turno, setTurno] = useState<TurnoActual | null>(null);
  const [estado, setEstado] = useState<EstadoApertura | null>(null);
  const [montoContado, setMontoContado] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [busy, setBusy] = useState(false);
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    try {
      const t = await api.get<TurnoActual | null>('/caja-apertura/mi-turno-actual');
      setTurno(t);
      if (t) {
        const e = await api.get<EstadoApertura>(`/caja-apertura/hoy?turno_id=${t.id}`);
        setEstado(e);
        if (e.abierta) return;
        setMontoContado(String(e.monto_esperado));
      }
    } catch {
      setTurno(null);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function confirmar() {
    if (!turno) return;
    setBusy(true);
    try {
      await api.post('/caja-apertura', {
        turno_id: turno.id,
        monto_contado: Number(montoContado),
        observaciones: observaciones.trim() || null,
      });
      toast.success('Apertura de caja registrada');
      cargar();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al registrar');
    } finally {
      setBusy(false);
    }
  }

  if (cargando || !turno) return null;
  if (estado?.abierta) {
    return (
      <Card className="border-success/30 bg-success/5">
        <CardContent className="p-4 flex items-center gap-3">
          <CheckCircle2 className="size-5 text-success shrink-0" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              Caja abierta — turno {turno.nombre}
            </p>
            <p className="text-xs text-text-secondary">
              Confirmada por {estado.apertura?.usuario_nombre} · S/ {Number(estado.apertura?.monto_contado).toFixed(2)}
              {!estado.apertura?.conforme && (
                <span className="text-warning"> · con diferencia respecto al monto esperado</span>
              )}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-warning/40 bg-warning/5">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="size-5 text-warning" />
          <div>
            <p className="text-sm font-semibold text-text-primary">
              Confirma la apertura de caja — turno {turno.nombre}
            </p>
            <p className="text-xs text-text-secondary">
              Cuenta el dinero de caja e ingresa el monto exacto (se espera S/ {estado?.monto_esperado.toFixed(2)}).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 items-end">
          <div>
            <Label htmlFor="monto-contado">Monto contado (S/)</Label>
            <Input
              id="monto-contado"
              type="number"
              min={0}
              step="0.01"
              value={montoContado}
              onChange={(e) => setMontoContado(e.target.value)}
              className="mt-1"
            />
          </div>
          <Button onClick={confirmar} isLoading={busy}>
            Confirmar apertura
          </Button>
        </div>

        {montoContado && estado && Number(montoContado) !== estado.monto_esperado && (
          <p className="text-xs text-warning flex items-center gap-1">
            <AlertTriangle className="size-3.5" />
            Este monto no coincide con lo esperado — se registrará igual, con la diferencia anotada.
          </p>
        )}

        <Input
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          placeholder="Observaciones (opcional)"
        />
      </CardContent>
    </Card>
  );
}
