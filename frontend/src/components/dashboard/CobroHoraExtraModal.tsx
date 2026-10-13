// ============================================================================
// CobroHoraExtraModal.tsx — cobrar (o perdonar) el tiempo extra de un huésped
// que pasó su hora de salida. Tres formas de calcular el cobro:
//   1. Horas que se quedó (según la tarifa de horas extra de la habitación)
//   2. Día entero (precio base de la habitación)
//   3. Monto manual
// El cobro entra a Caja y al ingreso del día; la hora de salida se corre.
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { X, Check, Clock, CalendarDays, PenLine } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { Input } from '../ui/Input';
import { MetodoPagoFields, validarMetodoPago, type MetodoPagoExt } from '../cobros/MetodoPagoFields';
import { formatTiempoPasado } from '../../lib/tiempoExtra';
import { cn } from '../../lib/cn';

interface Opciones {
  reserva_id: number;
  codigo: string;
  habitacion_numero: string;
  minutos_pasados: number;
  horas_pasadas: number;
  tarifas_horas: { horas: number; precio: number }[];
  precio_dia_entero: number;
  dias_pasados: number;
  total_dias_sugerido: number;
  recomendada: 'horas' | 'dia_entero';
}

type Modalidad = 'horas' | 'dia_entero' | 'manual';

interface Props {
  reservaId: number;
  clienteNombre: string;
  habitacionNumero: string;
  onClose: () => void;
  onGuardado: () => void;
}

export function CobroHoraExtraModal({ reservaId, clienteNombre, habitacionNumero, onClose, onGuardado }: Props) {
  const [opciones, setOpciones] = useState<Opciones | null>(null);
  const [cargando, setCargando] = useState(true);
  const [modalidad, setModalidad] = useState<Modalidad>('horas');
  const [horas, setHoras] = useState<number | null>(null);
  const [dias, setDias] = useState(1);
  const [montoManual, setMontoManual] = useState('');
  const [cobrar, setCobrar] = useState(true);
  const [justificacion, setJustificacion] = useState('');
  const [busy, setBusy] = useState(false);

  const [metodo, setMetodo] = useState<MetodoPagoExt>('efectivo');
  const [numeroOperacion, setNumeroOperacion] = useState('');
  const [telefonoPago, setTelefonoPago] = useState('');
  const [pagoConfirmado, setPagoConfirmado] = useState(false);

  useEffect(() => {
    api.get<Opciones>(`/cobros-hora-extra/opciones?reserva_id=${reservaId}`)
      .then((o) => {
        setOpciones(o);
        setModalidad(o.recomendada);
        setDias(Math.max(o.dias_pasados, 1));
        const max = o.tarifas_horas.length > 0 ? Math.max(...o.tarifas_horas.map((t) => t.horas)) : 0;
        if (o.tarifas_horas.length > 0) setHoras(Math.min(Math.max(o.horas_pasadas, 1), max));
      })
      .catch((err) => toast.error(err instanceof ApiError ? err.message : 'No se pudieron cargar las tarifas'))
      .finally(() => setCargando(false));
  }, [reservaId]);

  const precioHoras = opciones?.tarifas_horas.find((t) => t.horas === horas)?.precio ?? 0;
  const maxHoras = opciones && opciones.tarifas_horas.length > 0 ? Math.max(...opciones.tarifas_horas.map((t) => t.horas)) : 0;
  const montoManualNum = Number(montoManual) || 0;

  const monto =
    modalidad === 'horas' ? precioHoras : modalidad === 'dia_entero' ? (opciones?.precio_dia_entero ?? 0) * dias : montoManualNum;

  const justificacionObligatoria = !cobrar || modalidad === 'manual';

  async function guardar() {
    if (!opciones) return;
    if (modalidad === 'horas' && !horas) { toast.error('Elige cuántas horas se quedó'); return; }
    if (monto <= 0) { toast.error('El monto debe ser mayor a 0'); return; }
    if (justificacionObligatoria && justificacion.trim().length < 5) {
      toast.error(cobrar ? 'Explica por qué cobras ese monto (mínimo 5 caracteres)' : 'Escribe por qué no se cobra (mínimo 5 caracteres)');
      return;
    }
    if (cobrar) {
      const errorMP = validarMetodoPago(metodo, numeroOperacion, { confirmado: pagoConfirmado, montoTotal: monto });
      if (errorMP) { toast.error(errorMP); return; }
      if (metodo === 'online') { toast.error('Método "online" no aplica para recepción presencial'); return; }
    }

    setBusy(true);
    try {
      await api.post('/cobros-hora-extra', {
        reserva_id: reservaId,
        modalidad,
        horas_extra: modalidad === 'horas' ? horas : undefined,
        dias: modalidad === 'dia_entero' ? dias : undefined,
        monto: modalidad === 'manual' ? montoManualNum : undefined,
        cobrado: cobrar,
        justificacion: justificacion.trim() || undefined,
        metodo_pago: cobrar ? metodo : undefined,
        numero_operacion: cobrar ? numeroOperacion.trim() || null : undefined,
        telefono_pago: cobrar ? telefonoPago.trim() || null : undefined,
      });
      toast.success(cobrar ? `Cobro registrado · S/ ${monto.toFixed(2)}` : 'Registrado sin cobro');
      onGuardado();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  const opcionClase = (activa: boolean) =>
    cn(
      'w-full text-left rounded-lg border-2 p-3 transition-colors',
      activa ? 'border-orange-500 bg-orange-500/10' : 'border-border-color hover:border-orange-500/50'
    );

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-text-primary flex items-center gap-2">
                <Clock className="size-5 text-orange-500" />
                Tiempo extra — Hab. {habitacionNumero}
              </h3>
              <p className="text-sm text-text-secondary mt-0.5">{clienteNombre}</p>
              {opciones && opciones.minutos_pasados > 0 && (
                <p className="text-sm font-semibold text-orange-500 mt-1">
                  Se pasó {formatTiempoPasado(opciones.minutos_pasados)} de su hora de salida
                </p>
              )}
            </div>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary" aria-label="Cerrar">
              <X className="size-5" />
            </button>
          </div>

          {cargando || !opciones ? (
            <p className="text-sm text-text-muted py-6 text-center">Cargando...</p>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              <div>
                <Label>¿Cómo se cobra?</Label>
                <div className="grid gap-2 mt-1.5">
                  {/* 1. Horas */}
                  <button type="button" onClick={() => setModalidad('horas')} className={opcionClase(modalidad === 'horas')}>
                    <div className="flex items-center gap-2">
                      <Clock className="size-4 text-orange-500" />
                      <span className="font-semibold text-text-primary">Horas que se quedó</span>
                      {opciones.recomendada === 'horas' && <span className="text-[11px] font-medium text-orange-500 bg-orange-500/15 rounded px-1.5 py-0.5">Sugerida</span>}
                    </div>
                    {opciones.tarifas_horas.length === 0 ? (
                      <p className="text-xs text-text-muted mt-1">Esta habitación no tiene tarifa de horas extra.</p>
                    ) : (
                      <>
                        <div className="flex gap-2 mt-2" onClick={(e) => e.stopPropagation()}>
                          {opciones.tarifas_horas.map((t) => (
                            <span
                              key={t.horas}
                              role="button"
                              tabIndex={0}
                              onClick={() => { setModalidad('horas'); setHoras(t.horas); }}
                              className={cn(
                                'flex-1 text-center rounded-md border py-1.5 text-sm font-medium cursor-pointer',
                                modalidad === 'horas' && horas === t.horas
                                  ? 'border-orange-500 bg-orange-500 text-white'
                                  : 'border-border-color text-text-secondary hover:border-orange-500/60'
                              )}
                            >
                              {t.horas}h · S/{t.precio.toFixed(0)}
                            </span>
                          ))}
                        </div>
                        {opciones.horas_pasadas > maxHoras && (
                          <p className="text-xs text-warning mt-1.5">
                            Se pasó más de {maxHoras} horas: la tarifa por horas no alcanza, conviene cobrar el día entero.
                          </p>
                        )}
                      </>
                    )}
                  </button>

                  {/* 2. Día entero */}
                  <button type="button" onClick={() => setModalidad('dia_entero')} className={opcionClase(modalidad === 'dia_entero')}>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="size-4 text-orange-500" />
                      <span className="font-semibold text-text-primary">{dias > 1 ? `${dias} días enteros` : 'Día entero'}</span>
                      {opciones.recomendada === 'dia_entero' && <span className="text-[11px] font-medium text-orange-500 bg-orange-500/15 rounded px-1.5 py-0.5">Sugerida</span>}
                      <span className="ml-auto font-bold tabular-nums text-text-primary">S/ {(opciones.precio_dia_entero * dias).toFixed(2)}</span>
                    </div>
                    <p className="text-xs text-text-muted mt-1">
                      {dias} día{dias !== 1 ? 's' : ''} × S/ {opciones.precio_dia_entero.toFixed(2)} (precio de una noche de la habitación). La salida se corre {dias} día{dias !== 1 ? 's' : ''}.
                    </p>
                    {modalidad === 'dia_entero' && (
                      <div className="mt-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <span className="text-xs text-text-secondary">Días a cobrar</span>
                        <Input
                          type="number"
                          min={1}
                          max={365}
                          value={dias}
                          onChange={(e) => setDias(Math.min(365, Math.max(1, Math.floor(Number(e.target.value)) || 1)))}
                          className="w-24"
                        />
                        {opciones.dias_pasados > 0 && dias !== opciones.dias_pasados && (
                          <button type="button" onClick={() => setDias(Math.max(opciones.dias_pasados, 1))} className="text-xs text-orange-500 hover:underline">
                            Usar los {opciones.dias_pasados} que se pasó
                          </button>
                        )}
                      </div>
                    )}
                  </button>

                  {/* 3. Manual */}
                  <button type="button" onClick={() => setModalidad('manual')} className={opcionClase(modalidad === 'manual')}>
                    <div className="flex items-center gap-2">
                      <PenLine className="size-4 text-orange-500" />
                      <span className="font-semibold text-text-primary">Monto manual</span>
                    </div>
                    {modalidad === 'manual' && (
                      <div className="mt-2" onClick={(e) => e.stopPropagation()}>
                        <Input
                          type="number"
                          min={0}
                          step="0.50"
                          value={montoManual}
                          onChange={(e) => setMontoManual(e.target.value)}
                          placeholder="Monto en S/"
                          autoFocus
                        />
                      </div>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <Label>¿Se cobra o no?</Label>
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setCobrar(true)}
                    className={cn(
                      'py-2.5 rounded-md border-2 text-sm font-semibold transition-colors',
                      cobrar ? 'border-success bg-success/10 text-success' : 'border-border-color text-text-secondary hover:border-success/50'
                    )}
                  >
                    Sí, cobrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setCobrar(false)}
                    className={cn(
                      'py-2.5 rounded-md border-2 text-sm font-semibold transition-colors',
                      !cobrar ? 'border-warning bg-warning/10 text-warning' : 'border-border-color text-text-secondary hover:border-warning/50'
                    )}
                  >
                    No cobrar
                  </button>
                </div>
              </div>

              {cobrar && (
                <MetodoPagoFields
                  metodo={metodo}
                  onMetodoChange={setMetodo}
                  numeroOperacion={numeroOperacion}
                  onNumeroOperacionChange={setNumeroOperacion}
                  telefonoPago={telefonoPago}
                  onTelefonoPagoChange={setTelefonoPago}
                  montoTotal={monto}
                  incluirOnline={false}
                  idPrefix="tiempo-extra"
                  onConfirmadoChange={setPagoConfirmado}
                />
              )}

              <div>
                <Label htmlFor="justificacion-tiempo-extra">
                  Justificación {justificacionObligatoria ? '(obligatoria)' : '(opcional)'}
                </Label>
                <textarea
                  id="justificacion-tiempo-extra"
                  value={justificacion}
                  onChange={(e) => setJustificacion(e.target.value)}
                  rows={2}
                  placeholder={cobrar ? 'Ej. Acordado con el cliente...' : 'Ej. Cliente salió a los 10 minutos, no correspondía cobrar...'}
                  className="mt-1 w-full px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary resize-none"
                />
              </div>

              <div className="rounded-lg bg-bg-elevated p-3 flex items-center justify-between">
                <span className="text-sm text-text-secondary">{cobrar ? 'Total a cobrar' : 'No se cobrará'}</span>
                <span className={cn('text-xl font-bold tabular-nums', cobrar ? 'text-text-primary' : 'text-text-muted line-through')}>
                  S/ {monto.toFixed(2)}
                </span>
              </div>
            </div>
          )}

          <div className="flex gap-2 justify-end mt-5">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={guardar} isLoading={busy} disabled={cargando || !opciones}>
              <Check className="size-4" />
              {cobrar ? 'Cobrar y guardar' : 'Guardar sin cobro'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
