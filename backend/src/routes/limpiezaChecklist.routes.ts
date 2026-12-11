// ============================================================================
// limpiezaChecklist.routes.ts — Actividades del día del personal de limpieza + su productividad
//   GET  /api/limpieza-checklist/hoy      las actividades de hoy (hechas / pendientes) y la productividad
//   POST /api/limpieza-checklist/marcar   marcar o desmarcar una actividad (limpieza o admin)
// Las actividades las edita el admin en /api/checklist-items/limpieza.
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';
import { hoyLocal } from '../utils/fecha.js';

export const limpiezaChecklistRouter = Router();
limpiezaChecklistRouter.use(requireAuth);

limpiezaChecklistRouter.get(
  '/hoy',
  requireRole('admin', 'limpieza', 'recepcionista'),
  asyncHandler(async (_req, res) => {
    const hoy = hoyLocal();
    const [items] = await db.query<RowDataPacket[]>(
      `SELECT i.id AS item_id, i.clave, i.etiqueta,
              COALESCE(d.completado, 0) AS completado, d.completado_en,
              CONCAT(u.nombres, ' ', u.apellidos) AS completado_por_nombre
       FROM limpieza_checklist_items i
       LEFT JOIN limpieza_checklist_diario d ON d.item_id = i.id AND d.fecha = ?
       LEFT JOIN usuarios u ON u.id = d.completado_por
       WHERE i.activo = 1
       ORDER BY i.orden, i.id`,
      [hoy]
    );

    // Productividad de hoy: habitaciones que terminó cada trabajadora (por el día en que terminó)
    const [personas] = await db.query<RowDataPacket[]>(
      `SELECT lr.empleado_limpieza_id AS usuario_id, CONCAT(u.nombres, ' ', u.apellidos) AS nombre,
              COUNT(*) AS limpiadas,
              MIN(COALESCE(lr.fecha_fin_limpieza, lr.fecha_creacion)) AS primera,
              MAX(COALESCE(lr.fecha_fin_limpieza, lr.fecha_creacion)) AS ultima
       FROM limpieza_registros lr
       JOIN usuarios u ON u.id = lr.empleado_limpieza_id
       WHERE DATE(COALESCE(lr.fecha_fin_limpieza, lr.fecha_creacion)) = ?
         AND lr.estado IN ('completada_por_limpieza', 'validada_por_recepcion')
       GROUP BY lr.empleado_limpieza_id, u.nombres, u.apellidos
       ORDER BY limpiadas DESC`,
      [hoy]
    );
    const [pend] = await db.query<RowDataPacket[]>(
      `SELECT SUM(estado_limpieza IN ('sucia', 'en_limpieza')) AS por_limpiar,
              SUM(estado_limpieza = 'limpieza_pendiente_validacion') AS por_validar
       FROM habitaciones WHERE activo = TRUE`
    );
    const limpiadas = personas.reduce((a, p) => a + Number(p.limpiadas), 0);

    res.json({
      fecha: hoy,
      items: items.map((i) => ({ ...i, completado: Number(i.completado) === 1 })),
      productividad: {
        habitaciones_limpiadas: limpiadas,
        por_limpiar: Number(pend[0]?.por_limpiar ?? 0),
        por_validar: Number(pend[0]?.por_validar ?? 0),
        por_persona: personas.map((p) => ({
          usuario_id: p.usuario_id, nombre: p.nombre, limpiadas: Number(p.limpiadas), primera: p.primera, ultima: p.ultima,
        })),
      },
    });
  })
);

const marcarSchema = z.object({ item_id: z.number().int().positive(), completado: z.boolean() });

limpiezaChecklistRouter.post(
  '/marcar',
  requireRole('admin', 'limpieza'),
  asyncHandler(async (req, res) => {
    const { item_id, completado } = marcarSchema.parse(req.body);
    const [it] = await db.query<RowDataPacket[]>('SELECT id FROM limpieza_checklist_items WHERE id = ? AND activo = 1', [item_id]);
    if (it.length === 0) throw new NotFoundError('Actividad no encontrada');
    await db.query(
      `INSERT INTO limpieza_checklist_diario (item_id, fecha, completado, completado_por, completado_en)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE completado = VALUES(completado), completado_por = VALUES(completado_por), completado_en = VALUES(completado_en)`,
      [item_id, hoyLocal(), completado ? 1 : 0, completado ? req.user!.userId : null, completado ? new Date() : null]
    );
    res.json({ ok: true });
  })
);
