import { useState } from 'react';
import { Users, BarChart3, Clock, AlertOctagon, ClipboardList } from 'lucide-react';
import { Header } from '../components/layout/Header';
import { EmpleadosList } from '../components/personal/EmpleadosList';
import { ProductividadLimpieza } from '../components/personal/ProductividadLimpieza';
import { TurnosYBloqueos } from '../components/personal/TurnosYBloqueos';
import { Cuadro2 } from '../components/personal/Cuadro2';
import { ReportesRecepcion } from '../components/personal/ReportesRecepcion';
import { cn } from '../lib/cn';

type Tab = 'empleados' | 'productividad' | 'turnos' | 'cuadro2' | 'reportes_recepcion';

export default function PersonalPage() {
  const [tab, setTab] = useState<Tab>('empleados');

  return (
    <>
      <Header
        title="Personal"
        description="Gestión de empleados, turnos y rendimiento"
      />

      <div className="flex-1 p-4 md:p-8 space-y-4">
        {/* Tabs */}
        <div className="flex gap-1 border-b border-border-color flex-wrap">
          <TabButton
            active={tab === 'empleados'}
            onClick={() => setTab('empleados')}
            icon={Users}
            label="Empleados"
          />
          <TabButton
            active={tab === 'productividad'}
            onClick={() => setTab('productividad')}
            icon={BarChart3}
            label="Productividad de limpieza"
          />
          <TabButton
            active={tab === 'turnos'}
            onClick={() => setTab('turnos')}
            icon={Clock}
            label="Turnos y bloqueos"
          />
          <TabButton
            active={tab === 'cuadro2'}
            onClick={() => setTab('cuadro2')}
            icon={AlertOctagon}
            label="Cuota de limpieza"
          />
          <TabButton
            active={tab === 'reportes_recepcion'}
            onClick={() => setTab('reportes_recepcion')}
            icon={ClipboardList}
            label="Reportes recepción"
          />
        </div>

        {/* Contenido */}
        <div className="pt-2">
          {tab === 'empleados' && <EmpleadosList />}
          {tab === 'productividad' && <ProductividadLimpieza />}
          {tab === 'turnos' && <TurnosYBloqueos />}
          {tab === 'cuadro2' && <Cuadro2 />}
          {tab === 'reportes_recepcion' && <ReportesRecepcion />}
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
  icon: typeof Users;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition',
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
