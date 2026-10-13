// ============================================================================
// ReportesRecepcion.tsx — RF: Reportes semanales de recepción (admin)
// UBICACIÓN: src/components/personal/ReportesRecepcion.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { ClipboardList, Trash2, Loader2, Plus } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { formatFechaLocal } from '../../lib/fecha';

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
}

function lunesDeEstaSemana(): string {
  const hoy = new Date();
  const dia = hoy.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() + diff);
  return formatFechaLocal(lunes);
}

export function ReportesRecepcion() {
  const [semana, setSemana] = useState(lunesDeEstaSemana());
  const { data: reportes, loading, refetch } = useApi<ReporteSemanal[]>(
    () => api.get(`/recepcion/reportes-semanales?semana=${semana}`),
    { deps: [semana] }
  );
  const { data: turnos } = useApi<Turno[]>(() => api.get('/personal/turnos'));
  const { data: usuarios } = useApi<Usuario[]>(() => api.get('/personal?rol=recepcionista'));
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
      toast.error(err instanceof ApiError ? err.message : 'No se pudo eliminar');
    } finally {
      setBusyDelete(null);
    }
  }

  async function crear(payload: { usuario_id: number; turno_id: number; observaciones: string }) {
    setBusyNuevo(true);
    try {
      await api.post('/recepcion/reportes-semanales', { ...payload, semana_inicio: semana });
      toast.success('Reporte guardado');
      setModalNuevo(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusyNuevo(false);
    }
  }

  return (
    <div>
      <p className="text-xs text-text-muted mb-3">
        Verificación semanal de recepcionistas por turno, con observaciones y comentarios. Solo tú
        (admin) puedes registrar esto — es el mismo control que ya existe para limpieza.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Label htmlFor="semana-recepcion" className="mb-0">Semana (lunes)</Label>
          <input
            id="semana-recepcion"
            type="date"
            value={semana}
            onChange={(e) => setSemana(e.target.value)}
            className="h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
          />
        </div>
        <Button
          size="sm"
          onClick={() => setModalNuevo(true)}
          disabled={!usuarios?.length || !turnosRecepcion.length}
        >
          <Plus className="size-4" />
          Nuevo reporte
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="size-6 text-accent animate-spin" />
        </div>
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
                <Button size="sm" variant="outline" onClick={() => eliminar(r.id)} isLoading={busyDelete === r.id}>
                  <Trash2 className="size-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))}

          {(reportes ?? []).length === 0 && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
                <ClipboardList className="size-5 text-text-muted" />
                <p className="text-sm text-text-secondary">No hay reportes para la semana del {semana}.</p>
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
                  <option key={u.id} value={u.id}>{u.nombres} {u.apellidos}</option>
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
                  <option key={t.id} value={t.id}>{t.nombre}</option>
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
            <Button variant="outline" onClick={onCancel} disabled={busy}>Cancelar</Button>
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
