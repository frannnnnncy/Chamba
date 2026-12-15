import { Router } from 'express';
import { z } from 'zod';
import { UsuarioModel } from '../models/usuario.model.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { UnauthorizedError } from '../utils/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { db } from '../config/db.js';
import { getIO } from '../sockets/index.js';
import { hashPassword } from '../utils/auth.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import type { RowDataPacket } from 'mysql2';
import { randomInt } from 'crypto';
import { env } from '../config/env.js';
import { correoConfigurado, enviarCorreo, ocultarCorreo } from '../services/correo.js';

export const authRouter = Router();

// ----------------------------------------------------------------------------
// POST /api/auth/login
// ----------------------------------------------------------------------------
const loginSchema = z.object({
  username: z.string().min(1, 'Username requerido'),
  password: z.string().min(1, 'Contraseña requerida'),
});

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { username, password } = loginSchema.parse(req.body);

    const usuario = await UsuarioModel.findByUsername(username);
    if (!usuario) {
      throw new UnauthorizedError('Usuario o contraseña incorrectos');
    }

    const valid = await verifyPassword(password, usuario.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Usuario o contraseña incorrectos');
    }

    const payload = {
      userId: usuario.id,
      username: usuario.username,
      rol: usuario.rol,
      rol_secundario: usuario.rol_secundario ?? null,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    UsuarioModel.updateLastLogin(usuario.id).catch(() => {});

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: usuario.id,
        username: usuario.username,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        rol: usuario.rol,
        rol_secundario: usuario.rol_secundario ?? null,
        email: usuario.email,
        debe_cambiar_password: !!usuario.debe_cambiar_password,
      },
    });
  })
);

// ----------------------------------------------------------------------------
// GET /api/auth/config-publica  (sin sesión)
// Datos no secretos que necesita la pantalla de ingreso. El ID de cliente de Google es público por diseño.
// ----------------------------------------------------------------------------
authRouter.get('/config-publica', (_req, res) => {
  res.json({ google_client_id: env.GOOGLE_CLIENT_ID ?? null });
});

// ----------------------------------------------------------------------------
// POST /api/auth/google  (sin sesión) — SOLO ADMINISTRADOR
// Recibe el token que entrega Google al elegir su cuenta y lo comprueba con Google (firma, vigencia y que
// haya sido emitido para ESTE sistema). Solo entra una cuenta de administrador activa cuyo correo, ya registrado
// en Cuentas, sea exactamente el de esa cuenta de Google y esté verificado. Nunca crea cuentas.
// ----------------------------------------------------------------------------
const googleSchema = z.object({ credential: z.string().min(20).max(4096) });

authRouter.post(
  '/google',
  asyncHandler(async (req, res) => {
    if (!env.GOOGLE_CLIENT_ID) throw new BadRequestError('El ingreso con Google no está activado en este sistema.');
    const { credential } = googleSchema.parse(req.body);
    const rechazo = () => new UnauthorizedError('Esa cuenta de Google no tiene acceso de administrador a este sistema.');

    interface InfoGoogle { aud?: string; iss?: string; email?: string; email_verified?: string | boolean }
    const info = await (async (): Promise<InfoGoogle | null> => {
      try {
        const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
          signal: AbortSignal.timeout(8000),
        });
        return r.ok ? ((await r.json()) as InfoGoogle) : null;
      } catch {
        throw new BadRequestError('No se pudo comprobar con Google. Inténtalo de nuevo en unos minutos.');
      }
    })();
    if (!info) throw new UnauthorizedError('Google no aceptó el ingreso. Vuelve a intentarlo.');

    const emisorOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
    const verificado = info.email_verified === true || info.email_verified === 'true';
    const correo = (info.email ?? '').trim().toLowerCase();
    if (info.aud !== env.GOOGLE_CLIENT_ID || !emisorOk || !verificado || !correo) throw rechazo();

    const [filas] = await db.query<RowDataPacket[]>(
      "SELECT id FROM usuarios WHERE LOWER(TRIM(email)) = ? AND rol = 'admin' AND activo = TRUE LIMIT 2",
      [correo]
    );
    // Si dos administradores comparten correo no se adivina cuál es: se rechaza
    if (filas.length !== 1) throw rechazo();

    const usuario = await UsuarioModel.findById(filas[0]!.id);
    if (!usuario || !usuario.activo) throw rechazo();

    const payload = {
      userId: usuario.id,
      username: usuario.username,
      rol: usuario.rol,
      rol_secundario: usuario.rol_secundario ?? null,
    };
    UsuarioModel.updateLastLogin(usuario.id).catch(() => {});
    res.json({
      accessToken: signAccessToken(payload),
      refreshToken: signRefreshToken(payload),
      user: {
        id: usuario.id,
        username: usuario.username,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        rol: usuario.rol,
        rol_secundario: usuario.rol_secundario ?? null,
        email: usuario.email,
        debe_cambiar_password: !!usuario.debe_cambiar_password,
      },
    });
  })
);

// ----------------------------------------------------------------------------
// POST /api/auth/refresh
// ----------------------------------------------------------------------------
const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    const payload = verifyRefreshToken(refreshToken);

    const usuario = await UsuarioModel.findById(payload.userId);
    if (!usuario || !usuario.activo) {
      throw new UnauthorizedError('Sesión inválida');
    }

    const newPayload = {
      userId: usuario.id,
      username: usuario.username,
      rol: usuario.rol,
      rol_secundario: usuario.rol_secundario ?? null,
    };

    const accessToken = signAccessToken(newPayload);
    const refreshToken2 = signRefreshToken(newPayload);

    res.json({
      accessToken,
      refreshToken: refreshToken2,
      user: {
        id: usuario.id,
        username: usuario.username,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        rol: usuario.rol,
        rol_secundario: usuario.rol_secundario ?? null,
        email: usuario.email,
        debe_cambiar_password: !!usuario.debe_cambiar_password,
      },
    });
  })
);

// ----------------------------------------------------------------------------
// GET /api/auth/me
// ----------------------------------------------------------------------------
authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const usuario = await UsuarioModel.findById(req.user!.userId);
    if (!usuario) throw new UnauthorizedError('Usuario no encontrado');

    res.json({
      id: usuario.id,
      username: usuario.username,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      rol: usuario.rol,
      rol_secundario: usuario.rol_secundario ?? null,
      email: usuario.email,
      debe_cambiar_password: !!usuario.debe_cambiar_password,
    });
  })
);

// ----------------------------------------------------------------------------
// POST /api/auth/olvide-password  (sin sesión)
// La persona pide que le restablezcan la contraseña con su usuario y su DNI.
// Solo avisa al administrador si usuario y DNI coinciden con una cuenta activa; si no, lo dice claro
// (para que nadie crea que se envió algo). Revelar que el par no coincide es poco riesgo: hace falta
// acertar usuario Y DNI, y hay un freno de 5 intentos por IP cada 15 minutos.
// El administrador recibe el aviso y le genera una clave temporal (Cuentas). NO se envía nada por correo ni mensaje.
// ----------------------------------------------------------------------------
const olvideSchema = z.object({
  username: z.string().trim().min(1, 'Escribe tu usuario').max(50),
  dni: z.string().trim().min(1, 'Escribe tu DNI').max(20),
});

authRouter.post(
  '/olvide-password',
  asyncHandler(async (req, res) => {
    const { username, dni } = olvideSchema.parse(req.body);
    const solo = (v: string) => v.replace(/\D/g, '');

    const usuario = await UsuarioModel.findByUsername(username);
    const coincide = !!usuario && !!usuario.dni && solo(usuario.dni) === solo(dni) && solo(dni).length > 0;
    if (!coincide || !usuario) {
      throw new NotFoundError('Ese usuario y ese DNI no coinciden con ninguna cuenta. Revisa los datos o pídele al administrador que te ayude. No se envió ninguna solicitud.');
    }
    // ADMINISTRADOR: nadie más puede restablecerle la clave desde el sistema si es el único. Si hay correo de
    // respaldo configurado, se le envía un código de 6 dígitos (la contraseña NO cambia hasta usarlo).
    if (usuario.rol === 'admin') {
      // El código va al correo de respaldo del servidor; si no hay, al correo (p. ej. Gmail) registrado en su cuenta
      const destino = env.ADMIN_RECOVERY_EMAIL ?? (usuario.email?.trim() || undefined);
      if (!destino || !correoConfigurado()) {
        res.json({
          ok: true,
          via: 'servidor',
          mensaje: 'El correo de respaldo del administrador todavía no está configurado en el servidor. Pídele a otro administrador que te restablezca la clave, o hazlo desde el servidor siguiendo la guía de despliegue (apartado "Contraseñas olvidadas").',
        });
        return;
      }
      const codigo = String(randomInt(100000, 1000000));
      await db.query('UPDATE codigos_recuperacion SET usado = 1 WHERE usuario_id = ? AND usado = 0', [usuario.id]);
      await db.query(
        'INSERT INTO codigos_recuperacion (usuario_id, codigo_hash, expira_en) VALUES (?, ?, NOW() + INTERVAL 15 MINUTE)',
        [usuario.id, await hashPassword(codigo)]
      );
      const enviado = await enviarCorreo({
        para: destino,
        asunto: 'Código para restablecer tu contraseña — Hotel Sol de Mayo',
        texto: `Tu código para restablecer la contraseña del administrador es: ${codigo}\n\nVence en 15 minutos y solo sirve una vez.\nSi no lo pediste tú, ignora este mensaje: tu contraseña no cambió.`,
      });
      if (!enviado) {
        await db.query('UPDATE codigos_recuperacion SET usado = 1 WHERE usuario_id = ? AND usado = 0', [usuario.id]);
        throw new BadRequestError('No se pudo enviar el correo de respaldo. Inténtalo de nuevo en unos minutos o usa el método del servidor (ver guía).');
      }
      res.json({
        ok: true,
        via: 'correo',
        mensaje: `Enviamos un código de 6 dígitos a ${ocultarCorreo(destino)}. Vence en 15 minutos. Tu contraseña actual sigue funcionando hasta que lo uses.`,
      });
      return;
    }

    {
      const [pendientes] = await db.query<RowDataPacket[]>(
        "SELECT id FROM solicitudes_password WHERE usuario_id = ? AND estado = 'pendiente' LIMIT 1",
        [usuario.id]
      );
      if (pendientes.length === 0) {
        await db.query('INSERT INTO solicitudes_password (usuario_id, ip) VALUES (?, ?)', [usuario.id, req.ip ?? null]);
      }
      const nombre = `${usuario.nombres} ${usuario.apellidos}`.trim();
      const titulo = `${nombre} pidió restablecer su contraseña`;
      const mensaje = `Usuario "${usuario.username}". Entra a Cuentas y genera una clave temporal; la persona la cambiará al ingresar.`;
      await db.query(
        `INSERT INTO notificaciones_sistema (tipo, titulo, mensaje, prioridad, entidad_tabla, entidad_id)
         VALUES ('otro', ?, ?, 'advertencia', 'solicitud_password', ?)
         ON DUPLICATE KEY UPDATE titulo = VALUES(titulo), mensaje = VALUES(mensaje), resuelta = 0, resuelta_en = NULL, creado_en = NOW()`,
        [titulo, mensaje, usuario.id]
      );
      try { getIO().to('admins').emit('alerta:sistema', { titulo, mensaje, prioridad: 'advertencia' }); } catch { /* sin sockets aún */ }
    }

    res.json({
      ok: true,
      via: 'administrador',
      mensaje: 'Tu solicitud llegó al administrador. No se te envía ninguna contraseña por correo ni mensaje: él te entregará una clave temporal en persona.',
    });
  })
);

// ----------------------------------------------------------------------------
// POST /api/auth/cambiar-password  (con sesión)
// Cada persona cambia su propia contraseña; también se usa al entrar con una clave temporal.
// ----------------------------------------------------------------------------
const cambiarSchema = z.object({
  actual: z.string().min(1, 'Escribe tu contraseña actual'),
  nueva: z
    .string()
    .min(8, 'La contraseña nueva debe tener al menos 8 caracteres')
    .max(100)
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Debe tener letras y al menos un número'),
});

authRouter.post(
  '/cambiar-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { actual, nueva } = cambiarSchema.parse(req.body);
    const usuario = await UsuarioModel.findById(req.user!.userId);
    if (!usuario || !usuario.activo) throw new UnauthorizedError('Sesión inválida');
    if (!(await verifyPassword(actual, usuario.password_hash))) {
      throw new BadRequestError('La contraseña actual no es correcta');
    }
    if (actual === nueva) throw new BadRequestError('La contraseña nueva debe ser distinta de la actual');

    const hash = await hashPassword(nueva);
    await db.query('UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0 WHERE id = ?', [hash, usuario.id]);
    res.json({ ok: true });
  })
);

// ----------------------------------------------------------------------------
// POST /api/auth/restablecer-con-codigo  (sin sesión) — solo administrador
// Con el código de 6 dígitos que llegó al correo de respaldo, crea la contraseña nueva.
// El código vence a los 15 minutos, sirve una vez y se bloquea a los 5 intentos fallidos.
// ----------------------------------------------------------------------------
const conCodigoSchema = z.object({
  username: z.string().trim().min(1).max(50),
  codigo: z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 dígitos'),
  nueva: z
    .string()
    .min(8, 'La contraseña nueva debe tener al menos 8 caracteres')
    .max(100)
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Debe tener letras y al menos un número'),
});

authRouter.post(
  '/restablecer-con-codigo',
  asyncHandler(async (req, res) => {
    const { username, codigo, nueva } = conCodigoSchema.parse(req.body);
    const invalido = () => new BadRequestError('El código no es correcto o ya venció. Pide uno nuevo.');

    const usuario = await UsuarioModel.findByUsername(username);
    if (!usuario || usuario.rol !== 'admin') throw invalido();

    const [filas] = await db.query<RowDataPacket[]>(
      'SELECT id, codigo_hash, intentos FROM codigos_recuperacion WHERE usuario_id = ? AND usado = 0 AND expira_en > NOW() ORDER BY id DESC LIMIT 1',
      [usuario.id]
    );
    const fila = filas[0];
    if (!fila) throw invalido();

    if (!(await verifyPassword(codigo, String(fila.codigo_hash)))) {
      const intentos = Number(fila.intentos) + 1;
      await db.query('UPDATE codigos_recuperacion SET intentos = ?, usado = ? WHERE id = ?', [intentos, intentos >= 5 ? 1 : 0, fila.id]);
      throw invalido();
    }

    const hash = await hashPassword(nueva);
    await db.query('UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0 WHERE id = ?', [hash, usuario.id]);
    await db.query('UPDATE codigos_recuperacion SET usado = 1 WHERE usuario_id = ?', [usuario.id]);
    res.json({ ok: true });
  })
);
