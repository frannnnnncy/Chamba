// "Continuar con Google" — solo aparece si el servidor tiene configurado GOOGLE_CLIENT_ID.
// Usa el botón oficial de Google (Google Identity Services); el sistema solo recibe un token que el servidor
// comprueba con Google. Entra únicamente una cuenta de administrador cuyo correo ya esté registrado en Cuentas.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';

interface GoogleId {
  initialize: (cfg: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup'; auto_select?: boolean }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const SCRIPT = 'https://accounts.google.com/gsi/client';

function cargarScript(): Promise<void> {
  return new Promise((ok, fallo) => {
    if (window.google?.accounts?.id) return ok();
    const previo = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const s = previo ?? Object.assign(document.createElement('script'), { src: SCRIPT, async: true, defer: true });
    s.addEventListener('load', () => ok());
    s.addEventListener('error', () => fallo(new Error('No se pudo cargar Google')));
    if (!previo) document.head.appendChild(s);
  });
}

interface Props {
  deshabilitado?: boolean;
  onCredencial: (credential: string) => void;
}

export function BotonGoogle({ deshabilitado, onCredencial }: Props) {
  const [clientId, setClientId] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const alCredencial = useRef(onCredencial);
  alCredencial.current = onCredencial;

  // 1) ¿Está activado el ingreso con Google en el servidor?
  useEffect(() => {
    let vivo = true;
    api.get<{ google_client_id: string | null }>('/auth/config-publica', { auth: false })
      .then((c) => { if (vivo) setClientId(c.google_client_id); })
      .catch(() => { /* sin conexión: simplemente no se muestra el botón */ });
    return () => { vivo = false; };
  }, []);

  // 2) Dibuja el botón oficial de Google
  useEffect(() => {
    if (!clientId) return undefined;
    let vivo = true;
    cargarScript().then(() => {
      if (!vivo || !contenedor.current || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        auto_select: false,
        callback: (r) => alCredencial.current(r.credential),
      });
      window.google.accounts.id.renderButton(contenedor.current, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', logo_alignment: 'left', width: 300, locale: 'es',
      });
      setListo(true);
    }).catch(() => { /* bloqueado por la red o un bloqueador: el ingreso con usuario sigue disponible */ });
    return () => { vivo = false; };
  }, [clientId]);

  if (!clientId) return null;
  return (
    <div className="mt-5">
      <div className="mb-4 flex items-center gap-3 text-xs text-[#8a94a8]" aria-hidden="true">
        <span className="h-px flex-1 bg-[#0B2250]/10" /> o <span className="h-px flex-1 bg-[#0B2250]/10" />
      </div>
      <div className={deshabilitado ? 'pointer-events-none opacity-60' : ''}>
        <div ref={contenedor} className="flex min-h-10 justify-center" />
      </div>
      {listo && (
        <p className="mt-2 text-center text-[11px] leading-snug text-[#8a94a8]">
          Solo para administradores con su correo registrado en el sistema.
        </p>
      )}
    </div>
  );
}
