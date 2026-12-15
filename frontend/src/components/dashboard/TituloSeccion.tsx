import type { ReactNode } from 'react';

/** Título pequeño de sección con una línea fina: ordena los bloques de los dashboards */
export function TituloSeccion({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.14em] text-text-muted">
      {children}
      <span className="h-px flex-1 bg-border-color" aria-hidden />
    </h2>
  );
}
