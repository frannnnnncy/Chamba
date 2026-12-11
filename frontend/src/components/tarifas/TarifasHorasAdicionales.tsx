// ============================================================================
// TarifasHorasAdicionales.tsx — Cuánto se cobra cuando el huésped se pasa de su
// hora: 1, 2 o 3 horas adicionales, por tipo de habitación. Se edita con un clic.
// ============================================================================

import { useMemo } from 'react';
import { toast } from 'sonner';
import { Loader2, Clock } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { PrecioEditable } from './PrecioEditable';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { Habitacion, TipoHabitacion } from '../../types';

const TIPOS: TipoHabitacion[] = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
];
const HORAS = [1, 2, 3];

interface FilaExtra {
  id: number;
  tipo_habitacion: TipoHabitacion;
  horas_extra: number;
  precio: string;
}

export function TarifasHorasAdicionales() {
  const { data, loading, error, refetch } = useApi<FilaExtra[]>(() => api.get('/tarifas/horas-extra'), { immediate: true });
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'), { immediate: true });

  const numerosPorTipo = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const h of habs.data ?? []) m.set(h.tipo, [...(m.get(h.tipo) ?? []), h.numero]);
    for (const v of m.values()) v.sort();
    return m;
  }, [habs.data]);

  async function guardar(fila: FilaExtra, precio: number | null) {
    if (precio === null) return;
    try {
      await api.put(`/tarifas/horas-extra/${fila.id}`, { precio });
      toast.success('Precio actualizado');
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar');
      throw e;
    }
  }

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  if (error) return <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">{error}</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 p-4 rounded-lg bg-info/10 border border-info/30 text-sm text-text-primary">
        <Clock className="size-5 text-info shrink-0 mt-0.5" />
        <p>
          <strong>Horas adicionales:</strong> es lo que se cobra cuando un huésped se queda <strong>más allá de su hora de salida</strong>.
          Por ejemplo, si se pasa 2 horas en una habitación Simple, se cobra el precio de la columna "2 horas". Haz clic en cualquier precio para cambiarlo.
        </p>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="bg-bg-surface-2">
                <th className="text-left px-4 py-3 text-xs uppercase tracking-wide text-text-secondary">Tipo de habitación</th>
                {HORAS.map((h) => (
                  <th key={h} className="px-3 py-3 text-xs uppercase tracking-wide text-text-secondary text-right">
                    {h} {h === 1 ? 'hora' : 'horas'} extra
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIPOS.map((tipo) => (
                <tr key={tipo} className="border-t border-border-color">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-text-primary">{TIPO_HABITACION_LABEL[tipo]}</p>
                    {numerosPorTipo.get(tipo) && (
                      <p className="text-xs text-text-muted">Hab. {numerosPorTipo.get(tipo)!.join(', ')}</p>
                    )}
                  </td>
                  {HORAS.map((h) => {
                    const fila = (data ?? []).find((f) => f.tipo_habitacion === tipo && f.horas_extra === h);
                    return (
                      <td key={h} className="px-3 py-2 min-w-[9rem]">
                        {fila ? (
                          <PrecioEditable precio={Number(fila.precio)} onSave={(p) => guardar(fila, p)} />
                        ) : (
                          <span className="block text-right text-text-muted text-xs">sin precio</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
