import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BedDouble,
  Sparkles,
  AlertTriangle,
  Bath,
  Tv,
  Wifi,
  Flame,
  Receipt,
  Zap,
  CalendarClock,
  ShoppingBag,
  Coffee,
  LogIn,
  UserX,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import { RecepcionExpressModal } from './RecepcionExpressModal';
import { NuevaReservaModal } from '../reservas/NuevaReservaModal';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { Habitacion } from '../../types';
import { cn } from '../../lib/cn';

interface ReservaPendiente {
  reserva_id: number;
  codigo: string;
  fecha_check_in: string;
  fecha_check_out: string | null;
  tipo_estancia: string;
  precio_total: string | number;
  monto_pagado: string | number;
  llega_hoy: boolean;
  nombres: string;
  apellidos: string;
  telefono: string | null;
}

function fechaHora(valor: string): string {
  const d = new Date(valor);
  return `${d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' })} · ${d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
}

interface HabVaciaModalProps {
  open: boolean;
  habitacion: Habitacion | null;
  onClose: () => void;
  onCobroRapido?: (h: Habitacion) => void;
  /** Refresca el dashboard tras una recepción */
  onChange?: () => void;
  /** Se llama tras registrar la llegada de una reserva (para abrir la habitación ya ocupada) */
  onLlegada?: (h: Habitacion) => void;
}

export function HabVaciaModal({
  open,
  habitacion,
  onClose,
  onCobroRapido,
  onChange,
  onLlegada,
}: HabVaciaModalProps) {
  const [recepcionOpen, setRecepcionOpen] = useState(false);
  const [reservaProgramableOpen, setReservaProgramableOpen] = useState(false);
  const navigate = useNavigate();

  // Reserva pendiente de esta habitación (si la hay): permite registrar la llegada
  const [pendiente, setPendiente] = useState<ReservaPendiente | null>(null);
  const [busyLlegada, setBusyLlegada] = useState(false);
  const [noShowAbierto, setNoShowAbierto] = useState(false);
  const [motivoNoShow, setMotivoNoShow] = useState('');
  const [busyNoShow, setBusyNoShow] = useState(false);
  const [pendienteCargado, setPendienteCargado] = useState(false);
  const [busyLiberar, setBusyLiberar] = useState(false);

  const habitacionId = habitacion?.id;
  const ocupacion = habitacion?.estado_ocupacion;
  useEffect(() => {
    setPendiente(null);
    setPendienteCargado(false);
    setNoShowAbierto(false);
    setMotivoNoShow('');
    if (!open || !habitacionId || (ocupacion !== 'reservada' && ocupacion !== 'disponible')) return undefined;
    let cancelado = false;
    api.get<ReservaPendiente | null>(`/habitaciones/${habitacionId}/reserva-pendiente`)
      .then((r) => { if (!cancelado) { setPendiente(r); setPendienteCargado(true); } })
      .catch(() => { if (!cancelado) setPendiente(null); });
    return () => { cancelado = true; };
  }, [open, habitacionId, ocupacion]);

  async function registrarLlegada() {
    if (!pendiente || !habitacion) return;
    setBusyLlegada(true);
    try {
      await api.post(`/reservas/${pendiente.reserva_id}/marcar-llegada`);
      toast.success(`Llegada registrada · Habitación ${habitacion.numero} ocupada`);
      onChange?.();
      onClose();
      onLlegada?.({ ...habitacion, estado_ocupacion: 'ocupada' });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo registrar la llegada');
    } finally {
      setBusyLlegada(false);
    }
  }

  async function liberarHabitacion() {
    if (!habitacion) return;
    setBusyLiberar(true);
    try {
      await api.post(`/habitaciones/${habitacion.id}/liberar`);
      toast.success(`Habitación ${habitacion.numero} liberada`);
      onChange?.();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo liberar la habitación');
    } finally {
      setBusyLiberar(false);
    }
  }

  async function marcarNoShow() {
    if (!pendiente) return;
    if (motivoNoShow.trim().length < 3) { toast.error('Escribe un motivo (mínimo 3 caracteres)'); return; }
    setBusyNoShow(true);
    try {
      await api.post(`/reservas/${pendiente.reserva_id}/cancelar`, { motivo: motivoNoShow.trim(), no_show: true });
      toast.success('Reserva cerrada: el cliente no se presentó');
      onChange?.();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo cerrar la reserva');
    } finally {
      setBusyNoShow(false);
    }
  }

  if (!habitacion) return null;

  const esDisponible =
    habitacion.estado_ocupacion === 'disponible' &&
    habitacion.estado_limpieza === 'limpia';
  const reservada = habitacion.estado_ocupacion === 'reservada';
  const porLimpiar = habitacion.estado_limpieza === 'sucia';
  const enLimpieza = habitacion.estado_limpieza === 'en_limpieza';
  const pendienteValidacion =
    habitacion.estado_limpieza === 'limpieza_pendiente_validacion';
  const fueraServicio = habitacion.estado_ocupacion === 'fuera_de_servicio';

  return (
    <>
      <Modal
        open={open && !recepcionOpen && !reservaProgramableOpen}
        onClose={onClose}
        title={`Habitación ${habitacion.numero}`}
        description={`Piso ${habitacion.piso} · ${TIPO_HABITACION_LABEL[habitacion.tipo]}`}
        size="md"
      >
        <div className="space-y-4">
          {/* Estado actual */}
          <div
            className={cn(
              'rounded-md p-4 border',
              esDisponible && 'bg-success/10 border-success/40',
              reservada && 'bg-warning/10 border-warning/40',
              porLimpiar && 'bg-warning/10 border-warning/40',
              enLimpieza && 'bg-info/10 border-info/40',
              pendienteValidacion && 'bg-accent/10 border-accent/40',
              fueraServicio && 'bg-danger/10 border-danger/40'
            )}
          >
            <div className="flex items-center gap-2 mb-1">
              {esDisponible && (
                <>
                  <BedDouble className="size-5 text-success" />
                  <p className="font-semibold text-success">
                    Habitación disponible
                  </p>
                </>
              )}
              {reservada && (
                <>
                  <CalendarClock className="size-5 text-warning" />
                  <p className="font-semibold text-warning">Habitación reservada</p>
                </>
              )}
              {porLimpiar && !reservada && (
                <>
                  <Sparkles className="size-5 text-warning" />
                  <p className="font-semibold text-warning">
                    Pendiente de limpieza
                  </p>
                </>
              )}
              {enLimpieza && (
                <>
                  <Sparkles className="size-5 text-info" />
                  <p className="font-semibold text-info">En limpieza</p>
                </>
              )}
              {pendienteValidacion && (
                <>
                  <AlertTriangle className="size-5 text-accent" />
                  <p className="font-semibold text-accent">
                    Limpia, esperando validación
                  </p>
                </>
              )}
              {fueraServicio && (
                <>
                  <AlertTriangle className="size-5 text-danger" />
                  <p className="font-semibold text-danger">Fuera de servicio</p>
                </>
              )}
            </div>
            <p className="text-sm text-text-secondary">
              {esDisponible &&
                'Lista para asignar a un huésped. Usa "Recepción Express" para alquilarla ahora mismo.'}
              {reservada &&
                (pendienteCargado && !pendiente
                  ? 'Figura como reservada, pero no se encontró ninguna reserva activa.'
                  : porLimpiar
                    ? 'Hay una reserva para esta habitación, pero falta limpiarla antes del check-in.'
                    : 'Hay una reserva para esta habitación. Cuando el cliente se presente, registra su llegada.')}
              {porLimpiar && !reservada &&
                'Falta limpiarla antes de poder asignar a un huésped.'}
              {enLimpieza &&
                'El personal de limpieza está trabajando en esta habitación.'}
              {pendienteValidacion &&
                'Limpieza terminada. Ve a "Limpieza" para validarla y liberarla.'}
              {fueraServicio &&
                'En construcción o reparación. El admin puede reactivarla.'}
            </p>
          </div>

          {/* Reserva pendiente: registrar la llegada del cliente */}
          {pendiente && (
            <div className="rounded-md border-2 border-warning/50 bg-warning/5 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-warning font-semibold">
                    Reserva {pendiente.codigo}
                  </p>
                  <p className="text-base font-semibold text-text-primary flex items-center gap-1.5 mt-0.5">
                    <User className="size-4 text-text-muted shrink-0" />
                    <span className="truncate">{pendiente.nombres} {pendiente.apellidos}</span>
                  </p>
                  {pendiente.telefono && <p className="text-xs text-text-secondary mt-0.5">Tel. {pendiente.telefono}</p>}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-text-muted">Pagado</p>
                  <p className="text-sm font-semibold tabular-nums text-text-primary">
                    S/ {Number(pendiente.monto_pagado).toFixed(2)} <span className="text-text-muted font-normal">de {Number(pendiente.precio_total).toFixed(2)}</span>
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-info/10 rounded-md px-2 py-1.5">
                  <p className="text-info font-semibold uppercase tracking-wide">Llega</p>
                  <p className="text-text-primary font-medium">{fechaHora(pendiente.fecha_check_in)}</p>
                </div>
                {pendiente.fecha_check_out && (
                  <div className="bg-warning/10 rounded-md px-2 py-1.5">
                    <p className="text-warning font-semibold uppercase tracking-wide">Sale</p>
                    <p className="text-text-primary font-medium">{fechaHora(pendiente.fecha_check_out)}</p>
                  </div>
                )}
              </div>

              {(pendiente.llega_hoy || reservada) ? (
                <Button
                  onClick={registrarLlegada}
                  isLoading={busyLlegada}
                  disabled={porLimpiar || enLimpieza || pendienteValidacion}
                  className="w-full"
                >
                  <LogIn className="size-4" />
                  Registrar llegada (check-in)
                </Button>
              ) : (
                <p className="text-xs text-text-secondary">Aún no es el día de llegada. Podrás registrar el check-in ese día.</p>
              )}
              {(porLimpiar || enLimpieza || pendienteValidacion) && (pendiente.llega_hoy || reservada) && (
                <p className="text-xs text-warning">La habitación debe estar limpia y validada para hacer el check-in.</p>
              )}

              {!noShowAbierto ? (
                <button
                  type="button"
                  onClick={() => setNoShowAbierto(true)}
                  className="w-full text-xs text-text-secondary hover:text-danger transition-colors flex items-center justify-center gap-1.5"
                >
                  <UserX className="size-3.5" />
                  El cliente no se presentó / cancelar reserva
                </button>
              ) : (
                <div className="space-y-2 pt-2 border-t border-border-color">
                  <input
                    value={motivoNoShow}
                    onChange={(e) => setMotivoNoShow(e.target.value)}
                    placeholder="Motivo (ej. no llegó, llamó para cancelar)"
                    className="w-full px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
                  />
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setNoShowAbierto(false)} className="flex-1">Volver</Button>
                    <Button variant="danger" size="sm" onClick={marcarNoShow} isLoading={busyNoShow} className="flex-1">
                      <UserX className="size-4" />
                      Cerrar reserva
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Marcada como reservada pero sin ninguna reserva activa */}
          {reservada && pendienteCargado && !pendiente && (
            <div className="rounded-md border border-border-color bg-bg-elevated p-4 space-y-2">
              <p className="text-sm text-text-primary font-medium">Esta habitación figura como reservada, pero no tiene ninguna reserva activa.</p>
              <p className="text-xs text-text-secondary">Probablemente quedó marcada por una reserva anterior. Libérala para poder usarla.</p>
              <Button onClick={liberarHabitacion} isLoading={busyLiberar} className="w-full">
                Liberar habitación
              </Button>
            </div>
          )}

          {/* Información de la habitación */}
          <div className="bg-bg-elevated rounded-md p-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-text-muted">Capacidad</p>
                <p className="text-text-primary font-medium">
                  {habitacion.capacidad} persona{habitacion.capacidad !== 1 ? 's' : ''}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">Precio base/noche</p>
                <p className="text-text-primary font-medium tabular-nums">
                  S/ {Number(habitacion.precio_base_noche).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Amenities */}
            <div className="flex flex-wrap gap-1.5 pt-2 border-t border-border-color">
              {!!habitacion.bano_privado && (
                <Amenity icon={Bath} label="Baño privado" />
              )}
              {!!habitacion.bano_con_jacuzzi && <Amenity icon={Bath} label="Jacuzzi" />}
              {!!habitacion.tiene_tv && <Amenity icon={Tv} label="TV" />}
              {!!habitacion.tiene_cable_tv && <Amenity icon={Tv} label="Cable" />}
              {!!habitacion.tiene_wifi && <Amenity icon={Wifi} label="WiFi" />}
              {!!habitacion.tiene_calefaccion && (
                <Amenity icon={Flame} label="Calefacción" />
              )}
              <Amenity icon={ShoppingBag} label="Tienda" onClick={() => navigate('/tiendita?categoria=utiles_aseo')} />
              <Amenity icon={Coffee} label="Cafetería" onClick={() => navigate('/cafeteria')} />
            </div>

            {habitacion.camas && habitacion.camas.length > 0 && (
              <p className="text-xs text-text-secondary pt-2 border-t border-border-color">
                <span className="text-text-muted">Camas: </span>
                {habitacion.camas
                  .map((c) => `${c.cantidad}× ${c.tipo_cama.replace(/_/g, ' ')}`)
                  .join(', ')}
              </p>
            )}
          </div>

          {/* Acciones según estado */}
          <div className="flex flex-col gap-2 pt-2 border-t border-border-color">
            {esDisponible && (
              <Button
                onClick={() => setRecepcionOpen(true)}
                className="w-full"
              >
                <Zap className="size-4" />
                Recepción Express (cliente llega ahora)
              </Button>
            )}

            {!fueraServicio && (
              <Button
                variant="outline"
                onClick={() => setReservaProgramableOpen(true)}
                className="w-full"
              >
                <CalendarClock className="size-4" />
                Reserva programable (para más adelante)
              </Button>
            )}

            {onCobroRapido && (esDisponible || porLimpiar) && (
              <Button
                variant="outline"
                onClick={() => {
                  onCobroRapido(habitacion);
                  onClose();
                }}
                className="w-full"
              >
                <Receipt className="size-4" />
                Solo registrar un cobro (sin reserva)
              </Button>
            )}

            <Button variant="outline" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal de Recepción Express */}
      <RecepcionExpressModal
        open={recepcionOpen}
        habitacion={habitacion}
        onClose={() => setRecepcionOpen(false)}
        onSaved={() => {
          setRecepcionOpen(false);
          onChange?.();
          onClose();
        }}
      />

      {/* Modal de Reserva programable */}
      <NuevaReservaModal
        open={reservaProgramableOpen}
        habitacionInicial={habitacion}
        onClose={() => setReservaProgramableOpen(false)}
        onCreated={() => {
          setReservaProgramableOpen(false);
          onChange?.();
          onClose();
        }}
      />
    </>
  );
}

function Amenity({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Bath;
  label: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-accent/10 border border-accent/30 text-accent hover:bg-accent/20 transition-colors"
      >
        <Icon className="size-3" />
        {label}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-bg-surface border border-border-color text-text-secondary">
      <Icon className="size-3" />
      {label}
    </span>
  );
}
