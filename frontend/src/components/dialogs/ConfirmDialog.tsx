import { useEffect, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from '../ui/Button';

/**
 * Reemplazo de window.confirm con el diseño de la app.
 *
 *   if (!(await confirmar('¿Eliminar este registro? No se puede deshacer.'))) return;
 *
 * La primera pregunta ("¿...?") se muestra como título y el resto como detalle.
 * Las acciones destructivas (Eliminar, Quitar, Desactivar, Cancelar...) llevan botón rojo.
 */
type Opciones = { titulo?: string; textoConfirmar?: string; peligro?: boolean };
type Pendiente = { titulo: string; detalle: string; textoConfirmar: string; peligro: boolean; resolver: (ok: boolean) => void };

let abrirDialogo: ((mensaje: string, opciones?: Opciones) => Promise<boolean>) | null = null;

export function confirmar(mensaje: string, opciones: Opciones = {}): Promise<boolean> {
  if (abrirDialogo) return abrirDialogo(mensaje, opciones);
  return Promise.resolve(window.confirm(mensaje)); // por si el diálogo aún no está montado
}

const ES_PELIGRO = /^¿?\s*(eliminar|quitar|borrar|desactivar|deshabilitar|cancelar|anular)/i;

function separar(mensaje: string): { titulo: string; detalle: string } {
  const limpio = mensaje.trim();
  const m = limpio.match(/^(¿[^?]*\?)\s*([\s\S]*)$/);
  if (m) return { titulo: m[1], detalle: m[2].trim() };
  return { titulo: 'Confirma esta acción', detalle: limpio };
}

export function ConfirmHost() {
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);

  useEffect(() => {
    abrirDialogo = (mensaje, opciones = {}) =>
      new Promise<boolean>((resolver) => {
        const { titulo, detalle } = separar(mensaje);
        setPendiente({
          titulo: opciones.titulo ?? titulo,
          detalle,
          textoConfirmar: opciones.textoConfirmar ?? 'Aceptar',
          peligro: opciones.peligro ?? ES_PELIGRO.test(mensaje),
          resolver,
        });
      });
    return () => { abrirDialogo = null; };
  }, []);

  const cerrar = (ok: boolean) => {
    pendiente?.resolver(ok);
    setPendiente(null);
  };

  return (
    <Modal open={!!pendiente} onClose={() => cerrar(false)} size="sm">
      {pendiente && (
        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-3">
            <span
              className={
                pendiente.peligro
                  ? 'shrink-0 size-10 rounded-full bg-danger/15 text-danger flex items-center justify-center'
                  : 'shrink-0 size-10 rounded-full bg-accent/15 text-accent flex items-center justify-center'
              }
            >
              {pendiente.peligro ? <AlertTriangle className="size-5" /> : <HelpCircle className="size-5" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-text-primary">{pendiente.titulo}</h2>
              {pendiente.detalle && (
                <p className="mt-1 text-sm text-text-secondary whitespace-pre-line">{pendiente.detalle}</p>
              )}
            </div>
          </div>
          <div className="flex gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => cerrar(false)} className="flex-1 sm:flex-none">
              Cancelar
            </Button>
            <Button
              variant={pendiente.peligro ? 'danger' : 'primary'}
              onClick={() => cerrar(true)}
              autoFocus
              className="flex-1 sm:flex-none"
            >
              {pendiente.textoConfirmar}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
