import { useEffect, useState } from 'react';
import {
  Bed,
  Bath,
  Tv,
  Wifi,
  Wind,
  Flame,
  Waves,
  Blinds,
  ShowerHead,
  Loader2,
  CheckCircle,
  XCircle,
  Armchair,
  Sparkles,
} from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { api, ApiError } from '../../services/api';
import type {
  HabitacionDetalle,
  Habitacion,
  EstadoOcupacion,
  EstadoLimpieza,
  EstadoMobiliario,
} from '../../types';
import {
  TIPO_HABITACION_LABEL,
  ESTADO_OCUPACION_LABEL,
  ESTADO_LIMPIEZA_LABEL,
  TIPO_MOBILIARIO_LABEL,
  ESTADO_MOBILIARIO_LABEL,
} from '../../types';
import { cn } from '../../lib/cn';

interface HabitacionDetailModalProps {
  habitacion: Habitacion | null;
  onClose: () => void;
}

const TIPO_CAMA_LABEL: Record<string, string> = {
  individual: 'Individual',
  matrimonial: 'Matrimonial',
  queen: 'Queen',
  king: 'King',
  litera_individual: 'Litera individual',
  litera_matrimonial: 'Litera matrimonial',
  sofa_cama: 'Sofá cama',
};

export function HabitacionDetailModal({
  habitacion,
  onClose,
}: HabitacionDetailModalProps) {
  const [detalle, setDetalle] = useState<HabitacionDetalle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!habitacion) return;
    setLoading(true);
    setError(null);
    api
      .get<HabitacionDetalle>(`/habitaciones/${habitacion.id}`)
      .then(setDetalle)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Error'))
      .finally(() => setLoading(false));
  }, [habitacion]);

  if (!habitacion) return null;

  return (
    <Modal
      open={!!habitacion}
      onClose={onClose}
      title={`Habitación ${habitacion.numero}`}
      description={`${TIPO_HABITACION_LABEL[habitacion.tipo]} · Piso ${habitacion.piso}`}
      size="lg"
    >
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="size-6 text-accent animate-spin" />
        </div>
      )}

      {error && (
        <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
          {error}
        </div>
      )}

      {detalle && (
        <div className="space-y-6">
          {/* Estado actual */}
          <div className="grid grid-cols-2 gap-3">
            <EstadoBox
              label="Ocupación"
              value={ESTADO_OCUPACION_LABEL[detalle.estado_ocupacion as EstadoOcupacion]}
              estado={detalle.estado_ocupacion}
              tipo="ocupacion"
            />
            <EstadoBox
              label="Limpieza"
              value={ESTADO_LIMPIEZA_LABEL[detalle.estado_limpieza as EstadoLimpieza]}
              estado={detalle.estado_limpieza}
              tipo="limpieza"
            />
          </div>

          {/* Camas */}
          <Section icon={Bed} title="Camas">
            {detalle.camas.length === 0 ? (
              <p className="text-sm text-text-secondary">Sin camas registradas</p>
            ) : (
              <ul className="space-y-1">
                {detalle.camas.map((cama, idx) => (
                  <li
                    key={idx}
                    className="flex items-center gap-2 text-sm text-text-primary"
                  >
                    <span className="size-1.5 rounded-full bg-accent" />
                    <span className="font-medium">{cama.cantidad}×</span>
                    <span>{TIPO_CAMA_LABEL[cama.tipo_cama] ?? cama.tipo_cama}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-text-muted mt-2">
              Capacidad total: {detalle.capacidad}{' '}
              {detalle.capacidad === 1 ? 'persona' : 'personas'}
            </p>
          </Section>

          {/* Mobiliario */}
          <Section icon={Armchair} title="Mobiliario">
            {detalle.mobiliario.length === 0 ? (
              <p className="text-sm text-text-secondary">Sin mobiliario registrado</p>
            ) : (
              <ul className="space-y-1.5">
                {detalle.mobiliario.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm text-text-primary"
                  >
                    <span className="font-medium">{item.cantidad}×</span>
                    <span>{TIPO_MOBILIARIO_LABEL[item.tipo_item] ?? item.tipo_item}</span>
                    <span
                      className={cn(
                        'text-xs px-1.5 py-0.5 rounded-full border font-medium',
                        estadoMobiliarioColor(item.estado)
                      )}
                    >
                      {ESTADO_MOBILIARIO_LABEL[item.estado] ?? item.estado}
                    </span>
                    {item.notas && (
                      <span className="text-xs text-text-muted">— {item.notas}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Comodidades */}
          <Section icon={Sparkles} title="Comodidades">
            <div className="grid sm:grid-cols-2 gap-2">
              <FeatureRow label="Baño privado" active={!!detalle.bano_privado} icon={Bath} />
              <FeatureRow label="Ducha" active={!!detalle.tiene_ducha} icon={ShowerHead} />
              <FeatureRow label="Jacuzzi" active={!!detalle.bano_con_jacuzzi} icon={Waves} />
              <FeatureRow label="TV" active={!!detalle.tiene_tv} icon={Tv} />
              <FeatureRow label="TV cable" active={!!detalle.tiene_cable_tv} icon={Tv} />
              <FeatureRow label="Control remoto" active={!!detalle.tiene_control_remoto} />
              <FeatureRow label="WiFi" active={!!detalle.tiene_wifi} icon={Wifi} />
              <FeatureRow label="Calefacción" active={!!detalle.tiene_calefaccion} icon={Flame} />
              <FeatureRow label="Ventana" active={!!detalle.tiene_ventana} icon={Blinds} />
              <FeatureRow label="Balcón" active={!!detalle.tiene_balcon} icon={Wind} />
            </div>
          </Section>

          {/* Precio y notas */}
          <div className="bg-bg-elevated rounded-md p-4 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-text-secondary">Precio base / noche</span>
              <span className="text-lg font-semibold text-accent">
                S/ {Number(detalle.precio_base_noche).toFixed(2)}
              </span>
            </div>
            {detalle.notas && (
              <div>
                <p className="text-xs text-text-muted">Notas</p>
                <p className="text-sm text-text-primary">{detalle.notas}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

// ============================================================================
// Subcomponentes
// ============================================================================

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Bed;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="size-4 text-accent" />
        <h3 className="text-sm font-medium text-text-primary">{title}</h3>
      </div>
      <div className="pl-6">{children}</div>
    </div>
  );
}

function estadoMobiliarioColor(estado: EstadoMobiliario): string {
  const colors: Record<EstadoMobiliario, string> = {
    bueno: 'bg-success/10 border-success/40 text-success',
    danado: 'bg-warning/10 border-warning/40 text-warning',
    faltante: 'bg-danger/10 border-danger/40 text-danger',
  };
  return colors[estado] ?? 'bg-bg-elevated border-border-color text-text-muted';
}

function FeatureRow({
  label,
  active,
  icon: Icon,
}: {
  label: string;
  active: boolean;
  icon?: typeof Wifi;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 text-sm',
        active ? 'text-text-primary' : 'text-text-muted line-through'
      )}
    >
      {active ? (
        <CheckCircle className="size-4 text-success shrink-0" />
      ) : (
        <XCircle className="size-4 text-text-muted shrink-0" />
      )}
      {Icon && <Icon className="size-3.5 text-text-secondary" />}
      <span>{label}</span>
    </div>
  );
}

function EstadoBox({
  label,
  value,
  estado,
  tipo,
}: {
  label: string;
  value: string;
  estado: string;
  tipo: 'ocupacion' | 'limpieza';
}) {
  const colors: Record<string, string> = {
    // ocupación
    disponible: 'bg-success/10 border-success/40 text-success',
    ocupada: 'bg-info/10 border-info/40 text-info',
    reservada: 'bg-warning/10 border-warning/40 text-warning',
    fuera_de_servicio: 'bg-bg-elevated border-border-color text-text-muted',
    // limpieza
    limpia: 'bg-success/10 border-success/40 text-success',
    sucia: 'bg-fuchsia-500/10 border-fuchsia-500/40 text-fuchsia-500',
    en_limpieza: 'bg-cyan-500/10 border-cyan-500/40 text-cyan-500',
    limpieza_pendiente_validacion: 'bg-violet-500/10 border-violet-500/40 text-violet-600',
  };
  const cls = colors[estado] ?? 'bg-bg-elevated border-border-color text-text-primary';
  void tipo;

  return (
    <div className={cn('rounded-md border-2 p-3', cls)}>
      <p className="text-xs opacity-80">{label}</p>
      <p className="text-base font-semibold mt-0.5">{value}</p>
    </div>
  );
}
