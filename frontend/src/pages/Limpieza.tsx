import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Sparkles,
  Clock,
  CheckCircle2,
  PlayCircle,
  XCircle,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/dialogs/Modal';
import { cn } from '../lib/cn';
import type { LimpiezaRegistro } from '../types';

const ESTADOS_LIMPIEZA = {
  pendiente: { label: 'Por limpiar', color: 'warning', icon: Sparkles },
  en_progreso: { label: 'En progreso', color: 'info', icon: Clock },
  completada_por_limpieza: {
    label: 'Esperando validación',
    color: 'accent',
    icon: AlertTriangle,
  },
  validada_por_recepcion: { label: 'Validada', color: 'success', icon: CheckCircle2 },
  rechazada: { label: 'Rechazada', color: 'danger', icon: XCircle },
} as const;

export default function LimpiezaPage() {
  const { user } = useAuth();
  const { on } = useSocket();

  const { data, loading, error, refetch } = useApi<LimpiezaRegistro[]>(() =>
    api.get('/limpieza/pendientes?_t=' + Date.now())
  );

  // Polling de respaldo cada 5 segundos
  useEffect(() => {
    const interval = setInterval(() => refetch(), 5000);
    return () => clearInterval(interval);
  }, [refetch]);

  // Polling de respaldo cada 5 segundos
  useEffect(() => {
    const interval = setInterval(() => refetch(), 5000);
    return () => clearInterval(interval);
  }, [refetch]);
// Polling de respaldo cada 5 segundos
  useEffect(() => {
    const interval = setInterval(() => refetch(), 5000);
    return () => clearInterval(interval);
  }, [refetch]);
  // Suscribirse a eventos de tiempo real
  useEffect(() => {
    const off1 = on('limpieza:cambio', () => refetch());
    const off2 = on('limpieza:lista_para_validar', () => refetch());
    const off3 = on('limpieza:validada', () => refetch());
    const off4 = on('limpieza:rechazada', (data: any) => {
      refetch();
      if (user?.rol === 'limpieza') {
        toast.error(
          `Habitación ${data?.habitacion_numero ?? ''} rechazada · ${data?.motivo ?? 'Revisa los detalles'}`,
          { duration: 8000 }
        );
      }
    });
    const off5 = on('limpieza:nueva_pendiente', () => refetch());
    const off6 = on('habitacion:disponible', () => refetch());
    return () => {
      off1();
      off2();
      off3();
      off4();
      off5();
      off6();
    };
  }, [on, refetch, user]);

  // Estado de modales
  const [modalRechazar, setModalRechazar] = useState<LimpiezaRegistro | null>(null);

  if (!user) return null;

  const registros = data ?? [];

  // Banner especial para recepción si hay habs por validar
  const porValidar = registros.filter((r) => r.estado === 'completada_por_limpieza');
  const muestraBanner =
    (user.rol === 'recepcionista' || user.rol === 'admin') && porValidar.length > 0;

  return (
    <>
      <Header
        title="Limpieza"
        description={
          user.rol === 'limpieza'
            ? 'Habitaciones que necesitan tu atención'
            : 'Flujo de limpieza y validación'
        }
      />

      <div className="flex-1 p-8 space-y-4">
        {/* Banner urgente: hay habs por validar */}
        {muestraBanner && (
          <div className="bg-accent/10 border-2 border-accent/40 rounded-lg p-4 flex items-center gap-4">
            <AlertTriangle className="size-6 text-accent shrink-0" />
            <div>
              <p className="text-text-primary font-medium">
                {porValidar.length} habitación(es) lista(s) para validar
              </p>
              <p className="text-sm text-text-secondary">
                Revisa cada una y valida o rechaza la limpieza.
              </p>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-6 text-accent animate-spin" />
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
            Error: {error}
          </div>
        )}

        {/* Lista vacía */}
        {!loading && !error && registros.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center">
              <div className="size-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="size-8 text-success" />
              </div>
              <p className="text-text-primary font-medium text-lg">
                ¡Todo está limpio!
              </p>
              <p className="text-sm text-text-secondary mt-1">
                No hay habitaciones pendientes en este momento.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Lista de registros */}
        {!loading && registros.length > 0 && (
          <div className="space-y-3">
            {registros.map((r) => (
              <RegistroCard
                key={r.id}
                registro={r}
                userRol={user.rol}
                userId={user.id}
                onActionDone={refetch}
                onRechazar={() => setModalRechazar(r)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal de rechazo */}
      <ModalRechazar
        registro={modalRechazar}
        onClose={() => setModalRechazar(null)}
        onDone={() => {
          setModalRechazar(null);
          refetch();
        }}
      />
    </>
  );
}

// ============================================================================
// RegistroCard - una tarjeta por registro de limpieza
// ============================================================================

interface RegistroCardProps {
  registro: LimpiezaRegistro;
  userRol: 'admin' | 'recepcionista' | 'limpieza';
  userId: number;
  onActionDone: () => void;
  onRechazar: () => void;
}

function RegistroCard({
  registro,
  userRol,
  userId,
  onActionDone,
  onRechazar,
}: RegistroCardProps) {
  const [busy, setBusy] = useState(false);
  const meta = ESTADOS_LIMPIEZA[registro.estado as keyof typeof ESTADOS_LIMPIEZA] ?? {
    label: registro.estado,
    color: 'default',
    icon: Sparkles,
  };
  const Icon = meta.icon;

  const colorBox = {
    warning: 'bg-warning/10 border-warning/40',
    info: 'bg-info/10 border-info/40',
    accent: 'bg-accent/10 border-accent/40',
    success: 'bg-success/10 border-success/40',
    danger: 'bg-danger/10 border-danger/40',
    default: 'bg-bg-elevated border-border-color',
  }[meta.color];

  const colorText = {
    warning: 'text-warning',
    info: 'text-info',
    accent: 'text-accent',
    success: 'text-success',
    danger: 'text-danger',
    default: 'text-text-secondary',
  }[meta.color];

  // ACCIONES POR ROL
  const puedeTomar =
    registro.estado === 'pendiente' &&
    (userRol === 'limpieza' || userRol === 'admin');

  const puedeCompletar =
    registro.estado === 'en_progreso' &&
    (userRol === 'limpieza' || userRol === 'admin') &&
    (registro.empleado_limpieza_id === userId || userRol === 'admin');

  const puedeValidar =
    registro.estado === 'completada_por_limpieza' &&
    (userRol === 'recepcionista' || userRol === 'admin');

  // HANDLERS
  const handleTomar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/tomar`, { turno: 'mañana' });
      toast.success(`Has tomado la habitación ${registro.habitacion_numero}`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompletar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/completar`, {});
      toast.success(`Habitación ${registro.habitacion_numero} marcada como limpia`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const handleValidar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/validar`, {});
      toast.success(`Habitación ${registro.habitacion_numero} validada y disponible`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className={cn('border-2', colorBox)}>
      <CardContent className="p-5 flex items-center gap-4 flex-wrap">
        {/* Número de habitación grande */}
        <div className="size-16 rounded-lg bg-bg-surface border border-border-color flex items-center justify-center shrink-0">
          <span className="text-2xl font-bold text-text-primary">
            {registro.habitacion_numero}
          </span>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-text-primary">
            Habitación {registro.habitacion_numero}
            <span className="text-text-muted text-sm font-normal ml-2">
              · Piso {registro.habitacion_piso}
            </span>
          </p>
          <div className={cn('flex items-center gap-1.5 mt-1 text-sm', colorText)}>
            <Icon className="size-4" />
            <span className="font-medium">{meta.label}</span>
          </div>
          {registro.empleado_nombre && (
            <p className="text-xs text-text-secondary mt-1">
              👤 {registro.empleado_nombre}
              {registro.duracion_minutos !== null && registro.duracion_minutos > 0 && (
                <span> · {registro.duracion_minutos} min</span>
              )}
            </p>
          )}
          {registro.notas_limpieza && (
            <p className="text-xs text-text-secondary mt-1 italic">
              "{registro.notas_limpieza}"
            </p>
          )}
          {/* Motivo de rechazo visible para limpieza */}
          {registro.estado === 'rechazada' && (registro as any).motivo_rechazo && (
            <p className="text-xs text-danger mt-1 flex items-center gap-1">
              <XCircle className="size-3 shrink-0" />
              Motivo: {(registro as any).motivo_rechazo}
            </p>
          )}
        </div>

        {/* Acciones */}
        <div className="flex gap-2 flex-wrap">
          {puedeTomar && (
            <Button onClick={handleTomar} isLoading={busy} size="md">
              <PlayCircle className="size-4" />
              Empezar limpieza
            </Button>
          )}
          {puedeCompletar && (
            <Button onClick={handleCompletar} isLoading={busy} size="md">
              <CheckCircle2 className="size-4" />
              Marcar como limpia
            </Button>
          )}
          {puedeValidar && (
            <>
              <Button onClick={handleValidar} isLoading={busy} size="md">
                <CheckCircle2 className="size-4" />
                Validar
              </Button>
              <Button
                onClick={onRechazar}
                disabled={busy}
                variant="outline"
                size="md"
              >
                <XCircle className="size-4" />
                Rechazar
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// ModalRechazar - modal con textarea para indicar motivo de rechazo
// ============================================================================

function ModalRechazar({
  registro,
  onClose,
  onDone,
}: {
  registro: LimpiezaRegistro | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (registro) setMotivo('');
  }, [registro]);

  if (!registro) return null;

  const handleSubmit = async () => {
    if (motivo.trim().length < 3) {
      toast.error('El motivo debe tener al menos 3 caracteres');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/rechazar`, { motivo: motivo.trim() });
      toast.success(`Habitación ${registro.habitacion_numero} rechazada · re-limpiar`);
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!registro}
      onClose={onClose}
      title={`Rechazar limpieza · Hab. ${registro.habitacion_numero}`}
      description="Indica qué falta o por qué no fue aceptada. La habitación volverá a estado 'por limpiar'."
      size="md"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor="motivo"
            className="text-sm font-medium text-text-secondary block mb-2"
          >
            Motivo del rechazo
          </label>
          <textarea
            id="motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: Falta limpiar el baño, no se cambió la sábana, etc."
            rows={4}
            className="w-full px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted hover:border-border-hover focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="outline" disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} variant="danger" isLoading={busy}>
            Rechazar limpieza
          </Button>
        </div>
      </div>
    </Modal>
  );
}
