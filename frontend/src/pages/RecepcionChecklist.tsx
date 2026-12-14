// ============================================================================
// RecepcionChecklist.tsx — "Checklist de actividades"
// Las tareas del día de TODO el personal: recepción por turno, lavandería y el cotejo de
// administración. Cada persona ve lo suyo; el administrador ve el cumplimiento de todos,
// puede editar las tareas y revisar los reportes semanales.
// UBICACIÓN: frontend/src/pages/RecepcionChecklist.tsx
// ============================================================================

import { useMemo, useState, type ComponentType } from 'react';
import { toast } from 'sonner';
import {
  ClipboardList,
  Check,
  Loader2,
  AlertTriangle,
  Trash2,
  Pencil,
  Plus,
  ConciergeBell,
  Shirt,
  Sparkles,
  ShieldCheck,
  LayoutDashboard,
  ChevronDown,
  ChevronUp,
  PartyPopper,
  Frown,
  Meh,
  Smile,
  Laugh,
  Info,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';
import { confirmar } from '../components/dialogs/ConfirmDialog';

// ----------------------------------------------------------------------------
// Tipos
// ----------------------------------------------------------------------------

interface ChecklistItem {
  item_id: number;
  clave: string;
  etiqueta: string;
  completado: boolean | number;
  notas: string | null;
  completado_en: string | null;
  completado_por_nombre: string | null;
}

interface TurnoChecklist {
  turno_id: number;
  turno_nombre: string;
  hora_inicio?: string;
  hora_fin?: string;
  items: ChecklistItem[];
}

interface LavanderiaChecklist {
  turno_id: number | null;
  turno_nombre: string | null;
  items: ChecklistItem[];
}

interface Usuario {
  id: number;
  nombres: string;
  apellidos: string;
  rol: string;
}

interface Turno {
  id: number;
  area: string;
  nombre: string;
}

interface ReporteSemanal {
  id: number;
  usuario_id: number;
  recepcionista_nombre: string;
  recepcionista_apellidos: string;
  turno_id: number;
  turno_nombre: string;
  semana_inicio: string;
  observaciones: string | null;
  admin_nombre: string;
  creado_en: string;
}

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

function lunesDeEstaSemana(): string {
  const hoy = new Date();
  const dia = hoy.getDay(); // 0=domingo
  const diff = dia === 0 ? -6 : 1 - dia;
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() + diff);
  return formatFechaLocal(lunes);
}

const hechoDe = (i: ChecklistItem) => !!i.completado;

/** ¿El turno está en curso ahora? (maneja los que cruzan la medianoche, ej. Nochero) */
function turnoEnCurso(t: { hora_inicio?: string; hora_fin?: string }, ahora = new Date()): boolean {
  if (!t.hora_inicio || !t.hora_fin) return false;
  const aMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const ini = aMin(t.hora_inicio);
  const fin = aMin(t.hora_fin);
  const now = ahora.getHours() * 60 + ahora.getMinutes();
  return ini <= fin ? now >= ini && now < fin : now >= ini || now < fin;
}

function horaCorta(s: string | null): string {
  if (!s) return '';
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

const hhmm = (h?: string) => (h ? h.slice(0, 5) : '');

// ----------------------------------------------------------------------------
// Componente principal
// ----------------------------------------------------------------------------

type Pestana = 'resumen' | 'recepcion' | 'lavanderia' | 'limpieza' | 'admin' | 'reportes';

const PESTANAS: Array<{ id: Pestana; label: string; icon: ComponentType<{ className?: string }>; ayuda: string }> = [
  {
    id: 'resumen',
    label: 'Resumen de hoy',
    icon: LayoutDashboard,
    ayuda: 'Cómo va el cumplimiento de todas las áreas hoy. Toca una tarjeta para ver y marcar sus tareas.',
  },
  {
    id: 'recepcion',
    label: 'Recepción',
    icon: ConciergeBell,
    ayuda: 'Las tareas de cada turno de recepción. Marca cada una cuando la hagas: queda guardado quién y a qué hora.',
  },
  {
    id: 'lavanderia',
    label: 'Lavandería',
    icon: Shirt,
    ayuda: 'Las tareas del turno de lavandería. Marca cada una cuando la hagas.',
  },
  {
    id: 'limpieza',
    label: 'Limpieza',
    icon: Sparkles,
    ayuda: 'Las actividades del día del personal de limpieza (además de limpiar habitaciones) y cuántas habitaciones lleva cada trabajadora hoy. Tú agregas, cambias o quitas actividades y ellas las ven en su pantalla.',
  },
  {
    id: 'admin',
    label: 'Administración',
    icon: ShieldCheck,
    ayuda: 'El cotejo diario de administración (cierre y apertura de caja, revisión de precios y supervisión).',
  },
  {
    id: 'reportes',
    label: 'Reportes semanales',
    icon: ClipboardList,
    ayuda: 'Observaciones semanales del administrador sobre el desempeño de cada recepcionista.',
  },
];

export default function RecepcionChecklistPage() {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';
  const esRecepcion = esAdmin || user?.rol === 'recepcionista' || user?.rol_secundario === 'recepcionista';
  const esLavanderia = esAdmin || user?.rol === 'lavanderia';

  const visibles = PESTANAS.filter((p) => {
    if (p.id === 'resumen' || p.id === 'admin' || p.id === 'reportes') return esAdmin;
    if (p.id === 'recepcion') return esRecepcion;
    if (p.id === 'limpieza') return esAdmin || user?.rol === 'limpieza';
    return esLavanderia;
  });
  const [pestana, setPestana] = useState<Pestana>(visibles[0]?.id ?? 'recepcion');
  const actual = PESTANAS.find((p) => p.id === pestana) ?? visibles[0];

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Checklist de actividades" description="Las tareas del día de todo el personal, por área y por turno" />

      <div className="p-4 md:p-8 space-y-4">
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          {visibles.map((p) => (
            <TabButton key={p.id} active={pestana === p.id} onClick={() => setPestana(p.id)} icon={p.icon}>
              {p.label}
            </TabButton>
          ))}
        </div>

        {actual && (
          <p className="flex items-start gap-2 text-sm text-text-secondary">
            <Info className="size-4 mt-0.5 shrink-0 text-accent" />
            {actual.ayuda}
          </p>
        )}

        {pestana === 'resumen' && <ResumenHoy onVer={setPestana} />}
        {pestana === 'recepcion' && <ChecklistRecepcion esAdmin={esAdmin} />}
        {pestana === 'lavanderia' && <ChecklistLavanderia esAdmin={esAdmin} />}
        {pestana === 'limpieza' && <ChecklistLimpieza esAdmin={esAdmin} />}
        {pestana === 'admin' && <ChecklistAdministracion />}
        {pestana === 'reportes' && <ReportesSemanales />}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap',
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {children}
    </button>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-16 text-text-secondary">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="border-danger/30 bg-danger/5">
      <CardContent className="flex items-center gap-2 py-4 text-sm text-danger">
        <AlertTriangle className="size-4 shrink-0" />
        {message}
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------------
// Una lista de tareas (tarjeta con progreso y casillas grandes)
// ----------------------------------------------------------------------------

function ListaTareas({
  titulo,
  subtitulo,
  items,
  busyId,
  onToggle,
  abierto = true,
  onAbrirCerrar,
  enCurso,
  bloqueadoSiHecho = false,
  soloLectura = false,
}: {
  titulo: string;
  subtitulo?: string;
  items: ChecklistItem[];
  busyId: number | null;
  onToggle: (item: ChecklistItem) => void;
  abierto?: boolean;
  onAbrirCerrar?: () => void;
  enCurso?: boolean;
  /** Lo ya guardado no se puede desmarcar (solo el administrador lo corrige) */
  bloqueadoSiHecho?: boolean;
  /** Turno fuera de horario: se ve pero no se marca */
  soloLectura?: boolean;
}) {
  const total = items.length;
  const hechos = items.filter(hechoDe).length;
  const completo = total > 0 && hechos === total;
  const pct = total > 0 ? (hechos / total) * 100 : 0;

  return (
    <Card className={cn('border-2', enCurso ? 'border-accent' : completo ? 'border-emerald-500' : 'border-border-color')}>
      <CardContent className="p-0">
        <button
          type="button"
          onClick={onAbrirCerrar}
          disabled={!onAbrirCerrar}
          className="w-full px-4 py-3 flex items-center gap-3 text-left"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-bold text-text-primary">{titulo}</p>
              {enCurso && <span className="px-2 py-0.5 rounded-md bg-accent text-text-inverse text-[11px] font-bold uppercase">Turno actual</span>}
              {subtitulo && <span className="text-xs text-text-muted flex items-center gap-1"><Clock className="size-3" />{subtitulo}</span>}
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-bg-elevated overflow-hidden">
              <div className={cn('h-full rounded-full transition-all', completo ? 'bg-emerald-500' : hechos > 0 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${pct}%` }} />
            </div>
          </div>
          <span
            className={cn(
              'px-3 py-1.5 rounded-lg text-sm font-extrabold tabular-nums shrink-0',
              completo ? 'bg-emerald-600 text-white' : hechos > 0 ? 'bg-amber-500 text-slate-900' : 'bg-red-600 text-white'
            )}
          >
            {hechos} / {total}
          </span>
          {onAbrirCerrar && (abierto ? <ChevronUp className="size-5 text-text-muted shrink-0" /> : <ChevronDown className="size-5 text-text-muted shrink-0" />)}
        </button>

        {abierto && (
          <div className="px-3 pb-3 space-y-2">
            {completo && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-600 text-white px-3 py-2 text-sm font-semibold">
                <PartyPopper className="size-4" />¡Listo! Todas las tareas están hechas.
              </div>
            )}
            {items.map((item) => {
              const hecho = hechoDe(item);
              return (
                <button
                  key={item.item_id}
                  type="button"
                  onClick={() => onToggle(item)}
                  disabled={busyId === item.item_id || soloLectura || (bloqueadoSiHecho && hecho)}
                  title={soloLectura ? 'Solo se marca durante su turno' : bloqueadoSiHecho && hecho ? 'Ya quedó guardado: solo la administración puede cambiarlo' : undefined}
                  className={cn(
                    'w-full flex items-center gap-3 text-left px-3 py-3 rounded-xl border-2 transition disabled:cursor-not-allowed',
                    hecho ? 'bg-emerald-600/15 border-emerald-500' : 'bg-bg-surface border-border-color hover:border-accent'
                  )}
                >
                  <span
                    className={cn(
                      'flex items-center justify-center size-8 rounded-lg shrink-0 border-2',
                      hecho ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-border-hover bg-bg-elevated'
                    )}
                  >
                    {busyId === item.item_id ? <Loader2 className="size-4 animate-spin" /> : hecho ? <Check className="size-5" /> : null}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className={cn('block text-sm font-medium leading-snug', hecho ? 'text-text-primary' : 'text-text-primary')}>{item.etiqueta}</span>
                    {hecho && item.completado_por_nombre && (
                      <span className="block text-xs text-emerald-500 font-medium mt-0.5">
                        ✓ Hecho por {item.completado_por_nombre}{item.completado_en ? ` a las ${horaCorta(item.completado_en)}` : ''}
                        {bloqueadoSiHecho && ' · 🔒 guardado'}
                      </span>
                    )}
                    {hecho && item.notas && (
                      <span className="block text-xs text-text-secondary mt-0.5">{item.notas}</span>
                    )}
                  </span>
                </button>
              );
            })}
            {items.length === 0 && <p className="text-sm text-text-muted text-center py-4">No hay tareas configuradas.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------------
// Editor de tareas (solo administrador): agregar, renombrar y quitar
// ----------------------------------------------------------------------------

function EditorTareas({ area, titulo, onCambio }: { area: 'recepcion' | 'lavanderia' | 'limpieza' | 'admin'; titulo: string; onCambio: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const { data, loading, refetch } = useApi<Array<{ id: number; etiqueta: string }>>(
    () => api.get(`/checklist-items/${area}`),
    { immediate: abierto, deps: [abierto] }
  );
  const [nueva, setNueva] = useState('');
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [texto, setTexto] = useState('');
  const [busy, setBusy] = useState(false);

  async function ejecutar(fn: () => Promise<unknown>, mensaje: string) {
    setBusy(true);
    try {
      await fn();
      toast.success(mensaje);
      await refetch();
      onCambio();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo guardar el cambio'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-dashed border-border-hover p-3">
      <button type="button" onClick={() => setAbierto((v) => !v)} className="w-full flex items-center justify-between text-sm font-semibold text-accent">
        <span className="flex items-center gap-2"><Pencil className="size-4" />Editar las tareas de {titulo}</span>
        {abierto ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
      </button>

      {abierto && (
        <div className="mt-3 space-y-2">
          {loading && <Loading />}
          {(data ?? []).map((t) => (
            <div key={t.id} className="flex items-center gap-2">
              {editandoId === t.id ? (
                <>
                  <Input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={150} className="flex-1" />
                  <Button size="sm" isLoading={busy} onClick={() => ejecutar(async () => { await api.put(`/checklist-items/${area}/${t.id}`, { etiqueta: texto }); setEditandoId(null); }, 'Tarea actualizada')}>
                    Guardar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditandoId(null)}>Cancelar</Button>
                </>
              ) : (
                <>
                  <p className="flex-1 text-sm text-text-primary rounded-lg bg-bg-elevated px-3 py-2">{t.etiqueta}</p>
                  <button type="button" onClick={() => { setEditandoId(t.id); setTexto(t.etiqueta); }} className="p-2 rounded-md text-text-muted hover:text-accent hover:bg-bg-elevated" title="Cambiar el texto">
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => { if ((await confirmar(`¿Quitar la tarea "${t.etiqueta}"? Dejará de aparecer en el checklist.`))) ejecutar(() => api.delete(`/checklist-items/${area}/${t.id}`), 'Tarea quitada'); }}
                    className="p-2 rounded-md text-text-muted hover:text-danger hover:bg-bg-elevated"
                    title="Quitar la tarea"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </>
              )}
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <Input
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && nueva.trim().length >= 3) ejecutar(async () => { await api.post(`/checklist-items/${area}`, { etiqueta: nueva }); setNueva(''); }, 'Tarea agregada'); }}
              placeholder="Escribe una tarea nueva (ej. Revisar el stock de papel higiénico)"
              maxLength={150}
              className="flex-1"
            />
            <Button isLoading={busy} disabled={nueva.trim().length < 3} onClick={() => ejecutar(async () => { await api.post(`/checklist-items/${area}`, { etiqueta: nueva }); setNueva(''); }, 'Tarea agregada')}>
              <Plus className="size-4" />Agregar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Recepción (por turno)
// ----------------------------------------------------------------------------

function ChecklistRecepcion({ esAdmin }: { esAdmin: boolean }) {
  const { data, loading, error, refetch } = useApi(() => api.get<TurnoChecklist[]>('/recepcion/checklist/hoy'));
  const [busyId, setBusyId] = useState<number | null>(null);
  const [cerrados, setCerrados] = useState<Record<number, boolean>>({});
  const [abiertos, setAbiertos] = useState<Record<number, boolean>>({});

  const [inventario, setInventario] = useState<{ turnoId: number; item: ChecklistItem } | null>(null);

  async function marcar(turnoId: number, item: ChecklistItem, notas?: string) {
    if (!esAdmin && hechoDe(item)) { toast.info('Ya quedó guardado. Si hay un error, avisa a la administración.'); return; }
    // El inventario pide las cantidades en un formulario (no es un simple check)
    if (item.clave === 'inventario_papel_jabon_toalla' && !hechoDe(item) && notas === undefined) { setInventario({ turnoId, item }); return; }
    setBusyId(item.item_id);
    try {
      await api.post('/recepcion/checklist/marcar', { turno_id: turnoId, item_id: item.item_id, completado: !hechoDe(item), notas: notas ?? null });
      setInventario(null);
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar el checklist'));
    } finally {
      setBusyId(null);
    }
  }

  const turnos = data ?? [];
  const actual = useMemo(() => turnos.find((t) => turnoEnCurso(t)), [turnos]);

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-3 max-w-3xl">
      {turnos.map((t) => {
        const esActual = actual?.turno_id === t.turno_id;
        // El turno en curso va abierto; los demás, cerrados salvo que se abran a mano
        const abierto = abiertos[t.turno_id] ?? (esActual && !cerrados[t.turno_id]);
        return (
          <ListaTareas
            key={t.turno_id}
            titulo={`Turno ${t.turno_nombre}`}
            subtitulo={t.hora_inicio ? `${hhmm(t.hora_inicio)} a ${hhmm(t.hora_fin)}${!esAdmin && !esActual ? ' · fuera de tu turno (solo lectura)' : ''}` : undefined}
            enCurso={esActual}
            items={t.items}
            busyId={busyId}
            bloqueadoSiHecho={!esAdmin}
            soloLectura={!esAdmin && !esActual}
            onToggle={(item) => marcar(t.turno_id, item)}
            abierto={abierto}
            onAbrirCerrar={() => {
              setAbiertos((p) => ({ ...p, [t.turno_id]: !abierto }));
              if (esActual) setCerrados((p) => ({ ...p, [t.turno_id]: abierto }));
            }}
          />
        );
      })}
      {turnos.length === 0 && (
        <Card><CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <AlertTriangle className="size-5 text-warning" />
          <p className="text-sm text-text-secondary">No hay turnos de recepción configurados.</p>
        </CardContent></Card>
      )}
      {esAdmin && <EditorTareas area="recepcion" titulo="recepción (valen para todos los turnos)" onCambio={() => refetch()} />}
      <InventarioModal
        item={inventario?.item ?? null}
        busy={busyId !== null}
        onClose={() => setInventario(null)}
        onGuardar={(texto) => inventario && marcar(inventario.turnoId, inventario.item, texto)}
      />
    </div>
  );
}

/** Formulario del inventario de papel, jabón y toalla: se guarda una sola vez */
function InventarioModal({ item, busy, onClose, onGuardar }: { item: ChecklistItem | null; busy: boolean; onClose: () => void; onGuardar: (texto: string) => void }) {
  const CAMPOS = [
    { id: 'papel', etiqueta: 'Papel higiénico', unidad: 'rollos' },
    { id: 'jabon', etiqueta: 'Jabón', unidad: 'unidades' },
    { id: 'toalla', etiqueta: 'Toallas', unidad: 'unidades' },
  ];
  const [valores, setValores] = useState<Record<string, string>>({});
  if (!item) return null;
  const completo = CAMPOS.every((c) => valores[c.id] !== undefined && valores[c.id] !== '' && Number(valores[c.id]) >= 0);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <Card className="w-full max-w-md" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
        <CardContent className="p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-text-primary">Inventario de papel, jabón y toalla</h3>
            <p className="text-sm text-text-secondary mt-0.5">Cuenta lo que hay ahora y anótalo. <strong>Al guardar queda registrado y ya no se puede cambiar.</strong></p>
          </div>
          {CAMPOS.map((c) => (
            <div key={c.id} className="flex items-center gap-3">
              <Label htmlFor={`inv-${c.id}`} className="w-36 font-semibold text-text-primary">{c.etiqueta}</Label>
              <Input id={`inv-${c.id}`} type="number" min={0} step={1} inputMode="numeric" value={valores[c.id] ?? ''}
                onChange={(e) => setValores((p) => ({ ...p, [c.id]: e.target.value }))} className="h-12 w-28 text-center text-xl font-bold" placeholder="0" />
              <span className="text-sm text-text-muted">{c.unidad}</span>
            </div>
          ))}
          <div className="flex gap-2 pt-1">
            <Button variant="outline" onClick={onClose} disabled={busy} className="flex-1">Cancelar</Button>
            <Button
              size="lg"
              className="flex-1"
              disabled={!completo}
              isLoading={busy}
              onClick={() => onGuardar(CAMPOS.map((c) => `${c.etiqueta}: ${Number(valores[c.id])} ${c.unidad}`).join(' · '))}
            >
              Guardar inventario
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Lavandería
// ----------------------------------------------------------------------------

function ChecklistLavanderia({ esAdmin }: { esAdmin: boolean }) {
  const { data, loading, error, refetch } = useApi(() => api.get<LavanderiaChecklist>('/lavanderia-checklist/hoy'));
  const [busyId, setBusyId] = useState<number | null>(null);

  async function marcar(item: ChecklistItem) {
    if (!data?.turno_id) return;
    setBusyId(item.item_id);
    try {
      await api.post('/lavanderia-checklist/marcar', { turno_id: data.turno_id, item_id: item.item_id, completado: !hechoDe(item) });
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar el checklist'));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-3 max-w-3xl">
      <ListaTareas titulo={`Turno ${data?.turno_nombre ?? 'de lavandería'}`} items={data?.items ?? []} busyId={busyId} onToggle={marcar} />
      {esAdmin && <EditorTareas area="lavanderia" titulo="lavandería" onCambio={() => refetch()} />}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Limpieza: actividades del día + productividad (habitaciones limpiadas hoy)
// ----------------------------------------------------------------------------

interface LimpiezaHoy {
  fecha: string;
  items: ChecklistItem[];
  productividad: {
    habitaciones_limpiadas: number;
    por_limpiar: number;
    por_validar: number;
    por_persona: Array<{ usuario_id: number; nombre: string; limpiadas: number; primera: string | null; ultima: string | null }>;
  };
}

function ProductividadLimpieza({ p }: { p: LimpiezaHoy['productividad'] }) {
  const max = Math.max(1, ...p.por_persona.map((x) => x.limpiadas));
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm font-bold text-text-primary">Productividad de hoy</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[
            { n: p.habitaciones_limpiadas, texto: 'limpiadas hoy', e: p.habitaciones_limpiadas > 0 ? ESTADOS.verde : ESTADOS.gris },
            { n: p.por_limpiar, texto: 'por limpiar', e: p.por_limpiar === 0 ? ESTADOS.verde : ESTADOS.naranja },
            { n: p.por_validar, texto: 'esperan validación', e: p.por_validar === 0 ? ESTADOS.verde : ESTADOS.amarillo },
          ].map((c) => (
            <div key={c.texto} className="rounded-2xl p-3" style={{ background: c.e.fondo, color: c.e.texto }}>
              <c.e.Cara className="mx-auto size-6 opacity-80" aria-hidden="true" />
              <p className="text-3xl font-extrabold tabular-nums leading-tight">{c.n}</p>
              <p className="text-xs font-medium opacity-85">{c.texto}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2">
          {p.por_persona.map((x) => (
            <div key={x.usuario_id} className="flex items-center gap-3">
              <p className="w-32 shrink-0 truncate text-sm font-medium text-text-primary" title={x.nombre}>{x.nombre.replace(/\(pendiente\)/i, '').trim()}</p>
              <div className="flex-1 h-3 rounded-full bg-bg-elevated overflow-hidden"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(x.limpiadas / max) * 100}%` }} /></div>
              <span className="w-24 text-right text-sm font-bold tabular-nums text-text-primary">{x.limpiadas} hab.</span>
              <span className="hidden sm:block w-28 text-right text-xs text-text-muted">{horaCorta(x.primera)}{x.ultima && x.ultima !== x.primera ? ` – ${horaCorta(x.ultima)}` : ''}</span>
            </div>
          ))}
          {p.por_persona.length === 0 && <p className="text-sm text-text-muted">Todavía nadie registró habitaciones limpias hoy.</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function ChecklistLimpieza({ esAdmin, soloLista = false }: { esAdmin: boolean; soloLista?: boolean }) {
  const { data, loading, error, refetch } = useApi(() => api.get<LimpiezaHoy>('/limpieza-checklist/hoy'));
  const [busyId, setBusyId] = useState<number | null>(null);

  async function marcar(item: ChecklistItem) {
    setBusyId(item.item_id);
    try {
      await api.post('/limpieza-checklist/marcar', { item_id: item.item_id, completado: !hechoDe(item) });
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar la actividad'));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-3 max-w-3xl">
      <ListaTareas titulo="Actividades del día · Limpieza" items={data?.items ?? []} busyId={busyId} onToggle={marcar} />
      {!soloLista && data && <ProductividadLimpieza p={data.productividad} />}
      {esAdmin && !soloLista && <EditorTareas area="limpieza" titulo="limpieza (el personal las ve en su pantalla)" onCambio={() => refetch()} />}
    </div>
  );
}

// ----------------------------------------------------------------------------
// Administración (cotejo del administrador)
// ----------------------------------------------------------------------------

function ChecklistAdministracion() {
  const { data, loading, error, refetch } = useApi(() => api.get<ChecklistItem[]>('/calendario/checklist-admin/hoy'));
  const [busyId, setBusyId] = useState<number | null>(null);

  async function marcar(item: ChecklistItem) {
    setBusyId(item.item_id);
    try {
      await api.post('/calendario/checklist-admin/marcar', { item_id: item.item_id, completado: !hechoDe(item) });
      await refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar el checklist'));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="space-y-3 max-w-3xl">
      <ListaTareas titulo="Mi cotejo de hoy (administración)" items={data ?? []} busyId={busyId} onToggle={marcar} />
      <EditorTareas area="admin" titulo="administración" onCambio={() => refetch()} />
    </div>
  );
}

// ----------------------------------------------------------------------------
// Resumen de hoy (administrador): cumplimiento de todas las áreas
// ----------------------------------------------------------------------------

// Estado de avance: ROJO sin empezar · NARANJA en proceso · AMARILLO casi listo · VERDE completo.
// Cada estado lleva su carita para reconocerlo de un vistazo (los colores son pastel con texto oscuro: se leen igual en modo claro y oscuro).
type EstadoAvance = {
  clave: 'rojo' | 'naranja' | 'amarillo' | 'verde' | 'gris';
  etiqueta: string;
  Cara: LucideIcon;
  fondo: string; circulo: string; texto: string; barra: string; riel: string; mancha: string;
};

const ESTADOS: Record<EstadoAvance['clave'], EstadoAvance> = {
  rojo:     { clave: 'rojo',     etiqueta: 'Sin empezar',  Cara: Frown, fondo: '#FDD9D7', circulo: '#D92D20', texto: '#7A1B14', barra: '#D92D20', riel: '#F6B4AF', mancha: '#F9BDB8' },
  naranja:  { clave: 'naranja',  etiqueta: 'En proceso',   Cara: Meh,   fondo: '#FFE3C4', circulo: '#E8710A', texto: '#6E3305', barra: '#F08A1C', riel: '#F8C998', mancha: '#FBCF9F' },
  amarillo: { clave: 'amarillo', etiqueta: 'Casi listo',   Cara: Smile, fondo: '#FFF3BD', circulo: '#C99700', texto: '#5A4300', barra: '#E3B50B', riel: '#F2DE86', mancha: '#F6E48F' },
  verde:    { clave: 'verde',    etiqueta: '¡Completo!',   Cara: Laugh, fondo: '#D3F0DC', circulo: '#16A34A', texto: '#0F4A26', barra: '#1FA855', riel: '#A8DDBB', mancha: '#B7E5C6' },
  gris:     { clave: 'gris',     etiqueta: 'Sin tareas',   Cara: Meh,   fondo: '#E8EAEE', circulo: '#6B7280', texto: '#374151', barra: '#9CA3AF', riel: '#CDD1D8', mancha: '#D5D8DE' },
};

function estadoAvance(hechas: number, total: number): EstadoAvance {
  if (total <= 0) return ESTADOS.gris;
  if (hechas >= total) return ESTADOS.verde;
  if (hechas <= 0) return ESTADOS.rojo;
  return hechas / total < 0.5 ? ESTADOS.naranja : ESTADOS.amarillo;
}

function LeyendaEstados() {
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Qué significa cada color">
      {(['rojo', 'naranja', 'amarillo', 'verde'] as const).map((k) => {
        const e = ESTADOS[k];
        return (
          <li key={k} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium" style={{ background: e.fondo, color: e.texto }}>
            <e.Cara className="size-4" /> {e.etiqueta}
          </li>
        );
      })}
    </ul>
  );
}

function TarjetaResumen({
  titulo, icono: Icono, hechas, total, detalle, onVer,
}: {
  titulo: string; icono: ComponentType<{ className?: string }>; hechas: number; total: number; detalle?: string; onVer: () => void;
}) {
  const e = estadoAvance(hechas, total);
  const pct = total > 0 ? Math.round((hechas / total) * 100) : 0;
  return (
    <button
      type="button"
      onClick={onVer}
      className="group relative overflow-hidden rounded-2xl p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2"
      style={{ background: e.fondo, color: e.texto }}
      aria-label={`${titulo}: ${hechas} de ${total} tareas. ${e.etiqueta}. Toca para ver`}
    >
      {/* mancha decorativa de la esquina */}
      <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 size-28 rounded-full opacity-70" style={{ background: e.mancha }} />

      <div className="relative flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full text-white" style={{ background: e.circulo }}><Icono className="size-5" /></span>
          <p className="line-clamp-2 font-bold leading-tight">{titulo}</p>
        </div>
        <e.Cara className="size-9 shrink-0" aria-hidden="true" />
      </div>

      <div className="relative mt-3 flex items-end justify-between gap-2">
        <p className="text-4xl font-extrabold tabular-nums leading-none">{hechas}<span className="text-xl font-bold opacity-70"> / {total}</span></p>
        <span className="rounded-full px-2.5 py-1 text-xs font-bold text-white" style={{ background: e.circulo }}>{e.etiqueta}</span>
      </div>

      <div className="relative mt-3 h-2.5 overflow-hidden rounded-full" style={{ background: e.riel }}>
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: e.barra }} />
      </div>
      <p className="relative mt-2 text-xs opacity-80">{detalle ?? (e.clave === 'verde' ? '¡Todo hecho, buen trabajo!' : 'tareas hechas hoy')} · Toca para ver</p>
    </button>
  );
}

function ResumenHoy({ onVer }: { onVer: (p: Pestana) => void }) {
  const rec = useApi(() => api.get<TurnoChecklist[]>('/recepcion/checklist/hoy'));
  const lav = useApi(() => api.get<LavanderiaChecklist>('/lavanderia-checklist/hoy'));
  const adm = useApi(() => api.get<ChecklistItem[]>('/calendario/checklist-admin/hoy'));
  const lim = useApi(() => api.get<LimpiezaHoy>('/limpieza-checklist/hoy'));

  if (rec.loading || lav.loading || adm.loading || lim.loading) return <Loading />;

  const turnos = rec.data ?? [];
  const actual = turnos.find((t) => turnoEnCurso(t));
  const cuenta = (items: ChecklistItem[]) => ({ hechas: items.filter(hechoDe).length, total: items.length });

  const r = actual ? cuenta(actual.items) : { hechas: 0, total: 0 };
  const l = cuenta(lav.data?.items ?? []);
  const a = cuenta(adm.data ?? []);
  const li = cuenta(lim.data?.items ?? []);

  return (
    <div className="space-y-4">
      <LeyendaEstados />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <TarjetaResumen titulo={actual ? `Recepción · turno ${actual.turno_nombre}` : 'Recepción'} icono={ConciergeBell} hechas={r.hechas} total={r.total} onVer={() => onVer('recepcion')}
          detalle={actual ? undefined : 'ahora no hay turno en curso'} />
        <TarjetaResumen titulo="Lavandería" icono={Shirt} hechas={l.hechas} total={l.total} onVer={() => onVer('lavanderia')} />
        <TarjetaResumen titulo="Limpieza" icono={Sparkles} hechas={li.hechas} total={li.total} onVer={() => onVer('limpieza')}
          detalle={`${lim.data?.productividad.habitaciones_limpiadas ?? 0} habitaciones limpiadas hoy`} />
        <TarjetaResumen titulo="Administración" icono={ShieldCheck} hechas={a.hechas} total={a.total} onVer={() => onVer('admin')} />
      </div>

      {lim.data && <ProductividadLimpieza p={lim.data.productividad} />}

      <Card>
        <CardContent className="p-4">
          <p className="text-sm font-bold text-text-primary mb-3">Recepción: todos los turnos de hoy</p>
          <div className="space-y-2">
            {turnos.map((t) => {
              const c = cuenta(t.items);
              const e = estadoAvance(c.hechas, c.total);
              return (
                <div key={t.turno_id} className="flex items-center gap-3">
                  <e.Cara className="size-6 shrink-0" style={{ color: e.circulo }} aria-label={e.etiqueta} />
                  <p className="w-24 text-sm text-text-primary font-medium shrink-0">{t.turno_nombre}</p>
                  <div className="flex-1 h-3 rounded-full overflow-hidden" style={{ background: e.riel }}>
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${c.total ? (c.hechas / c.total) * 100 : 0}%`, background: e.barra }} />
                  </div>
                  <span className="text-sm font-bold tabular-nums w-12 text-right text-text-primary">{c.hechas}/{c.total}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// TAB 2 — Reportes semanales (solo admin)
// ----------------------------------------------------------------------------

function ReportesSemanales() {
  const [semana, setSemana] = useState(lunesDeEstaSemana());
  const { data: reportes, loading, error, refetch } = useApi(
    () => api.get<ReporteSemanal[]>(`/recepcion/reportes-semanales?semana=${semana}`),
    { immediate: true, deps: [semana] }
  );
  const { data: turnos } = useApi(() => api.get<Turno[]>('/personal/turnos'));
  const { data: usuarios } = useApi(() => api.get<Usuario[]>('/personal?rol=recepcionista'));
  const [modalNuevo, setModalNuevo] = useState(false);
  const [busyDelete, setBusyDelete] = useState<number | null>(null);
  const [busyNuevo, setBusyNuevo] = useState(false);

  const turnosRecepcion = (turnos ?? []).filter((t) => t.area === 'recepcion');

  async function eliminar(id: number) {
    setBusyDelete(id);
    try {
      await api.delete(`/recepcion/reportes-semanales/${id}`);
      toast.success('Reporte eliminado');
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo eliminar'));
    } finally {
      setBusyDelete(null);
    }
  }

  async function crear(payload: { usuario_id: number; turno_id: number; observaciones: string }) {
    setBusyNuevo(true);
    try {
      await api.post('/recepcion/reportes-semanales', {
        ...payload,
        semana_inicio: semana,
      });
      toast.success('Reporte guardado');
      setModalNuevo(false);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo guardar el reporte'));
    } finally {
      setBusyNuevo(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="semana-selector" className="mb-0">
            Semana (lunes)
          </Label>
          <input
            id="semana-selector"
            type="date"
            value={semana}
            onChange={(e) => setSemana(e.target.value)}
            className="h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
          />
        </div>
        <Button
          size="sm"
          onClick={() => setModalNuevo(true)}
          disabled={!usuarios || usuarios.length === 0 || !turnosRecepcion.length}
        >
          Nuevo reporte
        </Button>
      </div>

      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {(reportes ?? []).map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary">
                    {r.recepcionista_nombre} {r.recepcionista_apellidos}{' '}
                    <span className="text-text-muted font-normal">— {r.turno_nombre}</span>
                  </p>
                  {r.observaciones && (
                    <p className="text-sm text-text-secondary mt-1 whitespace-pre-wrap">{r.observaciones}</p>
                  )}
                  <p className="text-xs text-text-muted mt-1">Registrado por {r.admin_nombre}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => eliminar(r.id)}
                  isLoading={busyDelete === r.id}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))}

          {(reportes ?? []).length === 0 && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                <ClipboardList className="size-5 text-text-muted" />
                <p className="text-sm text-text-secondary">
                  No hay reportes para la semana del {semana}.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {modalNuevo && usuarios && turnosRecepcion.length > 0 && (
        <ModalNuevoReporte
          usuarios={usuarios}
          turnos={turnosRecepcion}
          busy={busyNuevo}
          onCancel={() => setModalNuevo(false)}
          onConfirm={crear}
        />
      )}
    </div>
  );
}

function ModalNuevoReporte({
  usuarios,
  turnos,
  busy,
  onCancel,
  onConfirm,
}: {
  usuarios: Usuario[];
  turnos: Turno[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (payload: { usuario_id: number; turno_id: number; observaciones: string }) => void;
}) {
  const [usuarioId, setUsuarioId] = useState<number>(usuarios[0]?.id ?? 0);
  const [turnoId, setTurnoId] = useState<number>(turnos[0]?.id ?? 0);
  const [observaciones, setObservaciones] = useState('');

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-4">Nuevo reporte semanal</h3>

          <div className="grid gap-3 mb-4">
            <div>
              <Label htmlFor="recepcionista">Recepcionista</Label>
              <select
                id="recepcionista"
                value={usuarioId}
                onChange={(e) => setUsuarioId(Number(e.target.value))}
                className="mt-1 w-full h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
              >
                {usuarios.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nombres} {u.apellidos}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="turno-reporte">Turno evaluado</Label>
              <select
                id="turno-reporte"
                value={turnoId}
                onChange={(e) => setTurnoId(Number(e.target.value))}
                className="mt-1 w-full h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
              >
                {turnos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="observaciones">Observaciones</Label>
              <textarea
                id="observaciones"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                rows={5}
                placeholder="Comentarios sobre el desempeño de esta semana..."
                className="mt-1 w-full px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary resize-none"
              />
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button
              isLoading={busy}
              onClick={() => onConfirm({ usuario_id: usuarioId, turno_id: turnoId, observaciones })}
            >
              Guardar reporte
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
