// ============================================================================
// correo.ts — envío de correos (solo se usa para recuperar la contraseña del administrador)
// Configuración en variables de entorno: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM.
// Sin SMTP_HOST el sistema funciona igual y avisa que el correo no está configurado.
// SMTP_HOST=json envía a "ninguna parte" (solo para pruebas): el contenido nunca se escribe en el registro.
// ============================================================================
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

export function correoConfigurado(): boolean {
  return !!env.SMTP_HOST;
}

export async function enviarCorreo(opts: { para: string; asunto: string; texto: string }): Promise<boolean> {
  if (!env.SMTP_HOST) return false;
  try {
    const transporte =
      env.SMTP_HOST === 'json'
        ? nodemailer.createTransport({ jsonTransport: true })
        : nodemailer.createTransport({
            host: env.SMTP_HOST,
            port: env.SMTP_PORT,
            secure: env.SMTP_PORT === 465,
            auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS ?? '' } : undefined,
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
          });
    await transporte.sendMail({
      from: env.SMTP_FROM ?? env.SMTP_USER ?? 'no-responder@hotel.local',
      to: opts.para,
      subject: opts.asunto,
      text: opts.texto,
    });
    return true;
  } catch (err) {
    // No se escribe el contenido del correo (lleva un código): solo el motivo técnico
    console.error('✉️  No se pudo enviar el correo:', err instanceof Error ? err.message : err);
    return false;
  }
}

/** f*******v@gmail.com — se muestra en pantalla sin revelar la dirección completa */
export function ocultarCorreo(correo: string): string {
  const [usuario = '', dominio = ''] = correo.split('@');
  if (usuario.length <= 2) return `${usuario[0] ?? ''}*@${dominio}`;
  return `${usuario[0]}${'*'.repeat(Math.min(usuario.length - 2, 8))}${usuario.at(-1)}@${dominio}`;
}
