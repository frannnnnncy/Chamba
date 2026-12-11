// ============================================================================
// TarifasHorasMatriz.tsx — Precio de una estancia POR HORAS, según la hora de
// entrada (filas) y la hora de salida (columnas), para cada tipo de habitación.
// Es la misma lista de precios que el hotel tiene en papel/PDF: se ve completa y
// cualquier celda se edita con un clic (o se agrega si está vacía).
// ============================================================================

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Plus, Moon, Sun } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { PrecioEditable } from './PrecioEditable';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { Habitacion, TarifaHoraSalida, TipoHabitacion } from '../../types';
import { cn } from '../../lib/cn';

const TIPOS: TipoHabitacion[] = [
  'matrimonial_privada_ducha',
  'matrimonial_bano',
  'tv_cable',
  'simple',
  'doble_privada',
  'doble_tv_cable',
];

type Grupo = 'dia' | 'noche';

const hhmm = (t: string) => t.slice(0, 5);
const etiquetaHora = (hhmmStr: string) => {
  const h = Number(hhmmStr.slice(0, 2));
  const m = hhmmStr.slice(3, 5);
  const sufijo = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m === '00' ? '' : ':' + m} ${sufijo}`;
};
// Entradas "de día": de 6:00 a 21:59. Las de 22:00 a 5:59 son nocturnas/madrugada.
const grupoDeEntrada = (hora: string): Grupo => {
  const h = Number(hora.slice(0, 2));
  return h >= 6 && h < 22 ? 'dia' : 'noche';
};

interface Columna {
  clave: string; // "HH:MM_cruza"
  hora: string;
  cruza: number;
}

export function TarifasHorasMatriz() {
  const [tipo, setTipo] = useState<TipoHabitacion>(TIPOS[0]);
  const [grupo, setGrupo] = useState<Grupo>('dia');
  const [entradaNueva, setEntradaNueva] = useState('');
  const [salidaNueva, setSalidaNueva] = useState('');
  const [salidaNuevaMananaFlag, setSalidaNuevaMananaFlag] = useState(false);
  const [entradasExtra, setEntradasExtra] = useState<string[]>([]);
  const [columnasExtra, setColumnasExtra] = useState<Columna[]>([]);

  const { data, loading, error, refetch } = useApi<TarifaHoraSalida[]>(
    () => api.get(`/tarifas-horas-salida?tipo=${tipo}`),
    { immediate: true, deps: [tipo] }
  );
  const habs = useApi<Habitacion[]>(() => api.get('/habitaciones'), { immediate: true });

  const habitacionesDelTipo = useMemo(
    () => (habs.data ?? []).filter((h) => h.tipo === tipo).map((h) => h.numero).sort(),
    [habs.data, tipo]
  );

  const filas = (data ?? []).filter((f) => grupoDeEntrada(f.hora_entrada) === grupo);

  const entradas = useMemo(() => {
    const set = new Set(filas.map((f) => hhmm(f.hora_entrada)));
    entradasExtra.filter((h) => grupoDeEntrada(h) === grupo).forEach((h) => set.add(h));
    return Array.from(set).sort();
  }, [filas, entradasExtra, grupo]);

  const columnas = useMemo<Columna[]>(() => {
    const mapa = new Map<string, Columna>();
    for (const f of filas) {
      const clave = `${hhmm(f.hora_salida)}_${f.cruza_dia}`;
      mapa.set(clave, { clave, hora: hhmm(f.hora_salida), cruza: f.cruza_dia });
    }
    columnasExtra.forEach((c) => mapa.set(c.clave, c));
    return Array.from(mapa.values()).sort((a, b) => a.cruza - b.cruza || a.hora.localeCompare(b.hora));
  }, [filas, columnasExtra]);

  const celda = (entrada: string, col: Columna) =>
    filas.find((f) => hhmm(f.hora_entrada) === entrada && hhmm(f.hora_salida) === col.hora && f.cruza_dia === col.cruza);

  async function guardar(entrada: string, col: Columna, existente: TarifaHoraSalida | undefined, precio: number | null) {
    try {
      if (precio === null) {
        if (existente) {
          await api.delete(`/tarifas-horas-salida/${existente.id}`);
          toast.success('Precio quitado');
        }
      } else if (existente) {
        await api.put(`/tarifas-horas-salida/${existente.id}`, { precio });
        toast.success('Precio actualizado');
      } else {
        await api.post('/tarifas-horas-salida', {
          tipo_habitacion: tipo,
          hora_entrada: entrada,
          hora_salida: col.hora,
          cruza_dia: col.cruza === 1,
          precio,
        });
        toast.success('Precio agregado');
      }
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar');
      throw e;
    }
  }

  function agregarEntrada() {
    if (!entradaNueva) return;
    setGrupo(grupoDeEntrada(entradaNueva));
    setEntradasExtra((prev) => (prev.includes(entradaNueva) ? prev : [...prev, entradaNueva]));
    setEntradaNueva('');
  }

  function agregarSalida() {
    if (!salidaNueva) return;
    const col: Columna = { clave: `${salidaNueva}_${salidaNuevaMananaFlag ? 1 : 0}`, hora: salidaNueva, cruza: salidaNuevaMananaFlag ? 1 : 0 };
    setColumnasExtra((prev) => (prev.some((c) => c.clave === col.clave) ? prev : [...prev, col]));
    setSalidaNueva('');
    setSalidaNuevaMananaFlag(false);
  }

  return (
    <div className="space-y-4">
      {/* 1) Tipo de habitación */}
      <div>
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">1. Elige el tipo de habitación</p>
        <div className="flex flex-wrap gap-2">
          {TIPOS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTipo(t); setEntradasExtra([]); setColumnasExtra([]); }}
              className={cn(
                'px-3.5 py-2 rounded-lg border-2 text-sm font-medium transition',
                tipo === t
                  ? 'border-accent bg-accent text-text-inverse'
                  : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
              )}
            >
              {TIPO_HABITACION_LABEL[t]}
            </button>
          ))}
        </div>
        {habitacionesDelTipo.length > 0 && (
          <p className="text-xs text-text-muted mt-2">
            Habitaciones de este tipo: <span className="text-text-secondary font-medium">{habitacionesDelTipo.join(', ')}</span>
          </p>
        )}
      </div>

      {/* 2) Día o noche */}
      <div>
        <p className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2">2. ¿A qué hora entra el huésped?</p>
        <div className="inline-flex rounded-lg border border-border-color overflow-hidden">
          <button
            type="button"
            onClick={() => setGrupo('dia')}
            className={cn('flex items-center gap-2 px-4 py-2 text-sm font-medium', grupo === 'dia' ? 'bg-warning text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary')}
          >
            <Sun className="size-4" />De día (6:00 am a 9:59 pm)
          </button>
          <button
            type="button"
            onClick={() => setGrupo('noche')}
            className={cn('flex items-center gap-2 px-4 py-2 text-sm font-medium border-l border-border-color', grupo === 'noche' ? 'bg-info text-white' : 'bg-bg-surface text-text-secondary hover:text-text-primary')}
          >
            <Moon className="size-4" />De noche y madrugada (10:00 pm a 5:59 am)
          </button>
        </div>
      </div>

      {/* Matriz */}
      <Card>
        <CardContent className="p-0">
          <div className="px-4 pt-4 pb-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Precios — {TIPO_HABITACION_LABEL[tipo]}
            </h3>
            <p className="text-xs text-text-secondary mt-1">
              Cada <strong>fila</strong> es la hora de entrada y cada <strong>columna</strong> la hora de salida. Haz clic en un precio para cambiarlo,
              o en <span className="text-accent font-medium">+ Agregar</span> para ponerle precio a una celda vacía. La columna
              <strong> "Mañana"</strong> es la salida al día siguiente.
            </p>
          </div>

          {loading && (
            <div className="flex justify-center py-10"><Loader2 className="size-6 text-accent animate-spin" /></div>
          )}
          {error && <div className="mx-4 mb-4 p-3 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">{error}</div>}

          {!loading && !error && (
            <div className="overflow-auto max-h-[65vh] border-t border-border-color">
              <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 bg-bg-surface-2 text-left px-3 py-2 text-xs uppercase tracking-wide text-text-secondary border-b border-r border-border-color min-w-[8rem]">
                      Entra a las ↓ · Sale a las →
                    </th>
                    {columnas.map((c) => (
                      <th
                        key={c.clave}
                        className={cn(
                          'sticky top-0 z-20 px-2 py-2 text-xs font-semibold whitespace-nowrap border-b border-border-color',
                          c.cruza ? 'bg-warning/20 text-warning' : 'bg-bg-surface-2 text-text-primary'
                        )}
                      >
                        {c.cruza ? 'Mañana ' : ''}{etiquetaHora(c.hora)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {entradas.length === 0 && (
                    <tr><td colSpan={columnas.length + 1} className="px-4 py-8 text-center text-text-muted text-sm">
                      Todavía no hay precios para este horario. Agrega una hora de entrada abajo.
                    </td></tr>
                  )}
                  {entradas.map((entrada) => (
                    <tr key={entrada} className="hover:bg-bg-elevated/20">
                      <th className="sticky left-0 z-10 bg-bg-surface text-left px-3 py-1.5 text-sm font-bold text-accent border-b border-r border-border-color whitespace-nowrap">
                        {etiquetaHora(entrada)}
                      </th>
                      {columnas.map((c) => {
                        const f = celda(entrada, c);
                        return (
                          <td key={c.clave} className="px-1 py-1 border-b border-border-color/60 min-w-[7.5rem]">
                            <PrecioEditable
                              precio={f ? Number(f.precio) : null}
                              allowNull
                              onSave={(p) => guardar(entrada, c, f, p)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Agregar hora de entrada / salida */}
          <div className="p-4 border-t border-border-color flex flex-wrap items-end gap-x-6 gap-y-3 bg-bg-surface-2/40">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1" htmlFor="nueva-entrada">Agregar una hora de entrada (fila)</label>
              <div className="flex gap-2">
                <input id="nueva-entrada" type="time" value={entradaNueva} onChange={(e) => setEntradaNueva(e.target.value)}
                  className="h-9 px-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary" />
                <button type="button" onClick={agregarEntrada} disabled={!entradaNueva}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-accent text-text-inverse text-sm font-medium disabled:opacity-40">
                  <Plus className="size-4" />Agregar fila
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1" htmlFor="nueva-salida">Agregar una hora de salida (columna)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input id="nueva-salida" type="time" value={salidaNueva} onChange={(e) => setSalidaNueva(e.target.value)}
                  className="h-9 px-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary" />
                <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <input type="checkbox" checked={salidaNuevaMananaFlag} onChange={(e) => setSalidaNuevaMananaFlag(e.target.checked)} />
                  Es al día siguiente
                </label>
                <button type="button" onClick={agregarSalida} disabled={!salidaNueva}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md bg-accent text-text-inverse text-sm font-medium disabled:opacity-40">
                  <Plus className="size-4" />Agregar columna
                </button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
