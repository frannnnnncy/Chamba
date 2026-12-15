import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Clock,
  CheckCircle2,
  PlayCircle,
  XCircle,
  AlertTriangle,
  Loader2,
  History,
  ListChecks,
  SlidersHorizontal,
  BedDouble,
  User,
  type LucideIcon,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/dialogs/Modal';
import { AsignarHabitaciones } from '../components/limpieza/AsignarHabitaciones';
import { TituloSeccion } from '../components/dashboard/TituloSeccion';
import { cn } from '../lib/cn';
import ConfiguracionLimpiezaPage from './ConfiguracionLimpieza';
import { ChecklistLimpieza } from './RecepcionChecklist';
import type { LimpiezaRegistro, Rol } from '../types';
import { usePolling } from '../hooks/usePolling';

// Mismos colores que el mapa de habitaciones: fucsia = por limpiar, cian = limpiando,
// violeta = por validar, verde = lista, rojo = rechazada. Siempre con ícono y texto.
const ESTADOS_LIMPIEZA: Record<string, { label: string; icon: LucideIcon; caja: string; pastilla: string; icono: string }> = {
  pendiente: { label: 'Por limpiar', icon: Sparkles, caja: 'bg-fuchsia-500/10 border-fuchsia-500/25', pastilla: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300', icono: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300' },
  en_progreso: { label: 'En progreso', icon: Clock, caja: 'bg-cyan-500/10 border-cyan-500/25', pastilla: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300', icono: 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300' },
  completada_por_limpieza: { label: 'Esperando validación', icon: AlertTriangle, caja: 'bg-violet-500/10 border-violet-500/25', pastilla: 'bg-violet-500/15 text-violet-700 dark:text-violet-300', icono: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  validada_por_recepcion: { label: 'Validada', icon: CheckCircle2, caja: 'bg-emerald-500/10 border-emerald-500/25', pastilla: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', icono: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  rechazada: { label: 'Rechazada', icon: XCircle, caja: 'bg-red-500/10 border-red-500/25', pastilla: 'bg-red-500/15 text-red-700 dark:text-red-300', icono: 'bg-red-500/15 text-red-700 dark:text-red-300' },
};
const ESTILO_DEFECTO = { label: '', icon: Sparkles, caja: 'bg-bg-elevated border-border-color', pastilla: 'bg-slate-500/15 text-slate-700 dark:text-slate-300', icono: 'bg-slate-500/15 text-slate-700 dark:text-slate-300' };

type TabLimpieza = 'habitaciones' | 'actividades' | 'configuracion';

export default function LimpiezaPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  if (!user) return null;
  const esAdmin = user.rol === 'admin';
  const esLimpieza = user.rol === 'limpieza' || user.rol_secundario === 'limpieza';
  const pedida = params.get('tab');
  const tab: TabLimpieza = esAdmin && (pedida === 'actividades' || pedida === 'configuracion') ? pedida : 'habitaciones';

  const TABS: Array<{ id: TabLimpieza; label: string; icon: typeof BedDouble; ayuda: string }> = [
    { id: 'habitaciones', label: 'Habitaciones', icon: BedDouble, ayuda: 'Asigna las habitaciones del turno, valida lo que ya limpiaron y mira lo que falta.' },
    { id: 'actividades', label: 'Actividades y productividad', icon: ListChecks, ayuda: 'Las actividades del día del personal de limpieza (tú las agregas) y cuántas habitaciones lleva cada una.' },
    { id: 'configuracion', label: 'Configuración', icon: SlidersHorizontal, ayuda: 'Cuántas habitaciones debe limpiar cada turno, la temporada alta y las observaciones rápidas.' },
  ];

  return (
    <>
      <Header
        title="Limpieza"
        description={esLimpieza ? 'Habitaciones que necesitan tu atención' : 'Flujo de limpieza, actividades y configuración'}
        actions={
          esAdmin ? (
            <Link
              to="/reportes-personal"
              title="Abre Reportes de Personal para ver quién limpió cada habitación y cuánto tardó"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-accent/50 bg-accent/10 text-accent text-sm font-semibold hover:bg-accent hover:text-text-inverse transition"
            >
              <History className="size-4" />
              <span className="flex flex-col leading-tight text-left">
                <span>Ver historial de limpieza</span>
                <span className="text-[11px] font-normal opacity-80">en Reportes de Personal</span>
              </span>
            </Link>
          ) : undefined
        }
      />
      {esAdmin && (
        <div className="px-4 md:px-8 pt-4 space-y-2">
          <div className="inline-flex max-w-full gap-1 p-1 rounded-xl bg-bg-elevated border border-border-color overflow-x-auto" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setParams(t.id === 'habitaciones' ? {} : { tab: t.id })}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition whitespace-nowrap',
                  tab === t.id ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary'
                )}
              >
                <t.icon className="size-4" />
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-sm text-text-secondary">{TABS.find((t) => t.id === tab)?.ayuda}</p>
        </div>
      )}
      {tab === 'habitaciones' && <LimpiezaOperativa />}
      {tab === 'actividades' && <div className="p-4 md:p-8"><ChecklistLimpieza esAdmin /></div>}
      {tab === 'configuracion' && <ConfiguracionLimpiezaPage embedded />}
    </>
  );
}

function LimpiezaOperativa() {
  const { user } = useAuth();
  const { on } = useSocket();

  const { data, loading, error, refetch } = useApi<LimpiezaRegistro[]>(() =>
    api.get('/limpieza/pendientes?_t=' + Date.now())
  );

  // Respaldo cada 20 segundos (lo inmediato llega por tiempo real); no consulta con la pestaña oculta
  usePolling(refetch, 20000);

  // Suscribirse a eventos de tiempo real
  useEffect(() => {
    const off1 = on('limpieza:cambio', () => refetch());
    const off2 = on('limpieza:lista_para_validar', () => refetch());
    const off3 = on('limpieza:validada', () => refetch());
    const off4 = on('limpieza:rechazada', (data: any) => {
      refetch();
      if (user?.rol === 'limpieza' || user?.rol_secundario === 'limpieza') {
        toast.error(
          `Habitación ${data?.habitacion_numero ?? ''} rechazada · ${data?.motivo ?? 'Revisa los detalles'}`,
          { duration: 8000 }
        );
      }
    });
    const off5 = on('limpieza:nueva_pendiente', () => refetch());
    const off6 = on('habitacion:disponible', () => refetch());
    return () => { off1(); off2(); off3(); off4(); off5(); off6(); };
  }, [on, refetch, user]);

  const [modalRechazar, setModalRechazar] = useState<LimpiezaRegistro | null>(null);
  const [filtro, setFiltro] = useState<string>('todas');

  const todos = data ?? [];
  const conteo = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of todos) c[r.estado] = (c[r.estado] ?? 0) + 1;
    return c;
  }, [todos]);

  if (!user) return null;

  const registros = filtro === 'todas' ? todos : todos.filter((r) => r.estado === filtro);
  const porValidar = todos.filter((r) => r.estado === 'completada_por_limpieza');
  const muestraBanner = (user.rol === 'recepcionista' || user.rol === 'admin') && porValidar.length > 0;

  return (
    <>
      <div className="flex-1 p-4 md:p-8 space-y-4">
        {(user.rol === 'admin' || user.rol === 'recepcionista') && <AsignarHabitaciones />}

        {/* Contadores por estado: también sirven de filtro */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3" role="group" aria-label="Filtrar por estado de limpieza">
          <ContadorLimpieza activo={filtro === 'todas'} onClick={() => setFiltro('todas')} etiqueta="Todas" valor={todos.length} icono={Sparkles} caja="bg-accent/10 border-accent/25" iconoClase="bg-accent/15 text-accent" />
          {(['pendiente', 'en_progreso', 'completada_por_limpieza', 'rechazada'] as const).map((e) => (
            <ContadorLimpieza
              key={e}
              activo={filtro === e}
              onClick={() => setFiltro(e)}
              etiqueta={ESTADOS_LIMPIEZA[e].label}
              valor={conteo[e] ?? 0}
              icono={ESTADOS_LIMPIEZA[e].icon}
              caja={ESTADOS_LIMPIEZA[e].caja}
              iconoClase={ESTADOS_LIMPIEZA[e].icono}
            />
          ))}
        </div>

        {muestraBanner && (
          <div className="bg-violet-500/10 border border-violet-500/30 rounded-2xl p-4 flex items-center gap-4">
            <span className="size-11 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0"><AlertTriangle className="size-5" aria-hidden /></span>
            <div>
              <p className="text-text-primary font-medium">{porValidar.length} habitación(es) lista(s) para validar</p>
              <p className="text-sm text-text-secondary">Revisa cada una y valida o rechaza la limpieza.</p>
            </div>
          </div>
        )}

        {loading && <div className="flex items-center justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>}
        {error && <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">Error: {error}</div>}

        {!loading && !error && todos.length > 0 && registros.length === 0 && (
          <p className="text-sm text-text-muted text-center py-8">No hay habitaciones con ese estado.</p>
        )}

        {!loading && !error && todos.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center">
              <div className="size-16 rounded-full bg-success/10 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="size-8 text-success" />
              </div>
              <p className="text-text-primary font-medium text-lg">¡Todo está limpio!</p>
              <p className="text-sm text-text-secondary mt-1">No hay habitaciones pendientes en este momento.</p>
            </CardContent>
          </Card>
        )}

        {!loading && registros.length > 0 && (
          <div className="space-y-3">
            <TituloSeccion>{filtro === 'todas' ? 'Habitaciones por atender' : ESTADOS_LIMPIEZA[filtro]?.label ?? 'Habitaciones'}</TituloSeccion>
            <div className="grid gap-3 xl:grid-cols-2">
            {registros.map((r) => (
              <RegistroCard
                key={r.id}
                registro={r}
                userRol={user.rol}
                userRolSecundario={user.rol_secundario ?? null}
                userId={user.id}
                onActionDone={refetch}
                onRechazar={() => setModalRechazar(r)}
              />
            ))}
            </div>
          </div>
        )}
      </div>

      <ModalRechazar
        registro={modalRechazar}
        onClose={() => setModalRechazar(null)}
        onDone={() => { setModalRechazar(null); refetch(); }}
      />
    </>
  );
}

// ============================================================================
// RegistroCard
// ============================================================================
interface RegistroCardProps {
  registro: LimpiezaRegistro;
  userRol: Rol;
  userRolSecundario: Rol | null;
  userId: number;
  onActionDone: () => void;
  onRechazar: () => void;
}

function RegistroCard({ registro, userRol, userRolSecundario, userId, onActionDone, onRechazar }: RegistroCardProps) {
  const [busy, setBusy] = useState(false);
  const meta = ESTADOS_LIMPIEZA[registro.estado] ?? { ...ESTILO_DEFECTO, label: registro.estado };
  const Icon = meta.icon;

  const esLimpieza = userRol === 'limpieza' || userRol === 'admin' || userRolSecundario === 'limpieza';

  const puedeTomar = registro.estado === 'pendiente' && esLimpieza;
  const puedeCompletar = registro.estado === 'en_progreso' && esLimpieza &&
    (registro.empleado_limpieza_id === userId || userRol === 'admin');
  const puedeValidar = registro.estado === 'completada_por_limpieza' &&
    (userRol === 'recepcionista' || userRol === 'admin');

  const handleTomar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/tomar`, { turno: 'mañana' });
      toast.success(`Has tomado la habitación ${registro.habitacion_numero}`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const handleCompletar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/completar`, {});
      toast.success(`Habitación ${registro.habitacion_numero} marcada como limpia`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const handleValidar = async () => {
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/validar`, {});
      toast.success(`Habitación ${registro.habitacion_numero} validada y disponible`);
      onActionDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn('rounded-2xl border p-4 flex items-center gap-4 flex-wrap transition hover:shadow-md', meta.caja)}>
        <div className="size-16 rounded-xl bg-bg-surface border border-border-color flex flex-col items-center justify-center shrink-0">
          <span className="text-2xl font-bold leading-none text-text-primary">{registro.habitacion_numero}</span>
          <span className="text-[9px] uppercase tracking-wide text-text-muted mt-1">Piso {registro.habitacion_piso}</span>
        </div>
        <div className="flex-1 min-w-[10rem]">
          <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold', meta.pastilla)}>
            <Icon className="size-3.5" aria-hidden />
            {meta.label}
          </span>
          {registro.empleado_nombre && (
            <p className="text-xs text-text-secondary mt-2 flex items-center gap-1.5">
              <User className="size-3.5 shrink-0" aria-hidden />
              {registro.empleado_nombre}
              {registro.duracion_minutos !== null && registro.duracion_minutos > 0 && (
                <span> · {registro.duracion_minutos} min</span>
              )}
            </p>
          )}
          {registro.notas_limpieza && (
            <p className="text-xs text-text-secondary mt-1 italic">"{registro.notas_limpieza}"</p>
          )}
          {registro.estado === 'rechazada' && (registro as any).motivo_rechazo && (
            <p className="text-xs text-red-700 dark:text-red-300 mt-1 flex items-center gap-1">
              <XCircle className="size-3 shrink-0" aria-hidden />
              Motivo: {(registro as any).motivo_rechazo}
            </p>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          {puedeTomar && (
            <Button onClick={handleTomar} isLoading={busy} size="md">
              <PlayCircle className="size-4" />Empezar limpieza
            </Button>
          )}
          {puedeCompletar && (
            <Button onClick={handleCompletar} isLoading={busy} size="md">
              <CheckCircle2 className="size-4" />Marcar como limpia
            </Button>
          )}
          {puedeValidar && (
            <>
              <Button onClick={handleValidar} isLoading={busy} size="md">
                <CheckCircle2 className="size-4" />Validar
              </Button>
              <Button onClick={onRechazar} disabled={busy} variant="outline" size="md">
                <XCircle className="size-4" />Rechazar
              </Button>
            </>
          )}
        </div>
    </div>
  );
}

function ContadorLimpieza({
  activo, onClick, etiqueta, valor, icono: Icono, caja, iconoClase,
}: {
  activo: boolean; onClick: () => void; etiqueta: string; valor: number; icono: LucideIcon; caja: string; iconoClase: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={cn(
        'text-left rounded-2xl border p-4 transition focus-visible:outline-2 focus-visible:outline-accent',
        caja,
        activo ? 'ring-2 ring-accent shadow-md' : 'hover:shadow-md hover:-translate-y-0.5'
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', iconoClase)}>
          <Icono className="size-[18px]" aria-hidden />
        </span>
        <span className="text-sm font-semibold text-text-secondary leading-tight">{etiqueta}</span>
      </div>
      <p className="mt-3 text-3xl font-bold text-text-primary tabular-nums leading-none">{valor}</p>
    </button>
  );
}

// ============================================================================
// ModalRechazar
// ============================================================================
function ModalRechazar({ registro, onClose, onDone }: {
  registro: LimpiezaRegistro | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (registro) setMotivo(''); }, [registro]);

  if (!registro) return null;

  const handleSubmit = async () => {
    if (motivo.trim().length < 3) { toast.error('El motivo debe tener al menos 3 caracteres'); return; }
    setBusy(true);
    try {
      await api.post(`/limpieza/${registro.id}/rechazar`, { motivo: motivo.trim() });
      toast.success(`Habitación ${registro.habitacion_numero} rechazada · re-limpiar`);
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!registro} onClose={onClose}
      title={`Rechazar limpieza · Hab. ${registro.habitacion_numero}`}
      description="Indica qué falta o por qué no fue aceptada. La habitación volverá a estado 'por limpiar'."
      size="md"
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="motivo" className="text-sm font-medium text-text-secondary block mb-2">Motivo del rechazo</label>
          <textarea id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: Falta limpiar el baño, no se cambió la sábana, etc."
            rows={4}
            className="w-full px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted hover:border-border-hover focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} variant="outline" disabled={busy}>Cancelar</Button>
          <Button onClick={handleSubmit} variant="danger" isLoading={busy}>Rechazar limpieza</Button>
        </div>
      </div>
    </Modal>
  );
}
