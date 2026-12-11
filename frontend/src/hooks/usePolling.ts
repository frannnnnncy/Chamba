// ============================================================================
// usePolling.ts — repite una consulta cada cierto tiempo SIN castigar al servidor
// - No consulta mientras la pestaña está oculta o el celular está bloqueado.
// - Al volver a la pestaña consulta de inmediato (los datos nunca quedan viejos al regresar).
// - Cada navegador usa una pequeña variación de tiempo para que todos los equipos
//   del hotel no pidan datos en el mismo segundo.
// ============================================================================
import { useEffect, useRef } from 'react';

export function usePolling(consulta: () => void, cadaMs: number, activo = true) {
  const ref = useRef(consulta);
  ref.current = consulta;

  useEffect(() => {
    if (!activo) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let detenido = false;

    const programar = () => {
      if (detenido) return;
      const variacion = cadaMs * 0.15 * Math.random();
      timer = setTimeout(() => {
        if (!document.hidden) ref.current();
        programar();
      }, cadaMs + variacion);
    };

    const alVolver = () => { if (!document.hidden) ref.current(); };
    document.addEventListener('visibilitychange', alVolver);
    programar();

    return () => {
      detenido = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [cadaMs, activo]);
}
