// ============================================================================
// ObservacionTurno.tsx — caja de texto reutilizable para la observación
// general del turno de hoy. Se usa en recepción, limpieza y lavandería.
// UBICACIÓN: frontend/src/components/shared/ObservacionTurno.tsx
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Loader2, Check } from 'lucide-react';
import { api } from '../../services/api';
import { cn } from '../../lib/cn';

interface Props {
  area: 'recepcion' | 'limpieza' | 'lavanderia';
  turnoId: number;
  className?: string;
}

export function ObservacionTurno({ area, turnoId, className }: Props) {
  const [texto, setTexto] = useState('');
  const [cargado, setCargado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [guardadoOk, setGuardadoOk] = useState(false);
  const [actualizadoPor, setActualizadoPor] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let activo = true;
    api
      .get<{ notas: string; actualizado_por_nombre: string | null }>(
        `/observaciones/hoy?area=${area}&turno_id=${turnoId}`
      )
      .then((data) => {
        if (!activo) return;
        setTexto(data.notas ?? '');
        setActualizadoPor(data.actualizado_por_nombre);
        setCargado(true);
      })
      .catch(() => setCargado(true));
    return () => {
      activo = false;
    };
  }, [area, turnoId]);

  function onChange(valor: string) {
    setTexto(valor);
    setGuardadoOk(false);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => guardar(valor), 900);
  }

  async function guardar(valor: string) {
    setGuardando(true);
    try {
      await api.post('/observaciones/hoy', { area, turno_id: turnoId, notas: valor });
      setGuardadoOk(true);
    } finally {
      setGuardando(false);
    }
  }

  if (!cargado) return null;

  return (
    <div className={cn('rounded-lg bg-bg-elevated p-3', className)}>
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-xs font-medium text-text-secondary flex items-center gap-1.5">
          <MessageSquare className="size-3.5" />
          Observaciones del turno de hoy
        </p>
        {guardando && <Loader2 className="size-3.5 animate-spin text-text-muted" />}
        {!guardando && guardadoOk && <Check className="size-3.5 text-success" />}
      </div>
      <textarea
        value={texto}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        placeholder="Escribe algo si hay algo que reportar en tu turno..."
        className="w-full px-2.5 py-2 rounded-md border border-border-color bg-bg-surface text-sm text-text-primary resize-none"
      />
      {actualizadoPor && (
        <p className="text-[11px] text-text-muted mt-1">Última actualización de {actualizadoPor}</p>
      )}
    </div>
  );
}
