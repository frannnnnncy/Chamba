import { Building2 } from 'lucide-react';
import type { Habitacion } from '../../types';
import { RoomTile } from './RoomTile';

interface RoomsByFloorProps {
  habitaciones: Habitacion[];
  onSelectRoom?: (habitacion: Habitacion) => void;
}

export function RoomsByFloor({ habitaciones, onSelectRoom }: RoomsByFloorProps) {
  // Agrupar por piso
  const grupos = habitaciones.reduce<Record<number, Habitacion[]>>((acc, h) => {
    const piso = h.piso;
    const grupo = acc[piso] ?? [];
    if (!acc[piso]) acc[piso] = grupo;
    grupo.push(h);
    return acc;
  }, {});

  const pisos = Object.keys(grupos)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      {pisos.map((piso) => {
        const habitacionesDelPiso = grupos[piso] ?? [];
        return (
          <div key={piso}>
            <div className="flex items-center gap-2 mb-3">
              <Building2 className="size-4 text-accent" />
              <h3 className="text-sm font-medium text-text-primary">
                Piso {piso}
              </h3>
              <span className="text-xs text-text-muted">
                · {habitacionesDelPiso.length} habitaciones
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
              {habitacionesDelPiso.map((h) => (
                <RoomTile
                  key={h.id}
                  habitacion={h}
                  onClick={onSelectRoom}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
