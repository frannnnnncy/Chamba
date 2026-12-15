import { ArrowRight, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'fucsia' | 'cian' | 'violeta';

interface StatCardProps {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone?: Tone;
  /** Texto pequeño debajo del valor (ej: "+3 desde ayer") */
  hint?: string;
  /** Si se pasa, la card es clickeable */
  onClick?: () => void;
  loading?: boolean;
}

// Fondo pastel suave por tono (igual que las tarjetas de ingresos); el ícono va en un círculo de color.
const toneStyles: Record<Tone, { card: string; iconBg: string; iconText: string }> = {
  default: { card: 'bg-bg-surface border-border-color', iconBg: 'bg-bg-elevated', iconText: 'text-text-secondary' },
  success: { card: 'bg-success/10 border-success/25', iconBg: 'bg-success/15', iconText: 'text-success' },
  warning: { card: 'bg-warning/10 border-warning/25', iconBg: 'bg-warning/15', iconText: 'text-warning' },
  danger: { card: 'bg-danger/10 border-danger/25', iconBg: 'bg-danger/15', iconText: 'text-danger' },
  info: { card: 'bg-info/10 border-info/25', iconBg: 'bg-info/15', iconText: 'text-info' },
  accent: { card: 'bg-accent/10 border-accent/25', iconBg: 'bg-accent/15', iconText: 'text-accent' },
  // Etapas de la limpieza: mismos colores que el mapa de habitaciones
  fucsia: { card: 'bg-fuchsia-500/10 border-fuchsia-500/25', iconBg: 'bg-fuchsia-500/15', iconText: 'text-fuchsia-600' },
  cian: { card: 'bg-cyan-500/10 border-cyan-500/25', iconBg: 'bg-cyan-500/15', iconText: 'text-cyan-600' },
  violeta: { card: 'bg-violet-500/10 border-violet-500/25', iconBg: 'bg-violet-500/15', iconText: 'text-violet-600' },
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  hint,
  onClick,
  loading,
}: StatCardProps) {
  const styles = toneStyles[tone];
  const isClickable = !!onClick;

  return (
    <div
      onClick={onClick}
      role={isClickable ? 'link' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); } } : undefined}
      title={isClickable ? `Ver ${label.toLowerCase()}` : undefined}
      className={cn(
        'group relative rounded-2xl border p-4 transition-all',
        styles.card,
        isClickable && 'cursor-pointer hover:shadow-md hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', styles.iconBg)}>
          <Icon className={cn('size-[1.1rem]', styles.iconText)} aria-hidden />
        </span>
        <p className="text-sm font-medium text-text-secondary leading-tight min-w-0">{label}</p>
      </div>
      {loading ? (
        <div className="h-9 w-16 rounded bg-bg-elevated animate-pulse mt-3" />
      ) : (
        <p className="text-3xl font-bold mt-3 tabular-nums text-text-primary">{value}</p>
      )}
      {hint && !loading && <p className="text-xs text-text-muted mt-1 leading-snug">{hint}</p>}
      {isClickable && !loading && (
        <ArrowRight
          className="absolute top-4 right-4 size-4 text-text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"
          aria-hidden
        />
      )}
    </div>
  );
}
