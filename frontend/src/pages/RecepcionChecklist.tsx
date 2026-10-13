// ============================================================================
// RecepcionChecklist.tsx — Checklist diario de recepción + Reportes semanales
// UBICACIÓN: frontend/src/pages/RecepcionChecklist.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { CheckSquare, ClipboardList, Check, Loader2, AlertTriangle, Trash2 } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';

// ----------------------------------------------------------------------------
// Tipos
// ----------------------------------------------------------------------------

interface ChecklistItem {
  item_id: number;
  clave: string;
  etiqueta: string;
  completado: boolean;
  notas: string | null;
  completado_en: string | null;
  completado_por_nombre: string | null;
}

interface TurnoChecklist {
  turno_id: number;
  turno_nombre: string;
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

// ----------------------------------------------------------------------------
// Componente principal
// ----------------------------------------------------------------------------

type Tab = 'checklist' | 'reportes';

export default function RecepcionChecklistPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('checklist');
  const esAdmin = user?.rol === 'admin';

  return (
    <div className="flex-1 flex flex-col">
      <Header title="Recepción" description="Checklist diario por turno y reportes semanales" />

      <div className="p-4 md:p-6">
        <div className="flex gap-1 mb-5 border-b border-border-color">
          <TabButton active={tab === 'checklist'} onClick={() => setTab('checklist')} icon={CheckSquare}>
            Checklist de hoy
          </TabButton>
          {esAdmin && (
            <TabButton active={tab === 'reportes'} onClick={() => setTab('reportes')} icon={ClipboardList}>
              Reportes semanales
            </TabButton>
          )}
        </div>

        {tab === 'checklist' ? <ChecklistHoy /> : <ReportesSemanales />}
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
  icon: typeof CheckSquare;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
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
// TAB 1 — Checklist de hoy
// ----------------------------------------------------------------------------

function ChecklistHoy() {
  const { data, loading, error, refetch } = useApi(() =>
    api.get<TurnoChecklist[]>('/recepcion/checklist/hoy')
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function marcar(turnoId: number, itemId: number, completadoActual: boolean) {
    const key = `${turnoId}-${itemId}`;
    setBusyKey(key);
    try {
      await api.post('/recepcion/checklist/marcar', {
        turno_id: turnoId,
        item_id: itemId,
        completado: !completadoActual,
      });
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo actualizar el checklist'));
    } finally {
      setBusyKey(null);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const turnos = data ?? [];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {turnos.map((t) => {
        const total = t.items.length;
        const hechos = t.items.filter((i) => i.completado).length;
        const completo = hechos === total;

        return (
          <Card key={t.turno_id}>
            <CardContent className="p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-sm font-semibold text-text-primary">{t.turno_nombre}</p>
                <span
                  className={cn(
                    'text-xs font-medium px-2 py-0.5 rounded-full',
                    completo ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'
                  )}
                >
                  {hechos} / {total}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {t.items.map((item) => {
                  const key = `${t.turno_id}-${item.item_id}`;
                  return (
                    <button
                      key={item.item_id}
                      type="button"
                      onClick={() => marcar(t.turno_id, item.item_id, item.completado)}
                      disabled={busyKey === key}
                      className={cn(
                        'flex items-start gap-2.5 text-left px-3 py-2 rounded-md text-sm transition-colors',
                        item.completado
                          ? 'bg-success/10 text-text-primary'
                          : 'bg-bg-elevated text-text-secondary hover:text-text-primary'
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex items-center justify-center size-4 rounded shrink-0 border',
                          item.completado ? 'bg-success border-success text-white' : 'border-border-color'
                        )}
                      >
                        {item.completado && <Check className="size-3" />}
                      </span>
                      <span className="flex-1">
                        {item.etiqueta}
                        {item.completado && item.completado_por_nombre && (
                          <span className="block text-xs text-text-muted mt-0.5">
                            Marcado por {item.completado_por_nombre}
                          </span>
                        )}
                      </span>
                      {busyKey === key && <Loader2 className="size-3.5 animate-spin shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        );
      })}

      {turnos.length === 0 && (
        <Card className="sm:col-span-2">
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <AlertTriangle className="size-5 text-warning" />
            <p className="text-sm text-text-secondary">No hay turnos de recepción configurados.</p>
          </CardContent>
        </Card>
      )}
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
