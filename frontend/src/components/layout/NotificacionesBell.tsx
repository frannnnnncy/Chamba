import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Receipt, X, CheckCheck, Smartphone, PackageX, Clock, ClipboardList, AlertTriangle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { useNotificaciones } from '../../context/NotificacionesContext';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/cn';
import { CampanaRecepcion } from './CampanaRecepcion';

export function NotificacionesBell() {
  const { user } = useAuth();
  const { notificaciones, noLeidas, marcarTodasLeidas, limpiarNotificaciones, alertasSistema, resolverAlerta } =
    useNotificaciones();
  const [open, setOpen] = useState(false);
  const [stockAbierto, setStockAbierto] = useState(false);
  const [movAbierto, setMovAbierto] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Cerrar al hacer click fuera
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // Recepción tiene su propia campana (sin lo de administración); el resto no ve ninguna
  if (user?.rol === 'recepcionista') return <CampanaRecepcion />;
  if (user?.rol !== 'admin') return null;

  // Las alertas de stock bajo son una por producto (decenas): se agrupan en una sola fila
  const alertasStock = alertasSistema
    .filter((a) => a.tipo === 'stock_bajo')
    .sort((a, b) => (a.prioridad === 'critica' ? 0 : 1) - (b.prioridad === 'critica' ? 0 : 1));
  const otrasAlertas = alertasSistema.filter((a) => a.tipo !== 'stock_bajo');
  // Urgentes: sin stock, o con poco stock de algo que se está vendiendo. El resto (poco stock
  // pero sin ventas recientes) es informativo y no suma al contador.
  const urgentes = alertasStock.filter((a) => a.prioridad !== 'info');
  const sinMovimiento = alertasStock.filter((a) => a.prioridad === 'info');
  const sinStock = urgentes.filter((a) => a.prioridad === 'critica').length;
  // Cada grupo de stock cuenta como 1 aviso
  const totalAvisos = noLeidas + otrasAlertas.length + (urgentes.length > 0 ? 1 : 0);

  const renderAlerta = (a: (typeof alertasSistema)[number]) => {
    const IconoTipo =
      a.tipo === 'stock_bajo' ? PackageX :
      a.tipo === 'pago_por_vencer' ? Clock :
      a.tipo === 'checklist_pendiente' ? ClipboardList :
      AlertTriangle;
    const colorTexto =
      a.prioridad === 'critica' ? 'text-danger' :
      a.prioridad === 'advertencia' ? 'text-warning' :
      'text-info';
    const colorFondo =
      a.prioridad === 'critica' ? 'bg-danger/15' :
      a.prioridad === 'advertencia' ? 'bg-warning/15' :
      'bg-info/15';
    return (
      <div key={a.id} className="p-3 border-b border-border-color/40 flex items-start gap-2">
        <div className={cn('size-8 rounded-md flex items-center justify-center shrink-0', colorFondo)}>
          <IconoTipo className={cn('size-4', colorTexto)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-text-primary">{a.titulo}</p>
          <p className="text-xs text-text-secondary">{a.mensaje}</p>
        </div>
        <button
          type="button"
          onClick={() => resolverAlerta(a.id)}
          className="text-text-muted hover:text-danger p-1 rounded hover:bg-bg-elevated shrink-0"
          title="Marcar como resuelta"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  };

  const handleToggle = () => {
    if (!open) {
      setOpen(true);
      // Marcar como leídas al abrir
      setTimeout(() => marcarTodasLeidas(), 300);
    } else {
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={handleToggle}
        className={cn(
          'relative size-9 rounded-md flex items-center justify-center transition',
          'bg-bg-elevated border border-border-color hover:border-accent/50',
          noLeidas > 0 && 'border-accent/50'
        )}
        aria-label="Notificaciones"
      >
        <Bell className={cn('size-4', noLeidas > 0 ? 'text-accent' : 'text-text-secondary')} />
        {totalAvisos > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
            {totalAvisos > 99 ? '99+' : totalAvisos}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-bg-surface border border-border-color rounded-lg shadow-2xl z-50 max-h-[500px] flex flex-col">
          {alertasSistema.length > 0 && (
            <div className="border-b border-border-color">
              <div className="px-3 pt-3 pb-1">
                <h3 className="text-sm font-semibold text-text-primary">
                  Alertas del sistema
                </h3>
              </div>
              <div className="max-h-[240px] overflow-y-auto">
                {otrasAlertas.map(renderAlerta)}

                {urgentes.length > 0 && (
                  <div className="border-b border-border-color/40">
                    <button
                      type="button"
                      onClick={() => setStockAbierto((v) => !v)}
                      className="w-full p-3 flex items-center gap-2 text-left hover:bg-bg-elevated/60 transition"
                    >
                      <div className={cn('size-8 rounded-md flex items-center justify-center shrink-0', sinStock > 0 ? 'bg-danger/15' : 'bg-warning/15')}>
                        <PackageX className={cn('size-4', sinStock > 0 ? 'text-danger' : 'text-warning')} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-text-primary">
                          {urgentes.length} producto{urgentes.length !== 1 ? 's' : ''} por reponer
                        </p>
                        <p className="text-xs text-text-secondary">
                          {sinStock > 0 ? `${sinStock} sin stock · ` : ''}{urgentes.length - sinStock > 0 ? `${urgentes.length - sinStock} con poco stock y en venta · ` : ''}toca para {stockAbierto ? 'ocultar' : 'ver la lista'}
                        </p>
                      </div>
                      {stockAbierto ? <ChevronUp className="size-4 text-text-muted" /> : <ChevronDown className="size-4 text-text-muted" />}
                    </button>
                    {stockAbierto && <div className="bg-bg-elevated/30">{urgentes.map(renderAlerta)}</div>}
                  </div>
                )}

                {sinMovimiento.length > 0 && (
                  <div className="border-b border-border-color/40">
                    <button
                      type="button"
                      onClick={() => setMovAbierto((v) => !v)}
                      className="w-full p-3 flex items-center gap-2 text-left hover:bg-bg-elevated/60 transition"
                    >
                      <div className="size-8 rounded-md flex items-center justify-center shrink-0 bg-info/15">
                        <PackageX className="size-4 text-info" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-text-secondary">
                          {sinMovimiento.length} con poco stock y sin ventas recientes
                        </p>
                        <p className="text-xs text-text-muted">No son urgentes · toca para {movAbierto ? 'ocultar' : 'ver la lista'}</p>
                      </div>
                      {movAbierto ? <ChevronUp className="size-4 text-text-muted" /> : <ChevronDown className="size-4 text-text-muted" />}
                    </button>
                    {movAbierto && <div className="bg-bg-elevated/30">{sinMovimiento.map(renderAlerta)}</div>}
                  </div>
                )}
              </div>
            </div>
          )}
          <Link
            to="/notificaciones"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between gap-2 px-3 py-2.5 bg-accent text-text-inverse text-sm font-semibold rounded-t-lg hover:bg-accent-hover"
          >
            Ver todas las notificaciones (urgentes primero)
            <ArrowRight className="size-4" />
          </Link>
          {/* Header */}
          <div className="flex items-center justify-between p-3 border-b border-border-color">
            <h3 className="text-sm font-semibold text-text-primary">
              Notificaciones de caja
            </h3>
            <div className="flex gap-1">
              {notificaciones.length > 0 && (
                <button
                  type="button"
                  onClick={limpiarNotificaciones}
                  className="text-xs text-text-muted hover:text-danger flex items-center gap-1 px-2 py-1 rounded hover:bg-bg-elevated"
                  title="Limpiar todas"
                >
                  <X className="size-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs text-text-muted hover:text-text-primary flex items-center gap-1 px-2 py-1 rounded hover:bg-bg-elevated"
                title="Cerrar"
              >
                <CheckCheck className="size-3" />
              </button>
            </div>
          </div>

          {/* Lista */}
          <div className="overflow-y-auto flex-1">
            {notificaciones.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="size-8 text-text-muted mx-auto mb-2" />
                <p className="text-sm text-text-secondary">
                  No hay notificaciones de hoy
                </p>
              </div>
            ) : (
              notificaciones.map((n) => (
                <div
                  key={n.id}
                  className={cn(
                    'p-3 border-b border-border-color/40 flex items-start gap-2 transition',
                    !n.leido && 'bg-accent/5'
                  )}
                >
                  <div className="size-8 rounded-md bg-accent/15 flex items-center justify-center shrink-0">
                    <Receipt className="size-4 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-text-primary">
                        {n.codigo}
                      </p>
                      <p className="text-sm font-semibold text-accent tabular-nums">
                        S/ {Number(n.monto).toFixed(2)}
                      </p>
                    </div>
                    <p className="text-xs text-text-secondary truncate">
                      {n.concepto}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[11px] text-text-muted">
                      <span className="flex items-center gap-1">
                        {(n.metodo_pago === 'yape' || n.metodo_pago === 'plin') && (
                          <Smartphone className="size-3 text-info" />
                        )}
                        {n.metodo_pago}
                      </span>
                      <span>·</span>
                      <span>{formatHora(n.fecha)}</span>
                      {n.recepcionista_nombre && (
                        <>
                          <span>·</span>
                          <span className="truncate">{n.recepcionista_nombre}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function formatHora(s: string): string {
  return new Date(s).toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
