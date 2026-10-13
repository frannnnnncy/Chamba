import type { ReactNode } from 'react';
import { Menu } from 'lucide-react';
import { NotificacionesBell } from './NotificacionesBell';

export const ABRIR_MENU_EVENT = 'hotel:abrir-menu';

interface HeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function Header({ title, description, actions }: HeaderProps) {
  return (
    <header className="px-4 py-4 sm:px-8 sm:py-5 border-b border-border-color bg-bg-surface/50 backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3 sm:gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          {/* En móvil el menú lateral se abre desde aquí (AppLayout escucha este evento) */}
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(ABRIR_MENU_EVENT))}
            className="lg:hidden size-9 shrink-0 flex items-center justify-center rounded-md hover:bg-bg-elevated text-text-secondary"
            aria-label="Abrir menú"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-text-primary truncate">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-text-secondary mt-0.5">{description}</p>
            )}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 sm:gap-3 flex-wrap min-w-0">
          {actions}
          <NotificacionesBell />
        </div>
      </div>
    </header>
  );
}
