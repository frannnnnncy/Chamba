// ============================================================================
// lavanderiaChecklist.routes.ts — Checklist diario de lavandería
// UBICACIÓN: backend/src/routes/lavanderiaChecklist.routes.ts
//
// Es un archivo NUEVO Y SEPARADO a propósito (nombre distinto a tu
// lavanderia.routes.ts existente) para no arriesgarnos a pisar las rutas
// que ya tienes ahí (entrega de insumos, inventario de lencería, etc.).
// Regístralo en index.ts con su propio prefijo:
//   import { lavanderiaChecklistRouter } from './routes/lavanderiaChecklist.routes.js';
//   app.use('/api/lavanderia-checklist', lavanderiaChecklistRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

export const lavanderiaChecklistRouter = Router();
lavanderiaChecklistRouter.use(requireAuth);

lavanderiaChecklistRouter.get(
  '/hoy',
  asyncHandler(async (_req, res) => {
    const [turnoRows] = await db.query<RowDataPacket[]>(
      `SELECT id, nombre FROM turnos WHERE area = 'lavanderia' LIMIT 1`
    );
    if (turnoRows.length === 0) {
      res.json({ turno_id: null, turno_nombre: null, items: [] });
      return;
    }
    const turno = turnoRows[0];

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         ci.id AS item_id,
         ci.clave,
         ci.etiqueta,
         COALESCE(cd.completado, 0) AS completado,
         cd.notas,
         cd.completado_en,
         u.nombres AS completado_por_nombre
       FROM lavanderia_checklist_items ci
       LEFT JOIN lavanderia_checklist_diario cd
         ON cd.item_id = ci.id AND cd.turno_id = ? AND cd.fecha = CURDATE()
       LEFT JOIN usuarios u ON u.id = cd.completado_por
       WHERE ci.activo = 1
       ORDER BY ci.orden`,
      [turno.id]
    );

    res.json({
      turno_id: turno.id,
      turno_nombre: turno.nombre,
      items: rows.map((r) => ({ ...r, completado: !!r.completado })),
    });
  })
);

const marcarLavSchema = z.object({
  turno_id: z.number().int().positive(),
  item_id: z.number().int().positive(),
  completado: z.boolean(),
  notas: z.string().max(255).nullable().optional(),
});

lavanderiaChecklistRouter.post(
  '/marcar',
  asyncHandler(async (req, res) => {
    const data = marcarLavSchema.parse(req.body);
    const hoy = new Date().toISOString().slice(0, 10);

    await db.query(
      `INSERT INTO lavanderia_checklist_diario
         (turno_id, item_id, fecha, completado, notas, completado_por, completado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         completado = VALUES(completado),
         notas = VALUES(notas),
         completado_por = VALUES(completado_por),
         completado_en = VALUES(completado_en)`,
      [
        data.turno_id,
        data.item_id,
        hoy,
        data.completado ? 1 : 0,
        data.notas ?? null,
        data.completado ? req.user!.userId : null,
        data.completado ? new Date() : null,
      ]
    );

    res.json({ ok: true });
  })
);
