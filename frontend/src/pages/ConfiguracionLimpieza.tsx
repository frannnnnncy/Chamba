// ============================================================================
// ConfiguracionLimpieza.tsx — "Configuración de limpieza" (solo admin)
//   · cuota de habitaciones por turno (normal y temporada alta) y "+ Agregar turno"
//   · interruptor de temporada alta con su rango de fechas
//   · catálogo de observaciones rápidas: qué área las recibe y si están activas
// Todo se guarda en la base de datos; nada está fijo en el código.
// UBICACIÓN: frontend/src/pages/ConfiguracionLimpieza.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Loader2, Info, Save, X, Clock, Sun, MessageSquareWarning } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { cn } from '../lib/cn';

type Destino = 'mantenimiento' | 'lavanderia' | 'compras';

interface TurnoConfig {
  id: number;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  activo: number;
  cuota_normal: number | null;
  cuota_alta: number | null;
}
interface ObsConfig {
  id: number;
  nombre: string;
  destino: Destino;
  activa: number;
}
interface Config {
  turnos: TurnoConfig[];
  temporada_alta: { activa: boolean; desde: string | null; hasta: string | null };
  observaciones: ObsConfig[];
}

/** Fila editable: id = null cuando todavía no se guardó */
interface TurnoBorrador {
  clave: string;
  id: number | null;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
  activo: boolean;
  cuota_normal: string;
  cuota_alta: string;
}
interface ObsBorrador {
  clave: string;
  id: number | null;
  nombre: string;
  destino: Destino;
  activa: boolean;
}

const DESTINOS: Array<{ id: Destino; label: string }> = [
  { id: 'mantenimiento', label: 'Mantenimiento' },
  { id: 'lavanderia', label: 'Lavandería' },
  { id: 'compras', label: 'Compras' },
];

let contador = 0;
const nuevaClave = () => `nuevo-${(contador += 1)}`;

const inputCls = 'h-10 px-2.5 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary focus:border-accent focus:outline-none';

function Interruptor({ activo, onChange, etiqueta }: { activo: boolean; onChange: (v: boolean) => void; etiqueta: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={() => onChange(!activo)}
      className={cn('relative h-7 w-12 rounded-full transition shrink-0', activo ? 'bg-emerald-600' : 'bg-slate-500')}
    >
      <span className={cn('absolute top-0.5 size-6 rounded-full bg-white shadow transition-all', activo ? 'left-[1.4rem]' : 'left-0.5')} />
    </button>
  );
}

/** Texto de si hoy rige la cuota normal o la de temporada alta */
function estadoTemporadaHoy(activa: boolean, desde: string, hasta: string): string {
  if (!activa) return 'la cuota NORMAL (la temporada alta está apagada).';
  if (!desde || !hasta) return 'la cuota NORMAL (falta elegir desde y hasta qué día rige la temporada alta).';
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (hoy >= desde && hoy <= hasta) return 'la cuota de TEMPORADA ALTA (estamos dentro de sus fechas).';
  if (hoy < desde) return `la cuota NORMAL; la temporada alta empieza el ${desde.split('-').reverse().join('/')}.`;
  return 'la cuota NORMAL (la temporada alta ya terminó).';
}

export default function ConfiguracionLimpiezaPage({ embedded = false }: { embedded?: boolean }) {
  const { data, loading, error, refetch } = useApi<Config>(() => api.get('/limpieza-config'));
  const [turnos, setTurnos] = useState<TurnoBorrador[]>([]);
  const [obs, setObs] = useState<ObsBorrador[]>([]);
  const [altaActiva, setAltaActiva] = useState(false);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function cargarBorradores(c: Config) {
    setTurnos(
      c.turnos.map((t) => ({
        clave: `t-${t.id}`, id: t.id, nombre: t.nombre, hora_inicio: t.hora_inicio, hora_fin: t.hora_fin,
        activo: !!t.activo, cuota_normal: String(t.cuota_normal ?? ''), cuota_alta: t.cuota_alta == null ? '' : String(t.cuota_alta),
      }))
    );
    setObs(c.observaciones.map((o) => ({ clave: `o-${o.id}`, id: o.id, nombre: o.nombre, destino: o.destino, activa: !!o.activa })));
    setAltaActiva(c.temporada_alta.activa);
    setDesde(c.temporada_alta.desde ?? '');
    setHasta(c.temporada_alta.hasta ?? '');
  }

  useEffect(() => {
    if (data) cargarBorradores(data);
  }, [data]);

  const cambiarTurno = (clave: string, cambios: Partial<TurnoBorrador>) =>
    setTurnos((prev) => prev.map((t) => (t.clave === clave ? { ...t, ...cambios } : t)));
  const cambiarObs = (clave: string, cambios: Partial<ObsBorrador>) =>
    setObs((prev) => prev.map((o) => (o.clave === clave ? { ...o, ...cambios } : o)));

  async function guardar() {
    // Validaciones en pantalla (el servidor las repite)
    for (const t of turnos) {
      if (!t.nombre.trim()) return void toast.error('Todos los turnos necesitan un nombre');
      if (t.hora_inicio === t.hora_fin) return void toast.error(`El turno "${t.nombre}" tiene la misma hora de inicio y de fin`);
      if (t.id === null && t.cuota_normal === '') return void toast.error(`Indica la cuota normal del turno "${t.nombre}"`);
      if (t.cuota_normal !== '' && !/^[1-9]\d*$/.test(t.cuota_normal)) return void toast.error(`La cuota normal del turno "${t.nombre}" debe ser un número entero mayor a 0`);
      if (t.cuota_alta !== '' && t.cuota_normal === '') return void toast.error(`El turno "${t.nombre}" no puede tener cuota de temporada alta sin cuota normal`);
      if (t.cuota_alta !== '' && !/^[1-9]\d*$/.test(t.cuota_alta)) return void toast.error(`La cuota de temporada alta del turno "${t.nombre}" debe ser un número entero mayor a 0`);
    }
    for (const o of obs) {
      if (o.nombre.trim().length < 2) return void toast.error('Todas las observaciones necesitan un nombre');
    }
    if (altaActiva && (!desde || !hasta)) return void toast.error('Indica desde y hasta qué fecha rige la temporada alta');
    if (desde && hasta && desde > hasta) return void toast.error('La fecha de inicio de la temporada alta es posterior a la de fin');

    setGuardando(true);
    try {
      let mensajeAviso: string | null = null;
      for (const t of turnos) {
        const cuerpo = {
          nombre: t.nombre.trim(), hora_inicio: t.hora_inicio, hora_fin: t.hora_fin,
          cuota_normal: t.cuota_normal === '' ? null : Number(t.cuota_normal), cuota_alta: t.cuota_alta === '' ? null : Number(t.cuota_alta),
        };
        const r = t.id
          ? await api.put<{ aviso?: string }>(`/limpieza-config/turnos/${t.id}`, { ...cuerpo, activo: t.activo })
          : await api.post<{ aviso?: string }>('/limpieza-config/turnos', cuerpo);
        mensajeAviso = r.aviso ?? mensajeAviso;
      }
      for (const o of obs) {
        const cuerpo = { nombre: o.nombre.trim(), destino: o.destino, activa: o.activa };
        if (o.id) await api.put(`/limpieza-config/observaciones/${o.id}`, cuerpo);
        else await api.post('/limpieza-config/observaciones', { nombre: cuerpo.nombre, destino: cuerpo.destino });
      }
      const r = await api.put<{ aviso?: string }>('/limpieza-config/temporada-alta', {
        activa: altaActiva, desde: desde || null, hasta: hasta || null,
      });
      mensajeAviso = r.aviso ?? mensajeAviso;
      setAviso(mensajeAviso);
      toast.success('Configuración de limpieza guardada');
      await refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar la configuración');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      {!embedded && <Header title="Configuración de limpieza" description="Cuánto debe limpiar cada turno y qué observaciones puede reportar el personal" />}

      <div className={cn('flex-1 p-4 md:p-8 space-y-6 max-w-5xl', embedded ? 'pb-24' : 'pb-28')}>
        {loading && !data && <div className="flex justify-center py-16"><Loader2 className="size-7 text-accent animate-spin" /></div>}
        {error && !data && <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">{error}</div>}

        {data && (
          <>
            {/* 1) Cuota por turno */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-text-primary flex items-center gap-2"><Clock className="size-5 text-accent" />Cuota de habitaciones por turno</h2>
                  <p className="text-sm text-text-secondary">Cuántas habitaciones debe limpiar cada turno, con su horario. La cuota de temporada alta se usa solo dentro del rango de fechas de más abajo.</p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => setTurnos((p) => [...p, { clave: nuevaClave(), id: null, nombre: '', hora_inicio: '07:00', hora_fin: '15:00', activo: true, cuota_normal: '', cuota_alta: '' }])}
                >
                  <Plus className="size-4" />Agregar turno
                </Button>
              </div>

              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-sm min-w-[44rem]">
                    <thead>
                      <tr className="bg-bg-surface-2 text-xs uppercase text-text-muted">
                        <th className="text-left py-2.5 px-3">Turno</th>
                        <th className="text-left py-2.5 px-3">Horario</th>
                        <th className="text-left py-2.5 px-3">Cuota normal</th>
                        <th className="text-left py-2.5 px-3">Temporada alta</th>
                        <th className="text-center py-2.5 px-3">Activo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {turnos.map((t) => (
                        <tr key={t.clave} className={cn('border-t border-border-color/60', !t.activo && 'opacity-60')}>
                          <td className="py-2 px-3">
                            <input value={t.nombre} onChange={(e) => cambiarTurno(t.clave, { nombre: e.target.value })} placeholder="Ej. Mañana" maxLength={50} className={cn(inputCls, 'w-40')} aria-label="Nombre del turno" />
                            {t.id === null && <span className="ml-2 text-[11px] font-bold uppercase text-accent">Nuevo</span>}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <input type="time" value={t.hora_inicio} onChange={(e) => cambiarTurno(t.clave, { hora_inicio: e.target.value })} className={inputCls} aria-label="Hora de inicio" />
                            <span className="mx-1.5 text-text-muted">a</span>
                            <input type="time" value={t.hora_fin} onChange={(e) => cambiarTurno(t.clave, { hora_fin: e.target.value })} className={inputCls} aria-label="Hora de fin" />
                          </td>
                          <td className="py-2 px-3">
                            <input type="number" min={1} step={1} value={t.cuota_normal} onChange={(e) => cambiarTurno(t.clave, { cuota_normal: e.target.value })} placeholder="auto" title="Déjalo vacío para que la cuota se calcule sola con las habitaciones que se ensucian en el turno" className={cn(inputCls, 'w-24')} aria-label="Cuota normal" />
                            <span className="ml-1.5 text-xs text-text-muted">hab.</span>
                          </td>
                          <td className="py-2 px-3">
                            <input type="number" min={1} step={1} value={t.cuota_alta} onChange={(e) => cambiarTurno(t.clave, { cuota_alta: e.target.value })} placeholder="igual" className={cn(inputCls, 'w-24')} aria-label="Cuota de temporada alta" />
                            <span className="ml-1.5 text-xs text-text-muted">hab.</span>
                          </td>
                          <td className="py-2 px-3 text-center">
                            {t.id === null ? (
                              <button type="button" onClick={() => setTurnos((p) => p.filter((x) => x.clave !== t.clave))} className="p-2 rounded-md text-text-muted hover:text-danger hover:bg-bg-elevated" title="Quitar esta fila"><X className="size-4" /></button>
                            ) : (
                              <div className="flex justify-center"><Interruptor activo={t.activo} onChange={(v) => cambiarTurno(t.clave, { activo: v })} etiqueta={`Turno ${t.nombre} activo`} /></div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </section>

            {/* 2) Temporada alta */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-text-primary flex items-center gap-2"><Sun className="size-5 text-amber-500" />Temporada alta (cuando hay más huéspedes)</h2>
              <div className="rounded-xl border-2 border-amber-500/40 bg-amber-500/10 p-4 text-sm text-text-secondary space-y-1.5">
                <p><strong className="text-text-primary">¿Para qué sirve?</strong> En fechas de mucha ocupación (Fiestas Patrias, Año Nuevo, vacaciones) hay más habitaciones que limpiar. Con la temporada alta ENCENDIDA, cada turno usa su cuota de la columna <strong>"Temporada alta"</strong> en vez de la normal.</p>
                <p><strong className="text-text-primary">Cómo se usa:</strong> 1) pon en la tabla de arriba cuántas habitaciones debe limpiar cada turno en temporada alta, 2) elige desde y hasta qué día rige, 3) enciende el interruptor. Al llegar la fecha final vuelve sola a la cuota normal.</p>
                <p className="font-semibold text-text-primary">
                  Hoy rige: {estadoTemporadaHoy(altaActiva, desde, hasta)}
                </p>
              </div>
              <Card>
                <CardContent className="p-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <Interruptor activo={altaActiva} onChange={setAltaActiva} etiqueta="Aplicar cuota de temporada alta" />
                    <span className="font-semibold text-text-primary">Aplicar cuota de temporada alta</span>
                  </label>
                  <div className={cn('flex flex-wrap items-center gap-2', !altaActiva && 'opacity-50')}>
                    <span className="text-sm text-text-secondary">Desde</span>
                    <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className={inputCls} aria-label="Desde" />
                    <span className="text-sm text-text-secondary">hasta</span>
                    <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className={inputCls} aria-label="Hasta" />
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* 3) Observaciones rápidas */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-text-primary flex items-center gap-2"><MessageSquareWarning className="size-5 text-accent" />Observaciones rápidas</h2>
                  <p className="text-sm text-text-secondary">Los botones que ve el personal al registrar una limpieza, y el área que recibe cada aviso.</p>
                </div>
                <Button variant="outline" onClick={() => setObs((p) => [...p, { clave: nuevaClave(), id: null, nombre: '', destino: 'mantenimiento', activa: true }])}>
                  <Plus className="size-4" />Agregar observación
                </Button>
              </div>

              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-sm min-w-[34rem]">
                    <thead>
                      <tr className="bg-bg-surface-2 text-xs uppercase text-text-muted">
                        <th className="text-left py-2.5 px-3">Observación</th>
                        <th className="text-left py-2.5 px-3">Se envía a</th>
                        <th className="text-center py-2.5 px-3">Activa</th>
                      </tr>
                    </thead>
                    <tbody>
                      {obs.map((o) => (
                        <tr key={o.clave} className={cn('border-t border-border-color/60', !o.activa && 'opacity-60')}>
                          <td className="py-2 px-3">
                            <input value={o.nombre} onChange={(e) => cambiarObs(o.clave, { nombre: e.target.value })} placeholder="Ej. Foco quemado" maxLength={60} className={cn(inputCls, 'w-64 max-w-full')} aria-label="Observación" />
                            {o.id === null && <span className="ml-2 text-[11px] font-bold uppercase text-accent">Nueva</span>}
                          </td>
                          <td className="py-2 px-3">
                            <select value={o.destino} onChange={(e) => cambiarObs(o.clave, { destino: e.target.value as Destino })} className={inputCls} aria-label="Se envía a">
                              {DESTINOS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                            </select>
                          </td>
                          <td className="py-2 px-3 text-center">
                            {o.id === null ? (
                              <button type="button" onClick={() => setObs((p) => p.filter((x) => x.clave !== o.clave))} className="p-2 rounded-md text-text-muted hover:text-danger hover:bg-bg-elevated" title="Quitar esta fila"><X className="size-4" /></button>
                            ) : (
                              <div className="flex justify-center"><Interruptor activo={o.activa} onChange={(v) => cambiarObs(o.clave, { activa: v })} etiqueta={`${o.nombre} activa`} /></div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </section>

            <div className="flex items-start gap-2 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-sm text-text-primary">
              <Info className="size-5 shrink-0 text-amber-500 mt-0.5" />
              <span>
                <strong>Los cambios se aplicarán desde el siguiente turno.</strong> El avance de cuota y los reportes se recalculan automáticamente.
                {aviso && <span className="block text-emerald-500 font-semibold mt-1">✓ Guardado. {aviso}</span>}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Barra de acciones siempre a la vista */}
      {data && (
        <div className="sticky bottom-0 z-20 border-t border-border-color bg-bg-surface/95 backdrop-blur px-4 md:px-8 py-3 flex justify-end gap-2">
          <Button variant="outline" onClick={() => { if (data) { cargarBorradores(data); setAviso(null); } }} disabled={guardando}>Cancelar</Button>
          <Button onClick={guardar} isLoading={guardando}><Save className="size-4" />Guardar cambios</Button>
        </div>
      )}
    </>
  );
}
