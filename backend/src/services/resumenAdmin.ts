// ============================================================================
// resumenAdmin.ts — resumen diario por correo para el ADMINISTRADOR
//   · pagos recurrentes sin pagar este mes que vencen pronto (o ya vencieron)
//   · fechas de la agenda que el administrador programó con aviso por correo
// Se envía como máximo UNA vez por día (tabla avisos_correo_log) y solo si hay algo que avisar.
// ============================================================================
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { correoConfigurado, enviarCorreo } from './correo.js';
import { hoyLocal } from '../utils/fecha.js';

export interface PagoAviso { nombre: string; vence: string; dias: number; monto: number | null }
export interface EventoAviso { titulo: string; fecha: string; hora: string | null; nota: string | null; dias: number }
export interface ResumenAdmin { pagos: PagoAviso[]; eventos: EventoAviso[] }

export type MotivoSinEnvio = 'correo_no_configurado' | 'sin_destinatarios' | 'nada_que_avisar' | 'ya_enviado' | 'fallo_envio';
export interface ResultadoEnvio { enviado: boolean; motivo?: MotivoSinEnvio; pagos: number; eventos: number }

const MS_DIA = 86_400_000;
const aMs = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
/** Días de `hasta` respecto a `desde` (negativo = ya pasó) */
export const diasEntre = (desde: string, hasta: string) => Math.round((aMs(hasta) - aMs(desde)) / MS_DIA);

/** Fecha de vencimiento de un pago mensual en el mes de `hoy` (el día 31 en un mes de 30 días vence el 30) */
export function vencimientoDelMes(hoy: string, diaDelMes: number): string {
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  return `${hoy.slice(0, 7)}-${String(Math.min(diaDelMes, ultimo)).padStart(2, '0')}`;
}

export async function armarResumen(hoy: string = hoyLocal()): Promise<ResumenAdmin> {
  const [pend] = await db.query<RowDataPacket[]>(
    `SELECT p.nombre, p.dia_del_mes, p.monto_estimado, p.dias_antelacion_alerta
       FROM pagos_recurrentes p
       LEFT JOIN pagos_recurrentes_registro r ON r.pago_id = p.id AND r.mes_anio = ?
      WHERE p.activo = 1 AND r.id IS NULL
      ORDER BY p.dia_del_mes`,
    [hoy.slice(0, 7)]
  );
  const pagos: PagoAviso[] = [];
  for (const p of pend) {
    const vence = vencimientoDelMes(hoy, Number(p.dia_del_mes));
    const dias = diasEntre(hoy, vence);
    if (dias <= Number(p.dias_antelacion_alerta)) {
      pagos.push({ nombre: String(p.nombre), vence, dias, monto: p.monto_estimado === null ? null : Number(p.monto_estimado) });
    }
  }
  pagos.sort((a, b) => a.dias - b.dias);

  const [evs] = await db.query<RowDataPacket[]>(
    `SELECT titulo, fecha, TIME_FORMAT(hora, '%H:%i') AS hora, nota
       FROM agenda_eventos
      WHERE hecho = 0 AND avisar_dias IS NOT NULL
        AND fecha >= ? AND fecha <= DATE_ADD(?, INTERVAL avisar_dias DAY)
      ORDER BY fecha, hora`,
    [hoy, hoy]
  );
  const eventos: EventoAviso[] = evs.map((e) => ({
    titulo: String(e.titulo), fecha: String(e.fecha), hora: e.hora ? String(e.hora) : null,
    nota: e.nota ? String(e.nota) : null, dias: diasEntre(hoy, String(e.fecha)),
  }));
  return { pagos, eventos };
}

/** Correos de los administradores activos; si ninguno tiene correo, el de respaldo del servidor */
export async function destinatariosAdmin(): Promise<string[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT TRIM(email) AS email FROM usuarios WHERE rol = 'admin' AND activo = 1 AND email IS NOT NULL AND TRIM(email) <> ''`
  );
  const lista = rows.map((r) => String(r.email));
  if (lista.length === 0 && env.ADMIN_RECOVERY_EMAIL) lista.push(env.ADMIN_RECOVERY_EMAIL);
  return lista;
}

const cuando = (dias: number) => (dias < 0 ? `venció hace ${-dias} día${dias === -1 ? '' : 's'}` : dias === 0 ? 'HOY' : dias === 1 ? 'mañana' : `en ${dias} días`);
const fechaLarga = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });

export function redactarCorreo(r: ResumenAdmin, hoy: string, prueba = false): { asunto: string; texto: string } {
  const total = r.pagos.length + r.eventos.length;
  const lineas: string[] = [`Hotel Sol de Mayo — resumen del ${fechaLarga(hoy)}`, ''];
  if (total === 0) lineas.push('No tienes pagos ni fechas por avisar hoy.', '', 'Este es solo un correo de prueba: los avisos están funcionando.');
  if (r.pagos.length > 0) {
    lineas.push('PAGOS');
    for (const p of r.pagos) lineas.push(`• ${p.nombre}${p.monto !== null ? ` (S/ ${p.monto.toFixed(2)})` : ''} — ${cuando(p.dias)} (${p.vence})`);
    lineas.push('');
  }
  if (r.eventos.length > 0) {
    lineas.push('TUS FECHAS');
    for (const e of r.eventos) {
      lineas.push(`• ${e.titulo} — ${cuando(e.dias)}, ${fechaLarga(e.fecha)}${e.hora ? ` a las ${e.hora}` : ''}`);
      if (e.nota) lineas.push(`  ${e.nota}`);
    }
    lineas.push('');
  }
  lineas.push('Se registra o se marca como pagado desde Almacén y Compras → Compras y pagos; tus fechas, desde Administración General → Calendario.');
  const asunto = total === 0 ? 'Hotel Sol de Mayo · correo de prueba' : `Hotel Sol de Mayo · ${total} aviso${total === 1 ? '' : 's'} para hoy${prueba ? ' (prueba)' : ''}`;
  return { asunto, texto: lineas.join('\n') };
}

export async function enviarResumenDiario(opts: { forzar?: boolean; prueba?: boolean } = {}): Promise<ResultadoEnvio> {
  const hoy = hoyLocal();
  const resumen = await armarResumen(hoy);
  const base = { pagos: resumen.pagos.length, eventos: resumen.eventos.length };
  if (!correoConfigurado()) return { enviado: false, motivo: 'correo_no_configurado', ...base };
  const destinos = await destinatariosAdmin();
  if (destinos.length === 0) return { enviado: false, motivo: 'sin_destinatarios', ...base };
  if (base.pagos + base.eventos === 0 && !opts.prueba) return { enviado: false, motivo: 'nada_que_avisar', ...base };

  // Reserva el día antes de enviar (dos llamadas a la vez no mandan el correo dos veces)
  let reservado = false;
  if (!opts.prueba) {
    const [r] = await db.query<ResultSetHeader>(
      opts.forzar
        ? 'INSERT INTO avisos_correo_log (fecha, pagos, eventos) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE pagos = VALUES(pagos), eventos = VALUES(eventos), enviado_en = NOW()'
        : 'INSERT IGNORE INTO avisos_correo_log (fecha, pagos, eventos) VALUES (?, ?, ?)',
      [hoy, base.pagos, base.eventos]
    );
    if (r.affectedRows === 0) return { enviado: false, motivo: 'ya_enviado', ...base };
    reservado = true;
  }

  const { asunto, texto } = redactarCorreo(resumen, hoy, !!opts.prueba);
  let alguno = false;
  for (const para of destinos) alguno = (await enviarCorreo({ para, asunto, texto })) || alguno;
  if (!alguno) {
    // No se pudo enviar: se libera el día para que el próximo intento lo reintente
    if (reservado && !opts.forzar) await db.query('DELETE FROM avisos_correo_log WHERE fecha = ?', [hoy]);
    return { enviado: false, motivo: 'fallo_envio', ...base };
  }
  return { enviado: true, ...base };
}
