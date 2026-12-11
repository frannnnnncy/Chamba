// ============================================================================
// RegistrarLimpieza.tsx — "Registrar limpieza de habitación" (personal de limpieza)
// Pensada primero para celular: la trabajadora recorre los pisos y registra en dos toques.
//   1) toca la tarjeta de la habitación   2) toca el botón verde "Marcar como limpia".
// Trabajadora, fecha, hora y turno los pone el sistema (no se piden).
// UBICACIÓN: frontend/src/pages/RegistrarLimpieza.tsx
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Wrench,
  AlertTriangle,
  Loader2,
  Clock,
  ShieldCheck,
  Plus,
  Check,
  Ban,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { Header } from '../components/layout/Header';
import { Modal } from '../components/dialogs/Modal';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { TIPO_HABITACION_LABEL } from '../types';
import type { TipoHabitacion } from '../types';
import { cn } from '../lib/cn';
import { usePolling } from '../hooks/usePolling';

type EstadoHab = 'por_limpiar' | 'limpia' | 'ocupada' | 'fuera_de_servicio';
type EstadoFinal = 'limpia' | 'limpia_con_observacion' | 'requiere_mantenimiento';
type Destino = 'mantenimiento' | 'lavanderia' | 'compras';

interface HabTurno {
  habitacion_id: number;
  numero: string;
  piso: number;
  tipo: TipoHabitacion;
  estado: EstadoHab;
  hora_limpieza: string | null;
  estado_final: EstadoFinal | null;
  ultimo_checkout: string | null;
  motivo: string | null;
}

interface MiTurno {
  fecha: string;
  hora: string;
  turno: { id: number; nombre: string; hora_inicio: string; hora_fin: string } | null;
  en_horario: boolean;
  habitaciones: HabTurno[];
  cuota: { objetivo: number; alta: boolean } | null;
  avance: number;
  mensaje: string | null;
}

interface Chip {
  id: number;
  nombre: string;
  destino: Destino;
}

const DESTINO_LABEL: Record<Destino, string> = {
  mantenimiento: 'Mantenimiento',
  lavanderia: 'Lavandería',
  compras: 'Compras',
};

// Colores sólidos que se ven igual de claros en modo oscuro: rojo = por limpiar, verde = limpia, gris = no disponible
const ESTILO_ESTADO: Record<EstadoHab, string> = {
  por_limpiar: 'bg-red-600 text-white border-red-400 shadow-md hover:brightness-110 active:scale-[0.98]',
  limpia: 'bg-emerald-600 text-white border-emerald-400',
  ocupada: 'bg-slate-500 text-white border-slate-300 opacity-90',
  fuera_de_servicio: 'bg-slate-500 text-white border-slate-300 opacity-90',
};

const OPCIONES_FINAL: Array<{ id: EstadoFinal; titulo: string; ayuda: string; icono: typeof CheckCircle2; activo: string }> = [
  { id: 'limpia', titulo: 'Limpia', ayuda: 'Todo en orden', icono: CheckCircle2, activo: 'bg-emerald-600 text-white border-emerald-400' },
  { id: 'limpia_con_observacion', titulo: 'Limpia con observación', ayuda: 'Quedó limpia pero hay algo que avisar', icono: AlertTriangle, activo: 'bg-amber-500 text-slate-900 border-amber-300' },
  { id: 'requiere_mantenimiento', titulo: 'Requiere mantenimiento', ayuda: 'No se puede dejar lista', icono: Wrench, activo: 'bg-red-600 text-white border-red-400' },
];

function fechaLarga(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00`);
  const t = d.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

import { MisTareasMantenimiento } from '../components/mantenimiento/MisTareasMantenimiento';

export default function RegistrarLimpiezaPage() {
  const { on } = useSocket();
  const { data, loading, error, refetch } = useApi<MiTurno>(() => api.get('/limpieza/mi-turno'));
  const chips = useApi<Chip[]>(() => api.get('/limpieza/observaciones-catalogo'));
  const [elegida, setElegida] = useState<HabTurno | null>(null);

  // Se actualiza sola: cada medio minuto y cuando recepción valida o rechaza una limpieza
  useEffect(() => {
    const off1 = on('limpieza:cambio', () => refetch());
    const off2 = on('limpieza:validada', () => refetch());
    return () => { off1(); off2(); };
  }, [on, refetch]);
  usePolling(refetch, 30000);

  function tocar(h: HabTurno) {
    if (h.estado === 'por_limpiar') {
      if (data && !data.en_horario) {
        toast.error(data.mensaje ?? 'Estás fuera de tu turno');
        return;
      }
      setElegida(h);
    } else if (h.estado === 'limpia') {
      toast(`La habitación ${h.numero} ya la registraste a las ${h.hora_limpieza}.`);
    } else {
      toast.error(`La habitación ${h.numero} no se puede registrar: ${h.motivo ?? 'no está disponible'}.`);
    }
  }

  const porLimpiar = data?.habitaciones.filter((h) => h.estado === 'por_limpiar').length ?? 0;
  const objetivo = data?.cuota?.objetivo ?? 0;
  const pct = objetivo > 0 ? Math.min(100, ((data?.avance ?? 0) / objetivo) * 100) : 0;
  const cuotaCumplida = objetivo > 0 && (data?.avance ?? 0) >= objetivo;

  return (
    <>
      <Header title="Registrar limpieza" description="Toca una habitación cuando termines de limpiarla" />

      <div className="flex-1 p-4 md:p-8 space-y-4 max-w-5xl">
        {loading && !data && <div className="flex justify-center py-16"><Loader2 className="size-7 text-accent animate-spin" /></div>}
        {error && !data && (
          <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">{error}</div>
        )}

        {data && !data.turno && (
          <Card>
            <CardContent className="p-8 text-center">
              <Clock className="size-10 text-text-muted mx-auto mb-3" />
              <p className="font-semibold text-text-primary">No tienes habitaciones asignadas hoy</p>
              <p className="text-sm text-text-secondary mt-1">{data.mensaje}</p>
            </CardContent>
          </Card>
        )}

        {data?.turno && (
          <>
            {/* Turno y avance de cuota */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border-color bg-bg-surface p-4">
                <p className="text-xs uppercase tracking-wide text-text-muted">Tu turno</p>
                <p className="text-lg font-bold text-text-primary">
                  Turno {data.turno.nombre.toLowerCase()} · {data.turno.hora_inicio}–{data.turno.hora_fin}
                </p>
                <p className="text-sm text-text-secondary">{fechaLarga(data.fecha)} · {data.hora}</p>
                <p className="text-xs text-text-muted mt-1 flex items-center gap-1"><ShieldCheck className="size-3.5" />Registrado automáticamente: no tienes que escribirlo</p>
              </div>
              <div className={cn('rounded-xl p-4', cuotaCumplida ? 'bg-emerald-600 text-white' : 'border border-border-color bg-bg-surface')}>
                <p className={cn('text-xs uppercase tracking-wide', cuotaCumplida ? 'opacity-80' : 'text-text-muted')}>
                  Avance de cuota del turno{data.cuota?.alta ? ' · temporada alta' : ''}
                </p>
                <p className={cn('text-3xl font-extrabold tabular-nums', cuotaCumplida ? '' : 'text-text-primary')}>
                  {data.avance} <span className="text-lg font-semibold opacity-80">de {objetivo}</span>
                </p>
                <div className={cn('mt-2 h-3 rounded-full overflow-hidden', cuotaCumplida ? 'bg-black/25' : 'bg-bg-elevated')}>
                  <div className={cn('h-full rounded-full transition-all', cuotaCumplida ? 'bg-white' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
                </div>
                {cuotaCumplida && <p className="text-xs font-semibold mt-1.5">¡Cuota del turno cumplida!</p>}
              </div>
            </div>

            {!data.en_horario && data.mensaje && (
              <div className="flex items-start gap-2 rounded-xl bg-amber-500 text-slate-900 px-4 py-3 text-sm font-semibold">
                <AlertTriangle className="size-5 shrink-0" />{data.mensaje}
              </div>
            )}

            {/* Leyenda */}
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-text-secondary">
              <span className="flex items-center gap-2"><span className="size-4 rounded bg-red-600" />Por limpiar <strong className="text-text-primary">({porLimpiar})</strong></span>
              <span className="flex items-center gap-2"><span className="size-4 rounded bg-emerald-600" />Limpia (con la hora)</span>
              <span className="flex items-center gap-2"><span className="size-4 rounded bg-slate-500" />Ocupada / no disponible</span>
            </div>

            {/* Tarjetas de habitaciones */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {data.habitaciones.map((h) => (
                <button
                  key={h.habitacion_id}
                  type="button"
                  onClick={() => tocar(h)}
                  className={cn('rounded-2xl border-2 p-4 text-left min-h-[8.5rem] flex flex-col transition', ESTILO_ESTADO[h.estado])}
                  aria-label={`Habitación ${h.numero}`}
                >
                  <span className="text-4xl font-extrabold leading-none tabular-nums">{h.numero}</span>
                  <span className="mt-1.5 text-sm font-semibold opacity-95">{TIPO_HABITACION_LABEL[h.tipo]}</span>
                  <span className="text-xs opacity-90">Piso {h.piso}</span>
                  <span className="mt-auto pt-2 text-sm font-bold flex items-center gap-1.5">
                    {h.estado === 'por_limpiar' && 'Por limpiar'}
                    {h.estado === 'limpia' && (<><Check className="size-4" />{h.hora_limpieza}{h.estado_final && h.estado_final !== 'limpia' ? ' · con aviso' : ''}</>)}
                    {h.estado === 'ocupada' && (<><Ban className="size-4" />Ocupada</>)}
                    {h.estado === 'fuera_de_servicio' && (<><Ban className="size-4" />Fuera de servicio</>)}
                  </span>
                </button>
              ))}
              {data.habitaciones.length === 0 && (
                <p className="col-span-full text-center text-text-muted py-8">Tu turno todavía no tiene habitaciones asignadas.</p>
              )}
            </div>
          </>
        )}

        <MisTareasMantenimiento />
      </div>

      <PanelRegistro
        habitacion={elegida}
        chips={chips.data ?? []}
        onClose={() => setElegida(null)}
        onRegistrada={() => { setElegida(null); refetch(); }}
        onFallo={() => refetch()}
      />
    </>
  );
}

// ----------------------------------------------------------------------------
// Panel: estado final + observaciones rápidas + botón verde
// ----------------------------------------------------------------------------

function PanelRegistro({
  habitacion,
  chips,
  onClose,
  onRegistrada,
  onFallo,
}: {
  habitacion: HabTurno | null;
  chips: Chip[];
  onClose: () => void;
  onRegistrada: () => void;
  onFallo: () => void;
}) {
  const [estado, setEstado] = useState<EstadoFinal>('limpia');
  const [elegidos, setElegidos] = useState<number[]>([]);
  const [mostrarOtro, setMostrarOtro] = useState(false);
  const [otro, setOtro] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEstado('limpia');
    setElegidos([]);
    setMostrarOtro(false);
    setOtro('');
    setConfirmando(false);
    setBusy(false);
  }, [habitacion?.habitacion_id]);

  // Si un nombre del catálogo se repite en dos áreas, se muestra el área para distinguirlos
  const nombresRepetidos = useMemo(() => {
    const cuenta = new Map<string, number>();
    chips.forEach((c) => cuenta.set(c.nombre, (cuenta.get(c.nombre) ?? 0) + 1));
    return new Set([...cuenta.entries()].filter(([, n]) => n > 1).map(([nombre]) => nombre));
  }, [chips]);

  if (!habitacion) return null;

  const otroValido = mostrarOtro && otro.trim().length >= 2;
  const hayObservacion = elegidos.length > 0 || otroValido;

  function alternarChip(id: number) {
    const nuevos = elegidos.includes(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id];
    setElegidos(nuevos);
    // Elegir una observación convierte "Limpia" en "Limpia con observación" (y al revés)
    if (estado === 'limpia' && nuevos.length > 0) setEstado('limpia_con_observacion');
    if (estado === 'limpia_con_observacion' && nuevos.length === 0 && !otroValido) setEstado('limpia');
  }

  function elegirEstado(e: EstadoFinal) {
    setEstado(e);
    setConfirmando(false);
  }

  const puedeEnviar = estado !== 'limpia_con_observacion' || hayObservacion;

  async function enviar() {
    if (!habitacion) return;
    if (estado === 'requiere_mantenimiento' && !confirmando) {
      setConfirmando(true);
      return;
    }
    setBusy(true);
    try {
      const r = await api.post<{ mensaje: string }>('/limpieza/registrar-rapida', {
        habitacion_id: habitacion.habitacion_id,
        estado_final: estado,
        observaciones: [
          ...elegidos.map((id) => ({ catalogo_id: id })),
          ...(otroValido ? [{ otro: otro.trim() }] : []),
        ],
        confirmado: estado === 'requiere_mantenimiento' ? true : undefined,
      });
      toast.success(r.mensaje, { duration: 7000 });
      onRegistrada();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo registrar la limpieza', { duration: 7000 });
      setBusy(false);
      setConfirmando(false);
      onFallo();
    }
  }

  const textoBoton =
    estado === 'limpia' ? 'Marcar como limpia'
    : estado === 'limpia_con_observacion' ? 'Marcar como limpia con observación'
    : 'Registrar: requiere mantenimiento';

  return (
    <Modal
      open
      onClose={onClose}
      title={`Habitación ${habitacion.numero}`}
      description={`${TIPO_HABITACION_LABEL[habitacion.tipo]} · Piso ${habitacion.piso}${habitacion.ultimo_checkout ? ` · Check-out ${habitacion.ultimo_checkout}` : ''}`}
      size="md"
    >
      <div className="space-y-5">
        {/* Estado final */}
        <div>
          <p className="text-sm font-bold text-text-primary mb-2">¿Cómo quedó la habitación?</p>
          <div className="grid gap-2">
            {OPCIONES_FINAL.map((o) => {
              const Icono = o.icono;
              const activo = estado === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => elegirEstado(o.id)}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left transition min-h-[3.5rem]',
                    activo ? o.activo : 'bg-bg-surface border-border-color text-text-primary hover:border-accent/60'
                  )}
                >
                  <Icono className="size-6 shrink-0" />
                  <span className="min-w-0">
                    <span className="block font-bold leading-tight">{o.titulo}</span>
                    <span className={cn('block text-xs', activo ? 'opacity-90' : 'text-text-muted')}>{o.ayuda}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Observaciones rápidas (chips) */}
        <div>
          <p className="text-sm font-bold text-text-primary">¿Encontró algún problema? <span className="font-normal text-text-muted">(opcional)</span></p>
          <p className="text-xs text-text-muted mb-2">Toca lo que corresponda: se avisa al área encargada.</p>
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => {
              const activo = elegidos.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => alternarChip(c.id)}
                  className={cn(
                    'rounded-full border-2 px-4 py-2.5 text-sm font-semibold transition min-h-[2.75rem]',
                    activo ? 'bg-amber-500 border-amber-300 text-slate-900' : 'bg-bg-surface border-border-color text-text-primary hover:border-amber-400'
                  )}
                >
                  {activo && <Check className="size-4 inline mr-1 -mt-0.5" />}
                  {c.nombre}
                  {nombresRepetidos.has(c.nombre) && <span className="font-normal opacity-80"> · {DESTINO_LABEL[c.destino]}</span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => { setMostrarOtro((v) => !v); }}
              className={cn(
                'rounded-full border-2 border-dashed px-4 py-2.5 text-sm font-semibold transition min-h-[2.75rem]',
                mostrarOtro ? 'bg-amber-500 border-amber-300 text-slate-900' : 'border-border-hover text-text-secondary hover:text-text-primary'
              )}
            >
              <Plus className="size-4 inline mr-1 -mt-0.5" />Otro…
            </button>
          </div>
          {mostrarOtro && (
            <input
              autoFocus
              value={otro}
              onChange={(e) => {
                setOtro(e.target.value);
                if (estado === 'limpia' && e.target.value.trim().length >= 2) setEstado('limpia_con_observacion');
              }}
              maxLength={120}
              placeholder="Escribe en pocas palabras (ej. control remoto sin pilas)"
              className="mt-3 w-full h-12 px-3 rounded-lg border-2 border-border-color bg-bg-elevated text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          )}
          {estado === 'limpia_con_observacion' && !hayObservacion && (
            <p className="mt-2 text-sm font-medium text-amber-500">Elige al menos una observación, o cambia a "Limpia".</p>
          )}
        </div>

        {/* Confirmación antes de "Requiere mantenimiento" */}
        {confirmando && (
          <div className="rounded-xl border-2 border-red-500 bg-red-600/15 p-4 space-y-3">
            <p className="font-bold text-text-primary">¿Confirmas que la habitación {habitacion.numero} requiere mantenimiento?</p>
            <p className="text-sm text-text-secondary">Se avisará a Mantenimiento y a recepción. Esta acción queda registrada.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setConfirmando(false)} disabled={busy} className="h-12">No, volver</Button>
              <Button variant="danger" onClick={enviar} isLoading={busy} className="h-12 font-bold">Sí, confirmar</Button>
            </div>
          </div>
        )}

        {!confirmando && (
          <button
            type="button"
            onClick={enviar}
            disabled={busy || !puedeEnviar}
            className={cn(
              'w-full h-16 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 transition disabled:opacity-40',
              estado === 'requiere_mantenimiento' ? 'bg-red-600 text-white hover:brightness-110' : 'bg-emerald-600 text-white hover:brightness-110 active:scale-[0.99]'
            )}
          >
            {busy ? <Loader2 className="size-6 animate-spin" /> : estado === 'requiere_mantenimiento' ? <Wrench className="size-6" /> : <CheckCircle2 className="size-6" />}
            {textoBoton}
          </button>
        )}
      </div>
    </Modal>
  );
}
