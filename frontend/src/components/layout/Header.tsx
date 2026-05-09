import { useEffect, useState } from 'react';
import { Bell, LogOut, User, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/Button';
import { cn } from '../../lib/cn';

interface HeaderProps {
  /** Título de la página actual (lo pasan las páginas hijas) */
  title?: string;
  /** Descripción opcional */
  description?: string | undefined;
  /** Acciones extra a la derecha del título (botones de página) */
  actions?: React.ReactNode | undefined;
}

export function Header({ title, description, actions }: HeaderProps) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [time, setTime] = useState(new Date());

  // Reloj en vivo
  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  if (!user) return null;

  const formattedTime = time.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const formattedDate = time.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <header className="bg-bg-surface border-b border-border-color sticky top-0 z-10">
      <div className="px-8 py-4 flex items-center justify-between gap-4">
        {/* Título */}
        <div className="min-w-0 flex-1">
          {title && (
            <h1 className="text-xl font-semibold text-text-primary truncate">
              {title}
            </h1>
          )}
          {description && (
            <p className="text-sm text-text-secondary mt-0.5 truncate">
              {description}
            </p>
          )}
        </div>

        {/* Acciones de página */}
        {actions && <div className="flex items-center gap-2">{actions}</div>}

        {/* Reloj */}
        <div className="hidden md:block text-right border-l border-border-color pl-4">
          <p className="text-sm font-medium text-text-primary">{formattedTime}</p>
          <p className="text-xs text-text-secondary capitalize">{formattedDate}</p>
        </div>

        {/* Notificaciones */}
        <Button
          variant="ghost"
          size="sm"
          className="relative"
          aria-label="Notificaciones"
        >
          <Bell className="size-5" />
          {/* Badge — lo conectaremos con socket.io más adelante */}
          {/* <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent" /> */}
        </Button>

        {/* Menú de usuario */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 rounded-md hover:bg-bg-elevated transition-colors"
          >
            <div className="size-8 rounded-full bg-accent/15 border border-accent/30 flex items-center justify-center">
              <User className="size-4 text-accent" />
            </div>
            <ChevronDown
              className={cn(
                'size-4 text-text-secondary transition-transform',
                menuOpen && 'rotate-180'
              )}
            />
          </button>

          {menuOpen && (
            <>
              {/* Overlay para cerrar el menú al click fuera */}
              <div
                className="fixed inset-0 z-10"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-1 w-56 bg-bg-surface border border-border-color rounded-md shadow-lg z-20 py-1">
                <div className="px-3 py-2 border-b border-border-color">
                  <p className="text-sm font-medium text-text-primary">
                    {user.nombres} {user.apellidos}
                  </p>
                  <p className="text-xs text-text-secondary truncate">
                    @{user.username}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-text-primary hover:bg-bg-elevated transition-colors"
                >
                  <LogOut className="size-4" />
                  Cerrar sesión
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
