import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Clock, Loader2 } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { PrecioEditable } from './PrecioEditable';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { TarifaFranja, TipoHabitacion } from '../../types';

const TIPOS: TipoHabitacion[] = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
];

/**
 * Identifica unívocamente una franja horaria por su rango.
 * Esto permite agrupar tarifas que comparten franja entre tipos.
 */
function franjaKey(t: TarifaFranja): string {
  return `${t.hora_inicio}__${t.hora_fin}`;
}

function formatHora(h: string): string {
  // De "05:00:00" → "05:00"
  return h.slice(0, 5);
}

export function TarifasPorHora() {
  const [tarifas, setTarifas] = useState<TarifaFranja[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cargar();
  }, []);

  const cargar = async () => {
    setLoading(true);
    try {
      const data = await api.get<TarifaFranja[]>('/tarifas/franjas');
      setTarifas(data);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  // Agrupar franjas únicas (por hora_inicio + hora_fin)
  const franjasUnicas = useMemo(() => {
    const map = new Map<string, { hora_inicio: string; hora_fin: string }>();
    for (const t of tarifas) {
      const key = franjaKey(t);
      if (!map.has(key)) {
        map.set(key, { hora_inicio: t.hora_inicio, hora_fin: t.hora_fin });
      }
    }
    return Array.from(map.entries())
      .map(([key, range]) => ({ key, ...range }))
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  }, [tarifas]);

  // Buscar tarifa específica por (franja, tipo)
  const getTarifa = (franjaK: string, tipo: TipoHabitacion): TarifaFranja | undefined => {
    return tarifas.find((t) => franjaKey(t) === franjaK && t.tipo_habitacion === tipo);
  };

  // Guardar precio
  const handleSave = async (tarifa: TarifaFranja, nuevoPrecio: number | null) => {
    try {
      await api.put(`/tarifas/franjas/${tarifa.id}`, { precio: nuevoPrecio });
      // Actualizar local
      setTarifas((prev) =>
        prev.map((t) =>
          t.id === tarifa.id ? { ...t, precio: nuevoPrecio !== null ? String(nuevoPrecio) : null } : t
        )
      );
      toast.success(
        `Tarifa actualizada: ${TIPO_HABITACION_LABEL[tarifa.tipo_habitacion as TipoHabitacion]} (${formatHora(tarifa.hora_inicio)}-${formatHora(tarifa.hora_fin)})`
      );
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error al guardar');
      throw e;
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3 text-sm text-text-secondary">
            <Clock className="size-4 text-accent" />
            <span>
              Click en cualquier precio para editarlo · Enter para guardar · Esc para cancelar
            </span>
          </div>

          {/* Tabla */}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border-color">
                  <th className="text-left text-xs font-medium text-text-muted uppercase py-3 px-3">
                    Tipo de habitación
                  </th>
                  {franjasUnicas.map((f) => (
                    <th
                      key={f.key}
                      className="text-right text-xs font-medium text-text-muted uppercase py-3 px-3"
                    >
                      {formatHora(f.hora_inicio)} – {formatHora(f.hora_fin)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TIPOS.map((tipo) => (
                  <tr
                    key={tipo}
                    className="border-b border-border-color/50 hover:bg-bg-elevated/30"
                  >
                    <td className="py-3 px-3 text-sm text-text-primary font-medium">
                      {TIPO_HABITACION_LABEL[tipo]}
                    </td>
                    {franjasUnicas.map((f) => {
                      const tarifa = getTarifa(f.key, tipo);
                      if (!tarifa) {
                        return (
                          <td key={f.key} className="py-3 px-3 text-right text-text-muted italic text-sm">
                            —
                          </td>
                        );
                      }
                      return (
                        <td key={f.key} className="py-1 px-1 text-right">
                          <PrecioEditable
                            precio={tarifa.precio !== null ? Number(tarifa.precio) : null}
                            onSave={(nuevo) => handleSave(tarifa, nuevo)}
                            allowNull
                            nullLabel="No aplica"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-text-muted">
        💡 La tarifa "No aplica" significa que ese tipo de habitación no se ofrece
        en esa franja (ej: las habitaciones simples no se alquilan en horario de
        madrugada).
      </p>
    </div>
  );
}
