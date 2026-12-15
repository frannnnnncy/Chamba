// ============================================================================
// cron.routes.ts — disparadores para la TAREA PROGRAMADA del servidor (Plesk)
// La app en Plesk "duerme" cuando nadie entra, así que un temporizador interno no sirve:
// Plesk la despierta a la hora que elijas llamando a esta ruta con la clave en un encabezado.
//   curl -s -H "X-Cron-Token: <CRON_TOKEN>" https://hotel.lapreperu.com/api/cron/avisos
// Sin CRON_TOKEN configurado la ruta no existe (404). La clave va en el encabezado, nunca en la URL.
// ============================================================================
import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { asyncHandler } from '../utils/asyncHandler.js';
import { env } from '../config/env.js';
import { enviarResumenDiario } from '../services/resumenAdmin.js';

export const cronRouter = Router();

function claveValida(recibida: unknown): boolean {
  if (!env.CRON_TOKEN || typeof recibida !== 'string') return false;
  const a = Buffer.from(recibida);
  const b = Buffer.from(env.CRON_TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

cronRouter.get(
  '/avisos',
  asyncHandler(async (req, res) => {
    if (!env.CRON_TOKEN) { res.status(404).json({ error: 'No encontrado' }); return; }
    if (!claveValida(req.header('x-cron-token'))) { res.status(401).json({ error: 'Clave inválida' }); return; }
    res.json({ ok: true, ...(await enviarResumenDiario()) });
  })
);
