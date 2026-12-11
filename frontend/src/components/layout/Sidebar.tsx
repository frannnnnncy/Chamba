import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Sparkles,
  BedDouble,
  Users,
  Calendar,
  DollarSign,
  UsersRound,
  Package,
  ShoppingBag,
  Shirt,
  Boxes,
  Wrench,
  Coffee,
  BarChart3,
  Activity,
  Wallet,
  PiggyBank,
  ClipboardCheck,
  CalendarClock,
  Bell,
  BellRing,
  CheckCheck,
  FileText,
  Settings,
  LogOut,
  Hotel,
  X,
  KeyRound,
  Sun,
  Moon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../hooks/useTheme';
import { cn } from '../../lib/cn';
import type { Rol } from '../../types';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: Rol[];
  rolesSecundarios?: ('recepcionista' | 'limpieza')[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'recepcionista', 'limpieza'] },
  { to: '/limpieza', label: 'Limpieza', icon: Sparkles, roles: ['admin', 'recepcionista', 'limpieza'], rolesSecundarios: ['limpieza'] },
  { to: '/registrar-limpieza', label: 'Registrar limpieza', icon: CheckCheck, roles: ['limpieza'] },
  { to: '/habitaciones', label: 'Habitaciones', icon: BedDouble, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/clientes', label: 'Clientes', icon: Users, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/reservas', label: 'Reservas', icon: Calendar, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/productos', label: 'Productos & Ventas', icon: Package, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/tiendita', label: 'Tiendita', icon: ShoppingBag, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/cafeteria', label: 'Cafetería', icon: Coffee, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
  { to: '/lavanderia', label: 'Lavandería', icon: Shirt, roles: ['admin', 'lavanderia'] },
  { to: '/almacen', label: 'Almacén y Compras', icon: Boxes, roles: ['admin'] },
  { to: '/mantenimiento', label: 'Mantenimiento', icon: Wrench, roles: ['admin', 'limpieza'] },
  { to: '/reportes', label: 'Reportes', icon: BarChart3, roles: ['admin', 'recepcionista'] },
  { to: '/reportes-personal', label: 'Reportes de Personal', icon: Activity, roles: ['admin'] },
  { to: '/tarifas', label: 'Tarifas', icon: DollarSign, roles: ['admin'] },
  { to: '/personal', label: 'Personal', icon: UsersRound, roles: ['admin'] },
  { to: '/cuentas', label: 'Cuentas de Usuario', icon: KeyRound, roles: ['admin'] },
  { to: '/caja', label: 'Caja Contable', icon: Wallet, roles: ['admin'] },
  { to: '/presupuesto', label: 'Presupuesto', icon: PiggyBank, roles: ['admin'] },
  { to: '/recepcion-checklist', label: 'Checklist de actividades', icon: ClipboardCheck, roles: ['admin', 'recepcionista', 'lavanderia'], rolesSecundarios: ['recepcionista'] },
  { to: '/mi-turno', label: 'Mi Turno', icon: CalendarClock, roles: ['recepcionista', 'limpieza', 'lavanderia'] },
  { to: '/notificaciones', label: 'Notificaciones', icon: BellRing, roles: ['admin'] },
  { to: '/administracion-general', label: 'Administración General', icon: Bell, roles: ['admin'] },
  { to: '/facturacion', label: 'Facturación', icon: FileText, roles: ['admin', 'recepcionista'] },
  { to: '/configuracion', label: 'Configuración', icon: Settings, roles: ['admin'] },
];

const ROL_LABEL: Record<string, string> = {
  admin: 'Administrador',
  recepcionista: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

interface SidebarProps {
  onClose?: () => void;
}

export function Sidebar({ onClose }: SidebarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();

  if (!user) return null;

  const items = NAV_ITEMS.filter((item) => {
    if (item.roles.includes(user.rol)) return true;
    if (user.rol_secundario && item.rolesSecundarios?.includes(user.rol_secundario)) return true;
    return false;
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const rolLabel = user.rol_secundario
    ? `${ROL_LABEL[user.rol] ?? user.rol} + ${ROL_LABEL[user.rol_secundario] ?? user.rol_secundario}`
    : ROL_LABEL[user.rol] ?? user.rol;
  const nombreCompleto = [user.nombres, user.apellidos].filter(Boolean).join(' ') || user.username;

  return (
    // En pantallas grandes la barra queda fija a la altura de la ventana: el menú se desplaza por dentro
    // y la cuenta, el modo claro/oscuro y "Cerrar sesión" siempre están a la vista.
    <aside className="w-60 bg-bg-surface border-r border-border-color flex flex-col shrink-0 h-full lg:h-screen">
      {/* Logo / Encabezado */}
      <div className="px-5 py-4 border-b border-border-color shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="size-9 rounded-lg bg-accent/15 border border-accent/40 flex items-center justify-center shrink-0">
            <Hotel className="size-5 text-accent" />
          </div>
          <p className="text-sm font-semibold text-text-primary truncate flex-1">Hotel System</p>
          {onClose && (
            <button type="button" onClick={onClose}
              className="size-8 flex items-center justify-center rounded-md hover:bg-bg-elevated transition text-text-secondary lg:hidden shrink-0"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quién tiene la sesión abierta: siempre visible, con su rol destacado */}
      <div className="px-3 pt-3 shrink-0">
        <div className="rounded-lg bg-accent/10 border border-accent/30 p-3 flex items-center gap-3">
          <div className="size-10 rounded-full bg-accent text-text-inverse flex items-center justify-center text-base font-bold shrink-0">
            {(user.nombres?.[0] ?? user.username[0]).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-text-primary truncate" title={nombreCompleto}>{nombreCompleto}</p>
            <p className="text-xs text-text-secondary truncate">@{user.username}</p>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-accent text-text-inverse text-[11px] font-semibold uppercase tracking-wide">
              {rolLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 min-h-0 px-3 py-3 space-y-0.5 overflow-y-auto">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onClose}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm transition',
                isActive
                  ? 'bg-accent/15 text-accent'
                  : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
              )
            }
          >
            <item.icon className="size-4 shrink-0" />
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Acciones fijas: cambiar tema y cerrar sesión */}
      <div className="p-3 border-t border-border-color space-y-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium bg-bg-elevated text-text-primary hover:bg-bg-surface-2 border border-border-color transition"
        >
          {theme === 'dark' ? <Sun className="size-4 text-warning" /> : <Moon className="size-4 text-info" />}
          {theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-md text-sm font-semibold bg-danger/15 text-danger border border-danger/50 hover:bg-danger hover:text-white transition"
        >
          <LogOut className="size-4" />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
