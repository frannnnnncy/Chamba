import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { JsonWebTokenError } from 'jsonwebtoken';
import { HttpError } from '../utils/errors.js';
import { env } from '../config/env.js';

/**
 * Middleware global de manejo de errores.
 * Captura cualquier error que llegue desde una ruta y devuelve una respuesta JSON consistente.
 *
 * Express identifica este middleware como manejador de errores porque tiene 4 parámetros.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  // La respuesta ya salió (por ejemplo la cortó el límite de tiempo): no se puede responder dos veces
  if (res.headersSent) return;

  // Base de datos saturada o caída: se avisa que está ocupado en vez de un error genérico
  const codigoBd = err && typeof err === 'object' ? (err as { code?: string; message?: string }) : {};
  const bdOcupada = codigoBd.message === 'Queue limit reached.'
    || ['ECONNREFUSED', 'PROTOCOL_CONNECTION_LOST', 'ETIMEDOUT', 'ER_CON_COUNT_ERROR', 'ECONNRESET', 'EPIPE'].includes(codigoBd.code ?? '');
  if (bdOcupada) {
    console.error('⚠️  Base de datos no disponible o saturada:', codigoBd.code ?? codigoBd.message);
    res.setHeader('Retry-After', '5');
    res.status(503).json({ error: 'El sistema está ocupado. Inténtalo de nuevo en unos segundos.' });
    return;
  }

  // Errores de validación de Zod
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Datos inválidos',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  // Token inválido o vencido (también lo es TokenExpiredError): es un problema de sesión, no del servidor
  if (err instanceof JsonWebTokenError) {
    res.status(401).json({ error: 'Sesión inválida o vencida' });
    return;
  }

  // Envío demasiado grande (límite de 1 MB)
  if ((err as { type?: string })?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Lo que enviaste es demasiado grande' });
    return;
  }

  // JSON mal formado en el cuerpo de la petición
  if (err instanceof SyntaxError && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido' });
    return;
  }

  // Errores HTTP propios
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Errores de MySQL (foreign key, duplicate, etc.)
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code: string; message: string }).code;
    if (code === 'ER_DUP_ENTRY') {
      // El mensaje de MySQL nombra el campo único que chocó ("... for key 'usuarios.email'"):
      // se le dice a la persona CUÁL es, sin repetir el valor.
      const clave = /for key '(?:[\w$]+\.)?([\w$]+)'/.exec(String((err as { message?: string }).message ?? ''))?.[1];
      const porCampo: Record<string, string> = {
        username: 'Ese nombre de usuario ya está en uso. Elige otro.',
        email: 'Ese correo ya está registrado en otra cuenta. Usa otro correo o déjalo vacío.',
        dni: 'Ese DNI ya está registrado en otra persona.',
      };
      res.status(409).json({
        error: (clave && porCampo[clave]) || 'Ya existe un registro con esos datos',
      });
      return;
    }
    if (code === 'ER_NO_REFERENCED_ROW_2' || code === 'ER_ROW_IS_REFERENCED_2') {
      res.status(400).json({
        error: 'Referencia inválida o registro en uso por otra entidad',
      });
      return;
    }
  }

  // Cualquier otro error: 500
  console.error('💥 Error no controlado:', err);
  res.status(500).json({
    error: 'Error interno del servidor',
    ...(env.NODE_ENV === 'development' && err instanceof Error
      ? { stack: err.stack }
      : {}),
  });
}

/**
 * Middleware para rutas no encontradas (404).
 * Se monta DESPUÉS de todas las rutas pero antes del errorHandler.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: 'Endpoint no encontrado',
    path: req.path,
    method: req.method,
  });
}
