import { useState } from 'react';
import { Clock, Calendar, Moon, Timer, Hourglass } from 'lucide-react';
import type { ComponentType } from 'react';
import { Header } from '../components/layout/Header';
import { TarifasPorHora } from '../components/tarifas/TarifasPorHora';
import { TarifasPorTemporada } from '../components/tarifas/TarifasPorTemporada';
import { TarifasPorNocheTemporada } from '../components/tarifas/TarifasPorNocheTemporada';
import { TarifasHorasMatriz } from '../components/tarifas/TarifasHorasMatriz';
import { TarifasHorasAdicionales } from '../components/tarifas/TarifasHorasAdicionales';
import { cn } from '../lib/cn';

type Tab = 'matriz' | 'adicionales' | 'noche' | 'hora' | 'temporada';

const TABS: Array<{ id: Tab; label: string; icon: ComponentType<{ className?: string }>; ayuda: string }> = [
  {
    id: 'matriz',
    label: 'Por horas (entrada → salida)',
    icon: Timer,
    ayuda: 'Cuánto cuesta una estancia por horas según la hora a la que entra el huésped y la hora a la que sale. Es la lista de precios del hotel.',
  },
  {
    id: 'adicionales',
    label: 'Horas adicionales',
    icon: Hourglass,
    ayuda: 'Lo que se cobra por 1, 2 o 3 horas extra cuando el huésped se pasa de su hora.',
  },
  {
    id: 'noche',
    label: 'Por noche y temporada',
    icon: Moon,
    ayuda: 'Precio de la noche completa por tipo de habitación, y cómo cambia en temporadas (fiestas, agosto, etc.).',
  },
  {
    id: 'hora',
    label: 'Por franja horaria',
    icon: Clock,
    ayuda: 'Precio rápido según el momento del día en que entra el huésped (hasta 12 pm, hasta 7 pm, hasta 10 pm, madrugada).',
  },
  {
    id: 'temporada',
    label: 'Períodos especiales',
    icon: Calendar,
    ayuda: 'Fechas con precios distintos (feriados, fiestas) para las estancias por hora.',
  },
];

export default function TarifasPage() {
  const [tab, setTab] = useState<Tab>('matriz');
  const actual = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <Header
        title="Tarifas"
        description="Los precios del hotel. Haz clic en cualquier precio para editarlo."
      />

      <div className="flex-1 p-4 md:p-8 space-y-4">
        {/* Pestañas */}
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          {TABS.map((t) => (
            <TabButton key={t.id} active={tab === t.id} onClick={() => setTab(t.id)} icon={t.icon} label={t.label} />
          ))}
        </div>

        {/* Qué es esta pestaña */}
        <p className="text-sm text-text-secondary">{actual.ayuda}</p>

        {/* Contenido */}
        <div className="pt-1">
          {tab === 'matriz' && <TarifasHorasMatriz />}
          {tab === 'adicionales' && <TarifasHorasAdicionales />}
          {tab === 'noche' && <TarifasPorNocheTemporada />}
          {tab === 'hora' && <TarifasPorHora />}
          {tab === 'temporada' && <TarifasPorTemporada />}
        </div>
      </div>
    </>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition whitespace-nowrap',
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}
