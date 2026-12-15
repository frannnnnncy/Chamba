import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import {
  BedDouble,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Bookmark,
  Search,
  Sparkles,
  Wrench,
  ArrowRight,
  CalendarCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../../hooks/useApi';
import { useSocket } from '../../context/SocketContext';
import { api, ApiError } from '../../services/api';
import { StatCard } from './StatCard';
import { RoomsByFloor } from './RoomsByFloor';
import { RoomLegend } from './RoomTile';
import { CobroRapidoCard } from './CobroRapidoCard';
import { AperturaCajaCard } from './AperturaCajaCard';
import { TiendaCard } from './TiendaCard';
import { ChecklistTurnoActual } from './ChecklistTurnoActual';
import { ReporteOtrasAreas } from './ReporteOtrasAreas';
import { CobroHoraExtraModal } from './CobroHoraExtraModal';
import { PasadasDeHoraAlert } from './PasadasDeHoraAlert';
import { TituloSeccion } from './TituloSeccion';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import type { Habitacion, DashboardStats } from '../../types';
import { usePolling } from '../../hooks/usePolling';

interface ReservaPasada {
  id: number;
  horas: number;
  habitacion_numero: string;
  habitacion_piso: number;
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

export function RecepcionDashboard() {
  const navigate = useNavigate();
  const stats = useApi<DashboardStats>(() => api.get('/habitaciones/dashboard'));
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'));

  // Cuando limpieza registra una habitación, el mapa se actualiza solo
  const { on } = useSocket();
  const refetchHabs = habs.refetch;
  const refetchStats = stats.refetch;
  useEffect(() => {
    const off1 = on('habitacion:estado', () => refetchHabs());
    const off2 = on('limpieza:lista_para_validar', () => { refetchHabs(); refetchStats(); });
    return () => { off1(); off2(); };
  }, [on, refetchHabs, refetchStats]);

  const [pasadasDeHora, setPasadasDeHora] = useState<ReservaPasada[]>([]);
  const [modalCobroExtra, setModalCobroExtra] = useState<ReservaPasada | null>(null);

  useEffect(() => {
    function cargar() {
      api.get<ReservaPasada[]>('/reservas/pasadas-de-hora')
        .then(data => setPasadasDeHora(data))
        .catch(() => {});
    }
    cargar();
  }, []);
  usePolling(() => {
    api.get<ReservaPasada[]>('/reservas/pasadas-de-hora').then(data => setPasadasDeHora(data)).catch(() => {});
  }, 60000);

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
  }, []);
  usePolling(cargarLlegadasHoy, 60000);

  async function marcarLlegada(r: LlegadaHoy) {
    setBusyLlegada(r.id);
    try {
      await api.post(`/reservas/${r.id}/marcar-llegada`, {});
      toast.success(`✓ Check-in confirmado — Hab. ${r.habitacion_numero}`);
      cargarLlegadasHoy();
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
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusyLlegada(null);
    }
  }

  const haypendientesValidacion = (stats.data?.hab_pendiente_validacion ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Alerta destacada si hay reservas programadas que llegan hoy */}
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

      {/* Huéspedes pasados de hora: cobrar tiempo extra o hacer check-out */}
      <PasadasDeHoraAlert items={pasadasDeHora} onCobrar={(r) => setModalCobroExtra(r)} />

      {/* Alerta destacada si hay limpiezas pendientes */}
      {haypendientesValidacion && (
        <div className="bg-accent/10 border border-accent/40 rounded-lg p-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <AlertTriangle className="size-5 text-accent shrink-0" />
            <div>
              <p className="text-text-primary font-medium">
                {stats.data?.hab_pendiente_validacion} habitación(es) lista(s) para validar
              </p>
              <p className="text-sm text-text-secondary">
                El personal de limpieza terminó. Revisa y valida para liberarlas.
              </p>
            </div>
          </div>
          <Link to="/limpieza">
            <Button>Ir a validar</Button>
          </Link>
        </div>
      )}

      {/* Confirmar la apertura de caja del turno: tarea pendiente, va arriba con los avisos */}
      <AperturaCajaCard />

      {/* Accesos rápidos de recepción */}
      <div className="grid gap-3 sm:grid-cols-2">
        <AccesoRapido to="/reservas" icon={Calendar} titulo="Nueva reserva" detalle={`Registrar el ingreso de un huésped · ${stats.data?.reservas_activas ?? 0} reservas activas`} />
        <AccesoRapido to="/clientes" icon={Search} titulo="Buscar cliente" detalle="Por nombre o número de documento" />
      </div>

      {/* Estado de las habitaciones: mismos colores que el mapa */}
      <section aria-label="Estado de habitaciones" className="space-y-3">
        <TituloSeccion>Estado de habitaciones</TituloSeccion>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <StatCard label="Disponibles" onClick={() => navigate('/habitaciones?estado=disponible')} value={stats.data?.hab_disponibles ?? 0} icon={CheckCircle2} tone="success" loading={stats.loading} />
          <StatCard label="Ocupadas" onClick={() => navigate('/habitaciones?estado=ocupada')} value={stats.data?.hab_ocupadas ?? 0} icon={BedDouble} tone="info" loading={stats.loading} />
          <StatCard label="Reservadas" onClick={() => navigate('/reservas?estado=activa&vista=calendario')} value={stats.data?.hab_reservadas ?? 0} icon={Bookmark} tone="warning" loading={stats.loading} />
          <StatCard label="Por limpiar" onClick={() => navigate('/limpieza')} value={stats.data?.hab_por_limpiar ?? 0} icon={Sparkles} tone="fucsia" loading={stats.loading} />
          <StatCard label="En limpieza" onClick={() => navigate('/limpieza')} value={stats.data?.hab_en_limpieza ?? 0} icon={Wrench} tone="cian" loading={stats.loading} />
          <StatCard label="Por validar" onClick={() => navigate('/limpieza')} value={stats.data?.hab_pendiente_validacion ?? 0} icon={AlertTriangle} tone="violeta" loading={stats.loading} />
        </div>
      </section>

      {/* Mapa de habitaciones: la herramienta principal de recepción va arriba */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Mapa de habitaciones</CardTitle>
              <p className="text-sm text-text-secondary mt-1">
                Toca una habitación para ver detalles, registrar ingresos o cobrar
              </p>
            </div>
            <RoomLegend />
          </div>
        </CardHeader>
        <CardContent>
          {habs.loading && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {Array.from({ length: 25 }).map((_, i) => (
                <div key={i} className="h-32 rounded-2xl bg-bg-elevated animate-pulse" />
              ))}
            </div>
          )}
          {habs.error && (
            <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
              Error: {habs.error}
            </div>
          )}
          {habs.data && habs.data.length > 0 && (
            <RoomsByFloor habitaciones={habs.data} onChange={() => { habs.refetch(); stats.refetch(); }} />
          )}
        </CardContent>
      </Card>

      {/* Cobros: dos tarjetas iguales una al lado de la otra */}
      <section aria-label="Cobros" className="space-y-3">
        <TituloSeccion>Cobros</TituloSeccion>
        <div className="grid gap-4 lg:grid-cols-2">
          <CobroRapidoCard />
          <TiendaCard />
        </div>
      </section>

      {/* Checklist del turno actual — solo el que corresponde ahora mismo */}
      <ChecklistTurnoActual />

      {/* Reportes de limpieza/lavandería — solo lectura, recepción no los edita */}
      <ReporteOtrasAreas excluirArea="recepcion" />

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
            habs.refetch();
          }}
        />
      )}
    </div>
  );
}

function AccesoRapido({ to, icon: Icon, titulo, detalle }: { to: string; icon: typeof Calendar; titulo: string; detalle: string }) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-2xl border border-border-color bg-bg-surface p-4 transition hover:border-accent hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="size-11 rounded-xl bg-accent/10 flex items-center justify-center shrink-0">
        <Icon className="size-5 text-accent" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text-primary">{titulo}</span>
        <span className="block text-xs text-text-secondary leading-snug">{detalle}</span>
      </span>
      <ArrowRight className="size-4 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity shrink-0" aria-hidden />
    </Link>
  );
}
