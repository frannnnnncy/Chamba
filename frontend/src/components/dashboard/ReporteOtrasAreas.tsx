// ============================================================================
// ReporteOtrasAreas.tsx — panel de SOLO LECTURA con las observaciones del
// turno de hoy de recepción/limpieza/lavandería. Pensado para que recepción
// vea lo que reportó limpieza o lavandería (y viceversa/admin) sin poder
// editarlo — cada área solo edita lo suyo desde su propio checklist.
// UBICACIÓN: frontend/src/components/dashboard/ReporteOtrasAreas.tsx
// ============================================================================

import { MessageSquare } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { cn } from '../../lib/cn';

type Area = 'recepcion' | 'limpieza' | 'lavanderia';

interface ObservacionResumen {
  turno_id: number;
  area: Area;
  turno_nombre: string;
  notas: string;
  actualizado_en: string | null;
  actualizado_por_nombre: string | null;
}

const AREA_LABEL: Record<Area, string> = {
  recepcion: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

const AREA_COLOR: Record<Area, string> = {
  recepcion: 'bg-info/10 text-info',
  limpieza: 'bg-warning/10 text-warning',
  lavanderia: 'bg-success/10 text-success',
};

interface Props {
  /** Área del que está viendo el panel, para no mostrarle su propio reporte (ya lo ve en su propio checklist). */
  excluirArea?: Area;
  className?: string;
}

export function ReporteOtrasAreas({ excluirArea, className }: Props) {
  const { data, loading } = useApi<ObservacionResumen[]>(() =>
    api.get('/observaciones/resumen-hoy')
  );

  const items = (data ?? []).filter((o) => o.area !== excluirArea);
  if (loading || items.length === 0) return null;

  return (
    <Card className={className}>
      <CardContent className="p-4">
        <p className="text-sm font-semibold text-text-primary flex items-center gap-2 mb-3">
          <MessageSquare className="size-4 text-accent" />
          Reportes de otras áreas — hoy
        </p>
        <div className="grid grid-cols-1 gap-2">
          {items.map((o) => (
            <div key={o.turno_id} className="rounded-md bg-bg-elevated p-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={cn(
                    'text-xs font-semibold px-2 py-0.5 rounded-full shrink-0',
                    AREA_COLOR[o.area]
                  )}
                >
                  {AREA_LABEL[o.area]}
                </span>
                <span className="text-xs text-text-muted truncate">{o.turno_nombre}</span>
              </div>
              <p className="text-sm text-text-primary whitespace-pre-wrap">{o.notas}</p>
              {o.actualizado_por_nombre && (
                <p className="text-[11px] text-text-muted mt-1">— {o.actualizado_por_nombre}</p>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
