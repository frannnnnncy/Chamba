// Calendario de avisos para el Dashboard del administrador: trae sus propios datos
// (pagos recurrentes y avisos del sistema) y enlaza a la pantalla de Notificaciones.
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { useNotificaciones } from '../../context/NotificacionesContext';
import { CalendarioAvisos, type PagoCalendario } from './CalendarioAvisos';

export function CalendarioAvisosAdmin() {
  const pagos = useApi<PagoCalendario[]>(() => api.get('/compras-insumos/pagos'));
  const { alertasSistema } = useNotificaciones();

  return (
    <div className="space-y-2">
      <CalendarioAvisos pagos={pagos.data ?? []} avisos={alertasSistema} />
      <Link
        to="/notificaciones"
        className="flex items-center justify-center gap-1.5 rounded-lg border border-border-color bg-bg-surface px-3 py-2 text-sm font-medium text-accent hover:bg-accent hover:text-text-inverse transition"
      >
        Ver todas las notificaciones <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
