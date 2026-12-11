import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { Receipt } from 'lucide-react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { api } from '../services/api';

export interface NotificacionCobro {
  id: number;
  codigo: string;
  concepto: string;
  monto: number;
  metodo_pago: string;
  recepcionista_nombre: string | null;
  fecha: string;
  leido?: boolean;
}

export interface AlertaSistema {
  id: number;
  tipo: 'stock_bajo' | 'pago_por_vencer' | 'checklist_pendiente' | 'lavanderia' | 'almacen' | 'otro';
  titulo: string;
  mensaje: string;
  prioridad: 'info' | 'advertencia' | 'critica';
  creado_en: string;
}

interface NotificacionesContextType {
  notificaciones: NotificacionCobro[];
  noLeidas: number;
  marcarTodasLeidas: () => void;
  limpiarNotificaciones: () => void;
  refresh: () => void;
  alertasSistema: AlertaSistema[];
  refreshAlertasSistema: () => void;
  resolverAlerta: (id: number) => void;
}

const NotificacionesContext = createContext<NotificacionesContextType | null>(null);

export function NotificacionesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { on } = useSocket();
  const [notificaciones, setNotificaciones] = useState<NotificacionCobro[]>([]);
  const [alertasSistema, setAlertasSistema] = useState<AlertaSistema[]>([]);

  const refreshAlertasSistema = () => {
    if (user?.rol !== 'admin') return;
    api.get<AlertaSistema[]>('/notificaciones')
      .then((data) => setAlertasSistema(Array.isArray(data) ? data : []))
      .catch(() => {});
  };

  useEffect(() => {
    refreshAlertasSistema();
  }, [user]);

  const resolverAlerta = (id: number) => {
    setAlertasSistema((prev) => prev.filter((a) => a.id !== id));
    api.post(`/notificaciones/${id}/resolver`, {}).catch(() => {
      refreshAlertasSistema(); // si falló, volvemos a traer la lista real
    });
  };

  // Cargar últimas notificaciones del día (solo admin)
  useEffect(() => {
    if (user?.rol !== 'admin') return;
    api
      .get<NotificacionCobro[]>('/caja/notificaciones')
      .then((data) => {
        setNotificaciones(data.map((n) => ({ ...n, leido: true })));
      })
      .catch(() => {
        // Silencioso - no es crítico
      });
  }, [user]);

  // Escuchar nuevos cobros vía socket (solo admin)
  useEffect(() => {
    if (user?.rol !== 'admin') return undefined;

    const handleCobroNuevo = (data: Omit<NotificacionCobro, 'leido'>) => {
      setNotificaciones((prev) => [{ ...data, leido: false }, ...prev].slice(0, 50));

      // Toast en pantalla
      toast(
        <div className="flex items-start gap-3">
          <Receipt className="size-5 text-accent mt-0.5 shrink-0" />
          <div>
            <p className="font-medium text-text-primary">
              Nuevo cobro: {data.codigo}
            </p>
            <p className="text-sm text-text-secondary">
              {data.concepto} · S/ {Number(data.monto).toFixed(2)} · {data.metodo_pago}
            </p>
            {data.recepcionista_nombre && (
              <p className="text-xs text-text-muted">
                Por {data.recepcionista_nombre}
              </p>
            )}
          </div>
        </div>,
        { duration: 5000 }
      );
    };

    const handleCobroAnulado = (data: { codigo: string; motivo: string }) => {
      toast.error(`Cobro ${data.codigo} anulado: ${data.motivo}`, {
        duration: 4000,
      });
    };

    const handleAlertaSistema = (data: { titulo: string; mensaje: string; prioridad?: string }) => {
      const mostrar = data.prioridad === 'critica' ? toast.error : toast.warning;
      mostrar(data.titulo, { description: data.mensaje, duration: 10000 });
      refreshAlertasSistema();
    };

    const offNuevo = on('cobro:nuevo', handleCobroNuevo);
    const offAnulado = on('cobro:anulado', handleCobroAnulado);
    const offAlerta = on('alerta:sistema', handleAlertaSistema);

    return () => {
      offNuevo();
      offAnulado();
      offAlerta();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, user]);

  const noLeidas = notificaciones.filter((n) => !n.leido).length;

  const marcarTodasLeidas = () => {
    setNotificaciones((prev) => prev.map((n) => ({ ...n, leido: true })));
  };

  const limpiarNotificaciones = () => {
    setNotificaciones([]);
  };

  const refresh = () => {
    if (user?.rol !== 'admin') return;
    api
      .get<NotificacionCobro[]>('/caja/notificaciones')
      .then((data) => {
        setNotificaciones((prev) => {
          // Mantener el estado de leído de las que ya teníamos
          const leidasMap = new Map(prev.map((n) => [n.id, n.leido]));
          return data.map((n) => ({ ...n, leido: leidasMap.get(n.id) ?? true }));
        });
      })
      .catch(() => {});
  };

  return (
    <NotificacionesContext.Provider
      value={{ notificaciones, noLeidas, marcarTodasLeidas, limpiarNotificaciones, refresh, alertasSistema, refreshAlertasSistema, resolverAlerta }}
    >
      {children}
    </NotificacionesContext.Provider>
  );
}

export function useNotificaciones() {
  const ctx = useContext(NotificacionesContext);
  if (!ctx) throw new Error('useNotificaciones debe usarse dentro de NotificacionesProvider');
  return ctx;
}
