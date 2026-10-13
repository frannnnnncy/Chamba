import { env } from './env.js';

const permitidos = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

/**
 * Un origen es válido si está en CORS_ORIGIN o si es el mismo sitio que sirve la
 * página (mismo host). Así, aunque CORS_ORIGIN quede mal escrito en el servidor,
 * el sistema sigue funcionando cuando frontend y backend están en un mismo dominio.
 */
export function origenPermitido(origin: string | undefined, hostPeticion: string | undefined): boolean {
  if (!origin) return true; // llamadas sin Origin (misma página, herramientas, health checks)
  if (permitidos.includes(origin)) return true;
  if (hostPeticion) {
    try {
      return new URL(origin).host === hostPeticion;
    } catch {
      return false;
    }
  }
  return false;
}
