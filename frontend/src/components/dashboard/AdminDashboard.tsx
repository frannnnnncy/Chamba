import { useEffect, useState } from 'react';
import {
  BedDouble,
  CheckCircle2,
  Calendar,
  Sparkles,
  Users,
  AlertTriangle,
  Bookmark,
  Wrench,
  Clock,
  PackageX,
  Home,
  ShoppingCart,
  ArrowDownCircle,
  ArrowUpCircle,
  CalendarCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApi } from '../../hooks/useApi';
import { useStockBajoCount } from '../../hooks/useStockBajoCount';
import { api, ApiError } from '../../services/api';
import { StatCard } from './StatCard';
import { RoomsByFloor } from './RoomsByFloor';
import { RoomLegend } from './RoomTile';
import { CobroRapidoCard } from './CobroRapidoCard';
import { AperturaCajaCard } from './AperturaCajaCard';
import { TiendaCard } from './TiendaCard';
import { GraficosPorTurno } from './GraficosPorTurno';
import { CobroHoraExtraModal } from './CobroHoraExtraModal';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import type { Habitacion, DashboardStats } from '../../types';
import { useNavigate } from 'react-router-dom';
import { hoyLocal, formatFechaLocal } from '../../lib/fecha';

interface ReservaPasada {
  id: number;
  codigo: string;
  horas: number;
  fecha_check_out: string;
  habitacion_numero: string;
  habitacion_piso: number;
  habitacion_tipo: string;
  habitacion_id: number;
  cliente_nombre: string;
  minutos_pasados: number;
}

interface LlegadaHoy {
  id: number;
  codigo: string;
  fecha_check_in: string;
  tipo_estancia: string;
  habitacion_id: number;
  habitacion_numero: string;
  habitacion_piso: number;
  cliente_nombre: string;
  cliente_telefono: string | null;
}

interface CobrosResumenHoy {
  total: { total_cobros: number; total_monto: number };
}

interface VentasResumenHoy {
  total_monto: number;
  total_ventas: number;
}

interface GastoDelDia {
  fecha: string;
  monto: number;
}

export function AdminDashboard() {
  const navigate = useNavigate();
  const stats = useApi<DashboardStats>(() => api.get('/habitaciones/dashboard'));
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'));
  const stockBajo = useStockBajoCount();

  const cobrosHoy = useApi<CobrosResumenHoy>(() => api.get('/cobros/resumen/hoy'));
  const ventasHoy = useApi<VentasResumenHoy>(() => api.get('/productos/ventas/resumen/hoy'));
  const mesActual = formatFechaLocal(new Date()).slice(0, 7);
  const gastosMes = useApi<GastoDelDia[]>(() => api.get(`/presupuesto/gastos?mes=${mesActual}`));

  const [pasadasDeHora, setPasadasDeHora] = useState<ReservaPasada[]>([]);
  const [modalCobroExtra, setModalCobroExtra] = useState<ReservaPasada | null>(null);

  useEffect(() => {
    function cargar() {
      api.get<ReservaPasada[]>('/reservas/pasadas-de-hora')
        .then(data => setPasadasDeHora(data))
        .catch(() => {});
    }
    cargar();
    const interval = setInterval(cargar, 60000);
    return () => clearInterval(interval);
  }, []);

  // Reservas programadas cuyo día de llegada ya es hoy — hay que confirmar
  // si el huésped se presentó o marcarlo como no-show.
  const [llegadasHoy, setLlegadasHoy] = useState<LlegadaHoy[]>([]);
  const [busyLlegada, setBusyLlegada] = useState<number | null>(null);

  function cargarLlegadasHoy() {
    api.get<LlegadaHoy[]>('/reservas/llegan-hoy')
      .then(data => setLlegadasHoy(data))
      .catch(() => {});
  }

  useEffect(() => {
    cargarLlegadasHoy();
    const interval = setInterval(cargarLlegadasHoy, 60000);
    return () => clearInterval(interval);
  }, []);

  async function marcarLlegada(r: LlegadaHoy) {
    setBusyLlegada(r.id);
    try {
      await api.post(`/reservas/${r.id}/marcar-llegada`, {});
      toast.success(`✓ Check-in confirmado — Hab. ${r.habitacion_numero}`);
      cargarLlegadasHoy();
      habs.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyLlegada(null);
    }
  }

  async function marcarNoShow(r: LlegadaHoy) {
    const motivo = prompt(`¿Por qué no llegó ${r.cliente_nombre} (Hab. ${r.habitacion_numero})?`);
    if (motivo === null) return;
    setBusyLlegada(r.id);
    try {
      await api.post(`/reservas/${r.id}/cancelar`, { motivo: motivo.trim() || 'No se presentó', no_show: true });
      toast.success('Reserva marcada como no-show');
      cargarLlegadasHoy();
      habs.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyLlegada(null);
    }
  }

  function formatMinutos(min: number): string {
    if (min < 60) return `${min} min`;
    if (min >= 2880) return `${Math.floor(min / 1440)} días`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    return m > 0 ? `${h}h ${m}min` : `${h}h`;
  }

  const hoyISO = hoyLocal();
  const hospedajeHoy = cobrosHoy.data?.total.total_monto ?? 0;
  const tiendaHoy = ventasHoy.data?.total_monto ?? 0;
  const gastosHoy = (gastosMes.data ?? [])
    .filter((g) => g.fecha === hoyISO)
    .reduce((sum, g) => sum + Number(g.monto), 0);
  const balanceHoy = hospedajeHoy + tiendaHoy - gastosHoy;

  return (
    <div className="space-y-6">
      {llegadasHoy.length > 0 && (
        <div className="bg-info/10 border-2 border-info/40 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="size-5 text-info shrink-0" />
            <div>
              <p className="text-text-primary font-semibold">
                {llegadasHoy.length} reserva{llegadasHoy.length !== 1 ? 's' : ''} programada{llegadasHoy.length !== 1 ? 's' : ''} para hoy
              </p>
              <p className="text-xs text-text-secondary">Confirma si el huésped llegó, o márcalo como no-show si no se presentó</p>
            </div>
          </div>
          <div className="space-y-2">
            {llegadasHoy.map(r => (
              <div key={r.id} className="flex items-center justify-between bg-bg-elevated rounded-md px-3 py-2 flex-wrap gap-2">
                <div className="flex items-center gap-3">
                  <div className="size-9 rounded-md bg-info/15 flex items-center justify-center">
                    <span className="text-sm font-bold text-info">{r.habitacion_numero}</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{r.cliente_nombre}</p>
                    <p className="text-xs text-text-secondary">
                      Piso {r.habitacion_piso} · {r.codigo} · {new Date(r.fecha_check_in).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => marcarLlegada(r)}
                    disabled={busyLlegada === r.id}
                    className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md bg-success/15 text-success hover:bg-success/25 transition-colors shrink-0 disabled:opacity-50"
                  >
                    <UserCheck className="size-3.5" />
                    Llegó
                  </button>
                  <button
                    onClick={() => marcarNoShow(r)}
                    disabled={busyLlegada === r.id}
                    className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-md bg-danger/15 text-danger hover:bg-danger/25 transition-colors shrink-0 disabled:opacity-50"
                  >
                    <UserX className="size-3.5" />
                    No llegó
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pasadasDeHora.length > 0 && (
        <div className="bg-danger/10 border-2 border-danger/40 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="size-5 text-danger shrink-0" />
            <div>
              <p className="text-text-primary font-semibold">
                {pasadasDeHora.length} {pasadasDeHora.length !== 1 ? 'habitaciones' : 'habitación'} con cliente{pasadasDeHora.length !== 1 ? 's' : ''} pasado{pasadasDeHora.length !== 1 ? 's' : ''} de hora
              </p>
              <p className="text-xs text-text-secondary">Requieren atención — extender o hacer check-out</p>
            </div>
          </div>
          <div className="space-y-2">
            {pasadasDeHora.map(r => (
              <div key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-bg-elevated rounded-md px-3 py-2 cursor-pointer hover:bg-danger/10 transition"
                onClick={() => {
                  const hab = habs.data?.find(h => h.id === r.habitacion_id);
                  if (hab) {
                    document.getElementById(`hab-tile-${r.habitacion_id}`)?.scrollIntoView({ behavior: 'smooth' });
                  }
                }}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="size-9 shrink-0 rounded-md bg-danger/15 flex items-center justify-center">
                    <span className="text-sm font-bold text-danger">{r.habitacion_numero}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text-primary">{r.cliente_nombre}</p>
                    <p className="text-xs text-text-secondary">
                      Piso {r.habitacion_piso} · {r.horas ? `${r.horas}h contratada${r.horas !== 1 ? 's' : ''}` : 'Pasó la hora de salida'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-auto">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setModalCobroExtra(r);
                    }}
                    className="text-xs font-medium px-2.5 py-1 rounded-md bg-danger/15 text-danger hover:bg-danger/25 transition-colors shrink-0"
                  >
                    Registrar cobro
                  </button>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-danger tabular-nums">
                      +{formatMinutos(Number(r.minutos_pasados))}
                    </p>
                    <p className="text-xs text-text-muted">pasado del horario</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <IngresoCard
          label="Hospedaje"
          hint="Hoy"
          value={hospedajeHoy}
          icon={Home}
          tone="info"
          loading={cobrosHoy.loading}
        />
        <IngresoCard
          label="Tienda"
          hint="Hoy"
          value={tiendaHoy}
          icon={ShoppingCart}
          tone="warning"
          loading={ventasHoy.loading}
        />
        <IngresoCard
          label="Gastos"
          hint="Hoy"
          value={gastosHoy}
          icon={ArrowDownCircle}
          tone="danger"
          loading={gastosMes.loading}
        />
        <IngresoCard
          label="Balance"
          hint="Hoy"
          value={balanceHoy}
          icon={ArrowUpCircle}
          tone="success"
          loading={cobrosHoy.loading || ventasHoy.loading || gastosMes.loading}
        />
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Mapa de habitaciones</CardTitle>
              <p className="text-sm text-text-secondary mt-1">
                Vista general de las {habs.data?.length ?? 25} habitaciones del hotel
              </p>
            </div>
            <RoomLegend />
          </div>
        </CardHeader>
        <CardContent>
          {habs.loading && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {Array.from({ length: 25 }).map((_, i) => (
                <div key={i} className="h-32 rounded-xl bg-bg-elevated animate-pulse" />
              ))}
            </div>
          )}
          {habs.error && (
            <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
              Error cargando habitaciones: {habs.error}
            </div>
          )}
          {habs.data && habs.data.length > 0 && (
            <RoomsByFloor
              habitaciones={habs.data}
              onChange={() => {
                habs.refetch();
                stats.refetch();
              }}
            />
          )}
        </CardContent>
      </Card>

      <GraficosPorTurno />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        <StatCard
          label="Disponibles"
          onClick={() => navigate('/habitaciones?estado=disponible')}
          value={stats.data?.hab_disponibles ?? 0}
          icon={CheckCircle2}
          tone="success"
          loading={stats.loading}
        />
        <StatCard
          label="Ocupadas"
          onClick={() => navigate('/habitaciones?estado=ocupada')}
          value={stats.data?.hab_ocupadas ?? 0}
          icon={BedDouble}
          tone="info"
          loading={stats.loading}
        />
        <StatCard
          label="Reservadas"
          onClick={() => navigate('/reservas?estado=activa')}
          value={stats.data?.hab_reservadas ?? 0}
          icon={Bookmark}
          tone="accent"
          loading={stats.loading}
        />
        <StatCard
          label="Por limpiar"
          onClick={() => navigate('/limpieza')}
          value={stats.data?.hab_por_limpiar ?? 0}
          icon={Sparkles}
          tone="warning"
          loading={stats.loading}
        />
        <StatCard
          label="En limpieza"
          onClick={() => navigate('/limpieza')}
          value={stats.data?.hab_en_limpieza ?? 0}
          icon={Wrench}
          tone="info"
          loading={stats.loading}
        />
        <StatCard
          label="Por validar"
          onClick={() => navigate('/limpieza')}
          value={stats.data?.hab_pendiente_validacion ?? 0}
          icon={AlertTriangle}
          tone="warning"
          loading={stats.loading}
          hint="Limpieza terminada, esperando validación"
        />
        <StatCard
          label="Reservas activas"
          onClick={() => navigate('/reservas')}
          value={stats.data?.reservas_activas ?? 0}
          icon={Calendar}
          tone="accent"
          loading={stats.loading}
        />
        <StatCard
          label="Clientes frecuentes"
          onClick={() => navigate('/clientes')}
          value={stats.data?.clientes_frecuentes ?? 0}
          icon={Users}
          tone="default"
          loading={stats.loading}
        />
        <StatCard
          label="Stock bajo"
          onClick={() => navigate('/productos')}
          value={stockBajo.cantidad}
          icon={PackageX}
          tone={stockBajo.cantidad > 0 ? 'danger' : 'default'}
          loading={stockBajo.cargando}
          hint="Productos con menos de 5 unidades"
        />
      </div>

      <AperturaCajaCard />
      <CobroRapidoCard />
      <TiendaCard />

      {modalCobroExtra && (
        <CobroHoraExtraModal
          reservaId={modalCobroExtra.id}
          clienteNombre={modalCobroExtra.cliente_nombre}
          habitacionNumero={modalCobroExtra.habitacion_numero}
          onClose={() => setModalCobroExtra(null)}
          onGuardado={() => {
            api.get<ReservaPasada[]>('/reservas/pasadas-de-hora')
              .then(data => setPasadasDeHora(data))
              .catch(() => {});
          }}
        />
      )}
    </div>
  );
}

function IngresoCard({
  label,
  hint,
  value,
  icon: Icon,
  tone,
  loading,
}: {
  label: string;
  hint: string;
  value: number;
  icon: typeof Home;
  tone: 'info' | 'warning' | 'danger' | 'success';
  loading: boolean;
}) {
  const toneStyles = {
    info: { bg: 'bg-info/10', border: 'border-info/20', iconBg: 'bg-info/15', text: 'text-info' },
    warning: { bg: 'bg-warning/10', border: 'border-warning/20', iconBg: 'bg-warning/15', text: 'text-warning' },
    danger: { bg: 'bg-danger/10', border: 'border-danger/20', iconBg: 'bg-danger/15', text: 'text-danger' },
    success: { bg: 'bg-success/10', border: 'border-success/20', iconBg: 'bg-success/15', text: 'text-success' },
  }[tone];

  return (
    <Card className={`border ${toneStyles.border} ${toneStyles.bg}`}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <div className={`size-9 rounded-lg ${toneStyles.iconBg} flex items-center justify-center`}>
            <Icon className={`size-4 ${toneStyles.text}`} />
          </div>
          <span className="text-[10px] font-semibold uppercase text-text-muted tracking-wide">{hint}</span>
        </div>
        <p className="text-xs font-medium text-text-secondary mb-0.5">{label}</p>
        {loading ? (
          <div className="h-7 w-24 rounded bg-bg-elevated animate-pulse" />
        ) : (
          <p className={`text-2xl font-bold tabular-nums ${toneStyles.text}`}>
            S/ {value.toFixed(0)}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
