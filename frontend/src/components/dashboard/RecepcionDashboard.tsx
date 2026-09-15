import { useState, useEffect } from 'react';
import {
  BedDouble,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  Bookmark,
  ShoppingBag,
  Clock,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { StatCard } from './StatCard';
import { RoomsByFloor } from './RoomsByFloor';
import { RoomLegend } from './RoomTile';
import { CobroRapidoCard } from './CobroRapidoCard';
import { AperturaCajaCard } from './AperturaCajaCard';
import { TiendaCard } from './TiendaCard';
import { ChecklistTurnoActual } from './ChecklistTurnoActual';
import { CobroHoraExtraModal } from './CobroHoraExtraModal';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import type { Habitacion, DashboardStats } from '../../types';

interface ReservaPasada {
  id: number;
  horas: number;
  habitacion_numero: string;
  habitacion_piso: number;
  habitacion_id: number;
  cliente_nombre: string;
  minutos_pasados: number;
}

function formatMinutos(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export function RecepcionDashboard() {
  const stats = useApi<DashboardStats>(() => api.get('/habitaciones/dashboard'));
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'));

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

  const haypendientesValidacion = (stats.data?.hab_pendiente_validacion ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Alerta destacada si hay clientes pasados de hora */}
      {pasadasDeHora.length > 0 && (
        <div className="bg-danger/10 border-2 border-danger/40 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="size-5 text-danger shrink-0" />
            <div>
              <p className="text-text-primary font-semibold">
                {pasadasDeHora.length} habitación{pasadasDeHora.length !== 1 ? 'es' : ''} con cliente{pasadasDeHora.length !== 1 ? 's' : ''} pasado{pasadasDeHora.length !== 1 ? 's' : ''} de hora
              </p>
              <p className="text-xs text-text-secondary">Requieren atención — extender, cobrar hora extra, o hacer check-out</p>
            </div>
          </div>
          <div className="space-y-2">
            {pasadasDeHora.map(r => (
              <div key={r.id} className="flex items-center justify-between bg-bg-elevated rounded-md px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="size-9 rounded-md bg-danger/15 flex items-center justify-center">
                    <span className="text-sm font-bold text-danger">{r.habitacion_numero}</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-text-primary">{r.cliente_nombre}</p>
                    <p className="text-xs text-text-secondary">
                      Piso {r.habitacion_piso} · {r.horas}h contratada{r.horas !== 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setModalCobroExtra(r)}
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

      {/* Checklist del turno actual — solo el que corresponde ahora mismo */}
      <ChecklistTurnoActual />

      {/* Stats operativos */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Disponibles"
          value={stats.data?.hab_disponibles ?? 0}
          icon={CheckCircle2}
          tone="success"
          loading={stats.loading}
          hint="Listas para asignar"
        />
        <StatCard
          label="Ocupadas"
          value={stats.data?.hab_ocupadas ?? 0}
          icon={BedDouble}
          tone="info"
          loading={stats.loading}
        />
        <StatCard
          label="Reservadas"
          value={stats.data?.hab_reservadas ?? 0}
          icon={Bookmark}
          tone="accent"
          loading={stats.loading}
        />
        <StatCard
          label="Reservas activas"
          value={stats.data?.reservas_activas ?? 0}
          icon={Calendar}
          tone="default"
          loading={stats.loading}
        />
      </div>

      {/* ⭐ Card de Cobro Rápido */}
      <AperturaCajaCard />
      <CobroRapidoCard />
      <TiendaCard />

      {/* Acciones rápidas */}
      <div className="grid sm:grid-cols-2 gap-4">
        <Link to="/reservas">
          <Card className="hover:border-accent/50 transition cursor-pointer h-full">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-lg bg-accent/10 border border-accent/30 flex items-center justify-center">
                <Calendar className="size-6 text-accent" />
              </div>
              <div>
                <p className="font-medium text-text-primary">Nueva reserva</p>
                <p className="text-sm text-text-secondary">
                  Registrar el ingreso de un huésped
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link to="/tiendita">
          <Card className="hover:border-accent/50 transition cursor-pointer h-full">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-lg bg-accent/10 border border-accent/30 flex items-center justify-center">
                <ShoppingBag className="size-6 text-accent" />
              </div>
              <div>
                <p className="font-medium text-text-primary">Tiendita</p>
                <p className="text-sm text-text-secondary">
                  Vender productos o cargar ala cuenta de un huésped
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>
        <Link to="/clientes">
          <Card className="hover:border-accent/50 transition cursor-pointer h-full">
            <CardContent className="p-5 flex items-center gap-4">
              <div className="size-12 rounded-lg bg-info/10 border border-info/30 flex items-center justify-center">
                <BedDouble className="size-6 text-info" />
              </div>
              <div>
                <p className="font-medium text-text-primary">Buscar cliente</p>
                <p className="text-sm text-text-secondary">
                  Por nombre o número de documento
                </p>
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Mapa de habitaciones */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle>Estado de habitaciones</CardTitle>
              <p className="text-sm text-text-secondary mt-1">
                Click en una habitación para ver detalles
              </p>
            </div>
            <RoomLegend />
          </div>
        </CardHeader>
        <CardContent>
          {habs.loading && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {Array.from({ length: 25 }).map((_, i) => (
                <div
                  key={i}
                  className="h-22 rounded-lg bg-bg-elevated animate-pulse"
                />
              ))}
            </div>
          )}
          {habs.error && (
            <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
              Error: {habs.error}
            </div>
          )}
          {habs.data && habs.data.length > 0 && (
            <RoomsByFloor habitaciones={habs.data} />
          )}
        </CardContent>
      </Card>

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
