import { useEffect, useMemo, useState } from 'react';
import { Building2, Search } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { RoomTile } from '../components/dashboard/RoomTile';
import { RoomLegend } from '../components/dashboard/RoomTile';
import {
  HabitacionesFiltros,
  type Filtros,
} from '../components/habitaciones/HabitacionesFiltros';
import { HabitacionDetailModal } from '../components/habitaciones/HabitacionDetailModal';
import type { Habitacion } from '../types';

export default function HabitacionesPage() {
  const { data, loading, error, refetch } = useApi<Habitacion[]>(() =>
    api.get('/habitaciones')
  );
  const { on } = useSocket();

  const [filtros, setFiltros] = useState<Filtros>({
    piso: 'todos',
    estado: 'todos',
    tipo: 'todos',
  });
  const [busqueda, setBusqueda] = useState('');
  const [seleccionada, setSeleccionada] = useState<Habitacion | null>(null);

  // Refrescar cuando cambia algo en limpieza/reservas
  useEffect(() => {
    const off1 = on('limpieza:cambio', () => refetch());
    const off2 = on('limpieza:validada', () => refetch());
    const off3 = on('habitacion:disponible', () => refetch());
    const off4 = on('reserva:creada', () => refetch());
    return () => {
      off1();
      off2();
      off3();
      off4();
    };
  }, [on, refetch]);

  // ── Aplicar filtros ──
  const habitacionesFiltradas = useMemo(() => {
    if (!data) return [];
    return data.filter((h) => {
      // Por piso
      if (filtros.piso !== 'todos' && h.piso !== filtros.piso) return false;
      // Por tipo
      if (filtros.tipo !== 'todos' && h.tipo !== filtros.tipo) return false;
      // Por estado (combinación de ocupación + limpieza)
      if (filtros.estado !== 'todos') {
        const estadoVisual = getEstadoVisual(h.estado_ocupacion, h.estado_limpieza);
        if (estadoVisual !== filtros.estado) return false;
      }
      // Por búsqueda (número)
      if (busqueda && !h.numero.includes(busqueda.trim())) return false;
      return true;
    });
  }, [data, filtros, busqueda]);

  // Agrupar por piso
  const porPiso = useMemo(() => {
    const grupos: Record<number, Habitacion[]> = {};
    for (const h of habitacionesFiltradas) {
      const piso = h.piso;
      const grupo = grupos[piso] ??= [];
      grupo.push(h);
    }
    return grupos;
  }, [habitacionesFiltradas]);

  return (
    <>
      <Header
        title="Habitaciones"
        description={`${data?.length ?? 0} habitaciones del hotel · click en una para ver detalles`}
      />

      <div className="flex-1 p-8 space-y-4">
        {/* Buscador + Leyenda */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="relative max-w-xs flex-1 min-w-[200px]">
            <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por número (ej: 305)"
              className="pl-9"
            />
          </div>
          <RoomLegend />
        </div>

        {/* Filtros */}
        <HabitacionesFiltros filtros={filtros} onChange={setFiltros} />

        {/* Estado: loading */}
        {loading && (
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {Array.from({ length: 25 }).map((_, i) => (
              <div
                key={i}
                className="h-22 rounded-lg bg-bg-elevated animate-pulse"
              />
            ))}
          </div>
        )}

        {/* Estado: error */}
        {error && (
          <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
            Error: {error}
          </div>
        )}

        {/* Estado: vacío después de filtrar */}
        {!loading &&
          data &&
          data.length > 0 &&
          habitacionesFiltradas.length === 0 && (
            <Card>
              <CardContent className="p-12 text-center">
                <p className="text-text-primary font-medium">
                  No hay habitaciones que coincidan con los filtros
                </p>
                <p className="text-sm text-text-secondary mt-1">
                  Prueba quitar algún filtro o buscar otro número.
                </p>
              </CardContent>
            </Card>
          )}

        {/* Listado por piso */}
        {!loading && habitacionesFiltradas.length > 0 && (
          <div className="space-y-6">
            {Object.keys(porPiso)
              .map(Number)
              .sort((a, b) => a - b)
              .map((piso) => (
                <div key={piso}>
                  <div className="flex items-center gap-2 mb-3">
                    <Building2 className="size-4 text-accent" />
                    <h3 className="text-sm font-medium text-text-primary">
                      Piso {piso}
                    </h3>
                    <span className="text-xs text-text-muted">
                      · {porPiso[piso]?.length ?? 0} habitación
                      {(porPiso[piso]?.length ?? 0) !== 1 ? 'es' : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {(porPiso[piso] ?? []).map((h) => (
                      <RoomTile
                        key={h.id}
                        habitacion={h}
                        onClick={setSeleccionada}
                      />
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Modal de detalle */}
      <HabitacionDetailModal
        habitacion={seleccionada}
        onClose={() => setSeleccionada(null)}
      />
    </>
  );
}

// Helper local para clasificar el estado visual
function getEstadoVisual(ocupacion: string, limpieza: string): string {
  if (ocupacion === 'fuera_de_servicio') return 'fuera';
  if (ocupacion === 'ocupada') return 'ocupada';
  if (ocupacion === 'reservada') return 'reservada';
  if (limpieza === 'limpieza_pendiente_validacion') return 'pendiente_validacion';
  if (limpieza === 'en_limpieza') return 'en_limpieza';
  if (limpieza === 'sucia') return 'sucia';
  return 'disponible';
}
