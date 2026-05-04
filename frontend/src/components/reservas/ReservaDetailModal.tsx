import { useState } from 'react';
import { toast } from 'sonner';
import {
  Calendar,
  User,
  BedDouble,
  CreditCard,
  LogOut,
  StickyNote,
  CheckCircle,
} from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import {
  ESTADO_PAGO_LABEL,
  ESTADO_RESERVA_LABEL,
  METODO_PAGO_LABEL,
  TIPO_HABITACION_LABEL,
} from '../../types';
import { cn } from '../../lib/cn';
import type { Reserva, EstadoReserva, EstadoPago } from '../../types';

interface ReservaDetailModalProps {
  reserva: Reserva | null;
  onClose: () => void;
  onCheckOut: () => void;
}

export function ReservaDetailModal({
  reserva,
  onClose,
  onCheckOut,
}: ReservaDetailModalProps) {
  const [busy, setBusy] = useState(false);
  if (!reserva) return null;

  const puedeCheckOut =
    reserva.estado === 'activa' || reserva.estado === 'fecha_abierta';

  const handleCheckOut = async () => {
    if (
      !confirm(
        `¿Hacer check-out de la habitación ${reserva.habitacion_numero}? La habitación pasará a "por limpiar" automáticamente.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await api.post(`/reservas/${reserva.id}/checkout`);
      toast.success(
        `Check-out realizado · Hab. ${reserva.habitacion_numero} pasó a limpieza`
      );
      onCheckOut();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!reserva}
      onClose={onClose}
      title={`Reserva ${reserva.codigo}`}
      description={`${reserva.cliente_nombre} · Hab. ${reserva.habitacion_numero}`}
      size="lg"
    >
      <div className="space-y-4">
        {/* Estado y pago badges */}
        <div className="flex flex-wrap items-center gap-2">
          <BadgeEstado estado={reserva.estado} />
          <BadgePago estado={reserva.estado_pago} />
          {reserva.metodo_pago && (
            <span className="px-2 py-0.5 rounded-full bg-bg-elevated border border-border-color text-text-secondary text-xs">
              {METODO_PAGO_LABEL[reserva.metodo_pago]}
            </span>
          )}
        </div>

        {/* Info del cliente */}
        <Section title="Cliente" icon={User}>
          <Row label="Nombre" value={reserva.cliente_nombre} />
          <Row label="Documento" value={reserva.cliente_documento} />
        </Section>

        {/* Info de la habitación */}
        <Section title="Habitación" icon={BedDouble}>
          <Row
            label="Número"
            value={`${reserva.habitacion_numero} · Piso ${reserva.habitacion_piso}`}
          />
          <Row
            label="Tipo"
            value={TIPO_HABITACION_LABEL[reserva.habitacion_tipo]}
          />
        </Section>

        {/* Fechas */}
        <Section title="Estancia" icon={Calendar}>
          <Row label="Check-in" value={formatDateTime(reserva.fecha_check_in)} />
          {reserva.fecha_check_out && (
            <Row
              label="Check-out previsto"
              value={formatDateTime(reserva.fecha_check_out)}
            />
          )}
          {reserva.fecha_check_out_real && (
            <Row
              label="Check-out real"
              value={formatDateTime(reserva.fecha_check_out_real)}
            />
          )}
          {reserva.noches !== null && reserva.noches > 0 && (
            <Row label="Noches" value={String(reserva.noches)} />
          )}
          {reserva.horas !== null && reserva.horas > 0 && (
            <Row label="Horas" value={String(reserva.horas)} />
          )}
        </Section>

        {/* Pago */}
        <Section title="Pago" icon={CreditCard}>
          <Row
            label="Total"
            value={`S/ ${Number(reserva.precio_total).toFixed(2)}`}
            highlight
          />
          <Row
            label="Pagado"
            value={`S/ ${Number(reserva.monto_pagado).toFixed(2)}`}
          />
          {Number(reserva.descuento_aplicado) > 0 && (
            <Row
              label="Descuento aplicado"
              value={`S/ ${Number(reserva.descuento_aplicado).toFixed(2)}`}
            />
          )}
        </Section>

        {/* Notas */}
        {reserva.notas && (
          <Section title="Notas" icon={StickyNote}>
            <p className="text-sm text-text-primary whitespace-pre-wrap">
              {reserva.notas}
            </p>
          </Section>
        )}

        {/* Botones */}
        <div className="flex justify-end gap-2 pt-4 border-t border-border-color">
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          {puedeCheckOut && (
            <Button onClick={handleCheckOut} isLoading={busy}>
              <LogOut className="size-4" />
              Hacer check-out
            </Button>
          )}
          {reserva.estado === 'check_out' && (
            <div className="flex items-center gap-1.5 text-success text-sm font-medium px-3">
              <CheckCircle className="size-4" />
              Reserva cerrada
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ============================================================================
// Subcomponentes
// ============================================================================

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Calendar;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="size-4 text-accent" />
        <h3 className="text-xs font-semibold text-accent uppercase tracking-wide">
          {title}
        </h3>
      </div>
      <div className="space-y-1.5 pl-6">{children}</div>
    </div>
  );
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex justify-between text-sm gap-2">
      <span className="text-text-secondary">{label}</span>
      <span
        className={cn(
          'text-right',
          highlight ? 'text-accent font-semibold' : 'text-text-primary'
        )}
      >
        {value}
      </span>
    </div>
  );
}

const ESTADO_RESERVA_COLOR: Record<EstadoReserva, string> = {
  activa: 'bg-info/15 border-info/40 text-info',
  check_out: 'bg-success/15 border-success/40 text-success',
  cancelada: 'bg-danger/15 border-danger/40 text-danger',
  fecha_abierta: 'bg-purple-500/15 border-purple-500/40 text-purple-400',
  no_show: 'bg-bg-elevated border-border-color text-text-secondary',
};

function BadgeEstado({ estado }: { estado: EstadoReserva }) {
  return (
    <span
      className={cn(
        'px-2 py-0.5 rounded-full text-xs font-medium border',
        ESTADO_RESERVA_COLOR[estado]
      )}
    >
      {ESTADO_RESERVA_LABEL[estado]}
    </span>
  );
}

const ESTADO_PAGO_COLOR: Record<EstadoPago, string> = {
  pagado: 'bg-success/15 border-success/40 text-success',
  pendiente: 'bg-warning/15 border-warning/40 text-warning',
  parcial: 'bg-accent/15 border-accent/40 text-accent',
  reembolsado: 'bg-bg-elevated border-border-color text-text-secondary',
};

function BadgePago({ estado }: { estado: EstadoPago }) {
  return (
    <span
      className={cn(
        'px-2 py-0.5 rounded-full text-xs font-medium border',
        ESTADO_PAGO_COLOR[estado]
      )}
    >
      {ESTADO_PAGO_LABEL[estado]}
    </span>
  );
}

function formatDateTime(s: string): string {
  return new Date(s).toLocaleString('es-PE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
