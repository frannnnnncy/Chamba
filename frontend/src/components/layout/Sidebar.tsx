import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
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
  X,
  KeyRound,
  Sun,
  Moon,
  ChevronDown,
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

interface NavGrupo {
  id: string;
  /** Sin título = opciones sueltas arriba del todo (no se pliegan) */
  titulo?: string;
  items: NavItem[];
}

// Las mismas opciones de siempre, ordenadas por tema para encontrarlas más rápido.
const NAV_GRUPOS: NavGrupo[] = [
  {
    id: 'inicio',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'recepcionista', 'limpieza'] },
      { to: '/mi-turno', label: 'Mi Turno', icon: CalendarClock, roles: ['recepcionista', 'limpieza', 'lavanderia'] },
    ],
  },
  {
    id: 'recepcion',
    titulo: 'Recepción',
    items: [
      { to: '/habitaciones', label: 'Habitaciones', icon: BedDouble, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
      { to: '/reservas', label: 'Reservas', icon: Calendar, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
      { to: '/clientes', label: 'Clientes', icon: Users, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
      { to: '/recepcion-checklist', label: 'Checklist de actividades', icon: ClipboardCheck, roles: ['admin', 'recepcionista', 'lavanderia'], rolesSecundarios: ['recepcionista'] },
      { to: '/facturacion', label: 'Facturación', icon: FileText, roles: ['admin', 'recepcionista'] },
    ],
  },
  {
    id: 'ventas',
    titulo: 'Ventas',
    items: [
      { to: '/productos', label: 'Productos & Ventas', icon: Package, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
      { to: '/tiendita', label: 'Tiendita', icon: ShoppingBag, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
      { to: '/cafeteria', label: 'Cafetería', icon: Coffee, roles: ['admin', 'recepcionista'], rolesSecundarios: ['recepcionista'] },
    ],
  },
  {
    id: 'operaciones',
    titulo: 'Operaciones',
    items: [
      { to: '/limpieza', label: 'Limpieza', icon: Sparkles, roles: ['admin', 'recepcionista', 'limpieza'], rolesSecundarios: ['limpieza'] },
      { to: '/registrar-limpieza', label: 'Registrar limpieza', icon: CheckCheck, roles: ['limpieza'] },
      { to: '/lavanderia', label: 'Lavandería', icon: Shirt, roles: ['admin', 'lavanderia'] },
      { to: '/mantenimiento', label: 'Mantenimiento', icon: Wrench, roles: ['admin', 'limpieza'] },
      { to: '/almacen', label: 'Almacén y Compras', icon: Boxes, roles: ['admin'] },
    ],
  },
  {
    id: 'finanzas',
    titulo: 'Finanzas y reportes',
    items: [
      { to: '/caja', label: 'Caja Contable', icon: Wallet, roles: ['admin'] },
      { to: '/presupuesto', label: 'Presupuesto', icon: PiggyBank, roles: ['admin'] },
      { to: '/tarifas', label: 'Tarifas', icon: DollarSign, roles: ['admin'] },
      { to: '/reportes', label: 'Reportes', icon: BarChart3, roles: ['admin', 'recepcionista'] },
      { to: '/reportes-personal', label: 'Reportes de Personal', icon: Activity, roles: ['admin'] },
    ],
  },
  {
    id: 'administracion',
    titulo: 'Administración',
    items: [
      { to: '/personal', label: 'Personal', icon: UsersRound, roles: ['admin'] },
      { to: '/cuentas', label: 'Cuentas de Usuario', icon: KeyRound, roles: ['admin'] },
      { to: '/notificaciones', label: 'Notificaciones', icon: BellRing, roles: ['admin'] },
      { to: '/administracion-general', label: 'Administración General', icon: Bell, roles: ['admin'] },
      { to: '/configuracion', label: 'Configuración', icon: Settings, roles: ['admin'] },
    ],
  },
];

const CLAVE_GRUPOS = 'hotel_menu_grupos_cerrados';

function leerGruposCerrados(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_GRUPOS) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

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
  const { pathname } = useLocation();
  // Secciones que la persona plegó a mano (se recuerdan en este navegador).
  const [cerrados, setCerrados] = useState<string[]>(leerGruposCerrados);

  if (!user) return null;

  const puedeVer = (item: NavItem) =>
    item.roles.includes(user.rol) ||
    !!(user.rol_secundario && item.rolesSecundarios?.includes(user.rol_secundario));

  // Solo se muestran las secciones que tienen alguna opción para este rol.
  const grupos = NAV_GRUPOS
    .map((g) => ({ ...g, items: g.items.filter(puedeVer) }))
    .filter((g) => g.items.length > 0);

  const estaActivo = (to: string) => pathname === to || pathname.startsWith(`${to}/`);

  const alternarGrupo = (id: string) => {
    setCerrados((prev) => {
      const sig = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem(CLAVE_GRUPOS, JSON.stringify(sig)); } catch { /* sin almacenamiento */ }
      return sig;
    });
  };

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
    <aside className="w-64 bg-bg-surface border-r border-border-color flex flex-col shrink-0 h-full lg:h-screen">
      {/* Logo / Encabezado */}
      <div className="px-5 py-4 shrink-0">
        <div className="flex items-center gap-3">
          {/* Logo del hotel sobre fondo blanco: se lee igual en modo claro y oscuro */}
          <div className="flex-1 min-w-0 rounded-2xl bg-white border border-border-color px-3 py-2 flex items-center justify-center shadow-sm">
            <img
              src="/logo-sol-de-mayo.webp"
              alt="Hotel Sol de Mayo"
              width={900}
              height={528}
              className="h-14 w-auto max-w-full select-none"
              draggable={false}
            />
          </div>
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
      <nav className="flex-1 min-h-0 px-3 py-3 space-y-3 overflow-y-auto" aria-label="Menú principal">
        {grupos.map((g) => {
          // La sección donde estás parado nunca se muestra plegada, aunque la hayas cerrado antes.
          const tieneActivo = g.items.some((i) => estaActivo(i.to));
          const abierto = !g.titulo || tieneActivo || !cerrados.includes(g.id);
          return (
            <div key={g.id}>
              {g.titulo && (
                <button
                  type="button"
                  onClick={() => alternarGrupo(g.id)}
                  aria-expanded={abierto}
                  className="w-full flex items-center justify-between px-3 py-1.5 mb-1 rounded-md text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted hover:text-text-primary transition"
                >
                  <span>{g.titulo}</span>
                  <ChevronDown className={cn('size-3.5 transition-transform', !abierto && '-rotate-90')} aria-hidden />
                </button>
              )}
              {abierto && (
                <div className="space-y-0.5">
                  {g.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition',
                          isActive
                            ? 'bg-accent text-text-inverse font-semibold shadow-sm'
                            : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary'
                        )
                      }
                    >
                      <item.icon className="size-[1.1rem] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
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
