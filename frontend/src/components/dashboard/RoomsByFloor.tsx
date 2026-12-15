import { useState } from 'react';
import { useAhora } from '../../hooks/useAhora';
import { RoomTile } from './RoomTile';
import { HabVaciaModal } from './HabVaciaModal';
import { HabOcupadaModal } from './HabOcupadaModal';
import { CobroRapidoModal } from '../cobros/CobroRapidoModal';
import type { Habitacion } from '../../types';

interface RoomsByFloorProps {
  habitaciones: Habitacion[];
  /** Refrescar el dashboard después de una acción */
  onChange?: () => void;
}

export function RoomsByFloor({ habitaciones, onChange }: RoomsByFloorProps) {
  const ahora = useAhora();
  const [habSeleccionada, setHabSeleccionada] = useState<Habitacion | null>(null);
  const [tipoModal, setTipoModal] = useState<'vacia' | 'ocupada' | null>(null);

  const [cobroOpen, setCobroOpen] = useState(false);
  const [cobroHabitacion, setCobroHabitacion] = useState<Habitacion | null>(null);

  const porPiso = habitaciones.reduce<Record<number, Habitacion[]>>((acc, h) => {
    if (!acc[h.piso]) acc[h.piso] = [];
    acc[h.piso].push(h);
    return acc;
  }, {});

  const handleClick = (h: Habitacion) => {
    if (h.estado_ocupacion === 'ocupada') {
      setHabSeleccionada(h);
      setTipoModal('ocupada');
    } else {
      setHabSeleccionada(h);
      setTipoModal('vacia');
    }
  };

  const cerrarModales = () => {
    setHabSeleccionada(null);
    setTipoModal(null);
  };

  const handleCobroRapido = (h: Habitacion) => {
    setCobroHabitacion(h);
    setCobroOpen(true);
  };

  return (
    <>
      <div className="space-y-7">
        {Object.entries(porPiso)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([piso, items]) => (
            <section key={piso} aria-label={`Piso ${piso}`}>
              <div className="flex items-center gap-3 mb-3">
                <h3 className="text-xs font-bold text-text-primary uppercase tracking-[0.14em] rounded-full bg-bg-elevated border border-border-color px-3 py-1">
                  Piso {piso}
                </h3>
                <span className="text-xs text-text-muted">{items.length} habitaciones</span>
                <div className="flex-1 h-px bg-border-color" />
              </div>
              {/* Casillas del mismo ancho: se reparten solas según el espacio disponible */}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(9.75rem,1fr))] gap-3">
                {items
                  .sort((a, b) => a.numero.localeCompare(b.numero))
                  .map((h) => (
                    <RoomTile
                      key={h.id}
                      habitacion={h}
                      onClick={handleClick}
                      ahora={ahora}
                    />
                  ))}
              </div>
            </section>
          ))}
      </div>

      <HabVaciaModal
        open={tipoModal === 'vacia'}
        habitacion={habSeleccionada}
        onClose={cerrarModales}
        onCobroRapido={handleCobroRapido}
        onChange={() => {
          cerrarModales();
          onChange?.();
        }}
        onLlegada={(h) => {
          setHabSeleccionada(h);
          setTipoModal('ocupada');
        }}
      />

      <HabOcupadaModal
        open={tipoModal === 'ocupada'}
        habitacion={habSeleccionada}
        onClose={cerrarModales}
        onCheckedOut={() => {
          cerrarModales();
          onChange?.();
        }}
        onCobroRapido={(h) => handleCobroRapido(h)}
      />

      <CobroRapidoModal
        open={cobroOpen}
        habitaciones={habitaciones}
        habitacionInicial={cobroHabitacion}
        onClose={() => {
          setCobroOpen(false);
          setCobroHabitacion(null);
        }}
        onSaved={() => {
          setCobroOpen(false);
          setCobroHabitacion(null);
          onChange?.();
        }}
      />
    </>
  );
}
