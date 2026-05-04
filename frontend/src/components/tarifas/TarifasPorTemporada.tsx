import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Calendar, Loader2 } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/Card';
import { PrecioEditable } from './PrecioEditable';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { TemporadaConTarifas, TipoHabitacion } from '../../types';

const TIPOS: TipoHabitacion[] = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
];

const TIPO_TEMPORADA_COLOR: Record<string, string> = {
  regular: 'bg-bg-elevated border-border-color text-text-secondary',
  fiestas_patrias: 'bg-red-500/10 border-red-500/40 text-red-400',
  año_nuevo: 'bg-purple-500/10 border-purple-500/40 text-purple-400',
  semana_santa: 'bg-info/10 border-info/40 text-info',
  temporada_alta: 'bg-accent/10 border-accent/40 text-accent',
  otro: 'bg-bg-elevated border-border-color text-text-secondary',
};

export function TarifasPorTemporada() {
  const [temporadas, setTemporadas] = useState<TemporadaConTarifas[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cargar();
  }, []);

  const cargar = async () => {
    setLoading(true);
    try {
      const data = await api.get<TemporadaConTarifas[]>('/tarifas/temporadas');
      setTemporadas(data);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (
    tarifaId: number,
    temporadaNombre: string,
    tipo: TipoHabitacion,
    nuevoPrecio: number | null
  ) => {
    if (nuevoPrecio === null) return; // las temporadas no aceptan null
    try {
      await api.put(`/tarifas/temporada-precio/${tarifaId}`, { precio: nuevoPrecio });
      // Actualizar local
      setTemporadas((prev) =>
        prev.map((t) => ({
          ...t,
          tarifas: t.tarifas.map((tar) =>
            tar.id === tarifaId ? { ...tar, precio: String(nuevoPrecio) } : tar
          ),
        }))
      );
      toast.success(
        `Tarifa actualizada: ${temporadaNombre} · ${TIPO_HABITACION_LABEL[tipo]}`
      );
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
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
      <p className="text-sm text-text-secondary">
        Tarifas por noche según la temporada del año. Click en un precio para editarlo.
      </p>

      {temporadas.map((t) => (
        <Card key={t.id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="size-5 text-accent" />
                  {t.nombre}
                </CardTitle>
                <p className="text-xs text-text-secondary mt-1">
                  {formatDate(t.fecha_inicio)} – {formatDate(t.fecha_fin)}
                </p>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                  TIPO_TEMPORADA_COLOR[t.tipo] ?? TIPO_TEMPORADA_COLOR.otro
                }`}
              >
                {t.tipo.replace(/_/g, ' ')}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border-color">
                    <th className="text-left text-xs font-medium text-text-muted uppercase py-2 px-3">
                      Tipo de habitación
                    </th>
                    <th className="text-right text-xs font-medium text-text-muted uppercase py-2 px-3 w-40">
                      Precio por noche
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {TIPOS.map((tipo) => {
                    const tarifa = t.tarifas.find((tar) => tar.tipo_habitacion === tipo);
                    if (!tarifa) {
                      return (
                        <tr key={tipo} className="border-b border-border-color/50">
                          <td className="py-2 px-3 text-sm text-text-secondary">
                            {TIPO_HABITACION_LABEL[tipo]}
                          </td>
                          <td className="py-2 px-3 text-right text-sm text-text-muted italic">
                            Sin precio configurado
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr
                        key={tipo}
                        className="border-b border-border-color/50 hover:bg-bg-elevated/30"
                      >
                        <td className="py-2 px-3 text-sm text-text-primary">
                          {TIPO_HABITACION_LABEL[tipo]}
                        </td>
                        <td className="py-1 px-1 text-right">
                          <PrecioEditable
                            precio={Number(tarifa.precio)}
                            onSave={(nuevo) =>
                              handleSave(tarifa.id, t.nombre, tipo, nuevo)
                            }
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function formatDate(s: string): string {
  return new Date(s).toLocaleDateString('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
