import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  BedDouble,
  Calendar,
  Users,
  Sparkles,
  DollarSign,
  BarChart3,
  Settings,
  Hotel,
  Package,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';
import type { Rol } from '../../types';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Roles que pueden ver este item */
  roles: Rol[];
}

const navItems: NavItem[] = [
  // ── Para todos ──
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['admin', 'recepcionista', 'limpieza'],
  },

  // ── Recepción + Admin ──
  {
    to: '/habitaciones',
    label: 'Habitaciones',
    icon: BedDouble,
    roles: ['admin', 'recepcionista'],
  },
  {
    to: '/reservas',
    label: 'Reservas',
    icon: Calendar,
    roles: ['admin', 'recepcionista'],
  },
  {
    to: '/clientes',
    label: 'Clientes',
    icon: Users,
    roles: ['admin', 'recepcionista'],
  },

  // ── Solo Limpieza (vista específica) ──
  {
    to: '/limpieza',
    label: 'Limpieza',
    icon: Sparkles,
    roles: ['admin', 'recepcionista', 'limpieza'],
  },

  // ── Recepción + Admin ──
  {
    to: '/productos',
    label: 'Productos & Ventas',
    icon: Package,
    roles: ['admin', 'recepcionista'],
  },

  // ── Solo Admin ──
  {
    to: '/tarifas',
    label: 'Tarifas',
    icon: DollarSign,
    roles: ['admin'],
  },
  {
    to: '/personal',
    label: 'Personal',
    icon: ClipboardList,
    roles: ['admin'],
  },
  {
    to: '/reportes',
    label: 'Reportes',
    icon: BarChart3,
    roles: ['admin', 'recepcionista'],
  },
  {
    to: '/configuracion',
    label: 'Configuración',
    icon: Settings,
    roles: ['admin'],
  },
];

export function Sidebar() {
  const { user } = useAuth();
  if (!user) return null;

  const visibleItems = navItems.filter((item) => item.roles.includes(user.rol));

  return (
    <aside className="w-60 shrink-0 bg-bg-surface border-r border-border-color flex flex-col h-screen sticky top-0">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-border-color">
        <div className="flex items-center gap-3">
          <div className="size-9 rounded-lg bg-accent/10 border border-accent/30 flex items-center justify-center">
            <Hotel className="size-5 text-accent" />
          </div>
          <div className="overflow-hidden">
            <p className="font-semibold text-text-primary truncate">Hotel</p>
            <p className="text-xs text-text-secondary truncate">Sistema de gestión</p>
          </div>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  isActive
                    ? 'bg-accent/15 text-accent border-l-2 border-accent pl-2.5'
                    : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                )
              }
            >
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Indicador de rol */}
      <div className="px-3 py-3 border-t border-border-color">
        <div className="px-3 py-2 rounded-md bg-bg-elevated">
          <p className="text-xs text-text-muted">Conectado como</p>
          <p className="text-sm font-medium text-text-primary truncate">
            {user.nombres} {user.apellidos}
          </p>
          <p className="text-xs text-accent mt-0.5 capitalize">
            {user.rol === 'recepcionista' ? 'Recepcionista' : user.rol}
          </p>
        </div>
      </div>
    </aside>
  );
}
