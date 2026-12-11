// ============================================================================
// lavanderia.routes.ts — Módulo de Lavandería
// UBICACIÓN SUGERIDA: backend/src/routes/lavanderia.routes.ts
// Regístralo en index.ts:
//   import { lavanderiaRouter } from './routes/lavanderia.routes.js';
//   app.use('/api/lavanderia', lavanderiaRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const lavanderiaRouter = Router();
lavanderiaRouter.use(requireAuth);

// ============================================================================
// Inventario de lencería
// ============================================================================

lavanderiaRouter.get(
  '/lenceria',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM lavanderia_lenceria ORDER BY categoria, tamano, descripcion'
    );
    res.json(rows);
  })
);

const updateLenceriaSchema = z.object({
  cantidad: z.number().int().min(0),
});

lavanderiaRouter.put(
  '/lenceria/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateLenceriaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      'UPDATE lavanderia_lenceria SET cantidad = ? WHERE id = ?',
      [data.cantidad, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Ítem no encontrado');
    res.json({ ok: true });
  })
);

// ============================================================================
// Registro diario
// ============================================================================

/** Minutos que tiene el personal para corregir el registro después de guardarlo (configurable; por defecto 15) */
async function minutosDeCorreccion(): Promise<number> {
  const [r] = await db.query<RowDataPacket[]>("SELECT valor FROM configuracion_hotel WHERE clave = 'lavanderia_minutos_correccion'");
  const n = Number(r[0]?.valor);
  return Number.isFinite(n) && n >= 0 ? n : 15;
}

// Cuántos minutos tiene el personal para corregir su registro (solo el administrador lo cambia)
lavanderiaRouter.get(
  '/config-correccion',
  requireRole('admin', 'lavanderia'),
  asyncHandler(async (_req, res) => {
    res.json({ minutos: await minutosDeCorreccion() });
  })
);

lavanderiaRouter.put(
  '/config-correccion',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { minutos } = z.object({ minutos: z.number().int().min(0).max(240) }).parse(req.body);
    await db.query(
      `INSERT INTO configuracion_hotel (clave, valor, tipo, descripcion)
       VALUES ('lavanderia_minutos_correccion', ?, 'number', 'Minutos que tiene lavandería para corregir su registro del día antes de que se bloquee')
       ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
      [String(minutos)]
    );
    res.json({ ok: true, minutos });
  })
);

lavanderiaRouter.get(
  '/registro/:fecha',
  asyncHandler(async (req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, CONCAT(u.nombres, ' ', u.apellidos) AS registrado_por_nombre,
              TIMESTAMPDIFF(MINUTE, r.creado_en, NOW()) AS minutos_desde_guardado
       FROM lavanderia_registro_diario r LEFT JOIN usuarios u ON u.id = r.registrado_por
       WHERE r.fecha = ?`,
      [req.params.fecha]
    );
    res.json(rows[0] ? { ...rows[0], minutos_correccion: await minutosDeCorreccion() } : null);
  })
);

const registroSchema = z.object({
  fecha: z.string(), // YYYY-MM-DD
  sabanas_recibidas_nochero: z.number().int().min(0).nullable().optional(),
  tendido_completado: z.boolean().optional(),
  hora_tendido: z.string().nullable().optional(), // HH:MM
  agua_verificada: z.boolean().optional(),
  notas: z.string().nullable().optional(),
});

// Crea o actualiza el registro del día (upsert por fecha)
lavanderiaRouter.post(
  '/registro',
  requireRole('admin', 'lavanderia'),
  asyncHandler(async (req, res) => {
    const data = registroSchema.parse(req.body);

    // Después de guardar hay unos minutos (15 por defecto) para corregir un error de dedo. Pasado ese
    // tiempo, lo contado y marcado queda BLOQUEADO para el personal: solo el administrador lo corrige.
    // Los comentarios siempre quedan libres (ahí avisan si se equivocaron).
    const [previo] = await db.query<RowDataPacket[]>(
      'SELECT id, TIMESTAMPDIFF(MINUTE, creado_en, NOW()) AS minutos FROM lavanderia_registro_diario WHERE fecha = ?',
      [data.fecha]
    );
    const bloqueado = !!previo[0] && req.user!.rol !== 'admin' && Number(previo[0].minutos) >= (await minutosDeCorreccion());
    if (bloqueado) {
      await db.query('UPDATE lavanderia_registro_diario SET notas = ? WHERE fecha = ?', [data.notas ?? null, data.fecha]);
    } else await db.query(
      `INSERT INTO lavanderia_registro_diario
        (fecha, sabanas_recibidas_nochero, tendido_completado, hora_tendido, agua_verificada, notas, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         sabanas_recibidas_nochero = VALUES(sabanas_recibidas_nochero),
         tendido_completado = VALUES(tendido_completado),
         hora_tendido = VALUES(hora_tendido),
         agua_verificada = VALUES(agua_verificada),
         notas = VALUES(notas)`,
      [
        data.fecha,
        data.sabanas_recibidas_nochero ?? null,
        data.tendido_completado ?? false,
        data.hora_tendido ?? null,
        data.agua_verificada ?? false,
        data.notas ?? null,
        req.user!.userId,
      ]
    );

    // Lo que lavandería anota ("falta detergente"...) le llega al administrador como notificación.
    // Una por día; si borra la nota, la notificación se resuelve sola.
    const nota = (data.notas ?? '').trim();
    const diaNum = Number(data.fecha.replace(/-/g, ''));
    if (Number.isInteger(diaNum)) {
      if (nota) {
        await db.query(
          `INSERT INTO notificaciones_sistema (tipo, titulo, mensaje, prioridad, entidad_tabla, entidad_id)
           VALUES ('otro', 'Aviso de Lavandería', ?, 'advertencia', 'lavanderia_aviso', ?)
           ON DUPLICATE KEY UPDATE
             resuelta = IF(mensaje = VALUES(mensaje), resuelta, 0),
             resuelta_en = IF(mensaje = VALUES(mensaje), resuelta_en, NULL),
             creado_en = IF(mensaje = VALUES(mensaje), creado_en, NOW()),
             mensaje = VALUES(mensaje)`,
          [nota.slice(0, 500), diaNum]
        );
      } else {
        await db.query(
          "UPDATE notificaciones_sistema SET resuelta = 1, resuelta_en = NOW() WHERE entidad_tabla = 'lavanderia_aviso' AND entidad_id = ? AND resuelta = 0",
          [diaNum]
        );
      }
    }
    res.status(bloqueado ? 200 : 201).json({ ok: true, bloqueado });
  })
);

// ============================================================================
// Entrega semanal de insumos
// ============================================================================

lavanderiaRouter.get(
  '/entregas',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT e.*, CONCAT(u.nombres, ' ', u.apellidos) AS entregado_a_nombre
       FROM lavanderia_entrega_insumos e
       JOIN usuarios u ON u.id = e.entregado_a
       ORDER BY e.fecha DESC LIMIT 50`
    );
    res.json(rows);
  })
);

const entregaSchema = z.object({
  fecha: z.string(),
  detergente_kg: z.number().min(0).nullable().optional(),
  jabon_und: z.number().int().min(0).nullable().optional(),
  dawny_und: z.number().int().min(0).nullable().optional(),
  cloro_und: z.number().int().min(0).nullable().optional(),
  ayudin_ml: z.number().int().min(0).nullable().optional(),
  entregado_a: z.number().int().positive(),
});

lavanderiaRouter.post(
  '/entregas',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = entregaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO lavanderia_entrega_insumos
        (fecha, detergente_kg, jabon_und, dawny_und, cloro_und, ayudin_ml, entregado_a, entregado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.fecha,
        data.detergente_kg ?? null,
        data.jabon_und ?? null,
        data.dawny_und ?? null,
        data.cloro_und ?? null,
        data.ayudin_ml ?? null,
        data.entregado_a,
        req.user!.userId,
      ]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);
