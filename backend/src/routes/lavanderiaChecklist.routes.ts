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
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';
import { formatFechaLocal, fechaOperativaTurno } from '../utils/fecha.js';

export const lavanderiaChecklistRouter = Router();
lavanderiaChecklistRouter.use(requireAuth);

lavanderiaChecklistRouter.get(
  '/hoy',
  asyncHandler(async (_req, res) => {
    const [turnoRows] = await db.query<RowDataPacket[]>(
      `SELECT id, nombre, hora_inicio, hora_fin FROM turnos WHERE area = 'lavanderia' LIMIT 1`
    );
    const turno = turnoRows[0];
    if (!turno) {
      res.json({ turno_id: null, turno_nombre: null, items: [] });
      return;
    }

    const ahora = new Date();
    const hoy = formatFechaLocal(ahora);
    const ayerDate = new Date(ahora);
    ayerDate.setDate(ayerDate.getDate() - 1);
    const ayer = formatFechaLocal(ayerDate);
    const fechaOperativa = fechaOperativaTurno(turno.hora_inicio, turno.hora_fin, ahora);

    // Traemos hoy y ayer: si el turno cruza medianoche sigue "operando" bajo
    // la fecha de ayer hasta que termina; filtrar solo por CURDATE() hacía
    // que el checklist se viera vacío apenas pasaba la medianoche.
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         ci.id AS item_id,
         ci.clave,
         ci.etiqueta,
         cd.fecha AS diario_fecha,
         cd.completado,
         cd.notas,
         cd.completado_en,
         u.nombres AS completado_por_nombre
       FROM lavanderia_checklist_items ci
       LEFT JOIN lavanderia_checklist_diario cd
         ON cd.item_id = ci.id AND cd.turno_id = ? AND cd.fecha IN (?, ?)
       LEFT JOIN usuarios u ON u.id = cd.completado_por
       WHERE ci.activo = 1
       ORDER BY ci.orden`,
      [turno.id, hoy, ayer]
    );

    const itemsMap = new Map<number, any>();
    for (const r of rows) {
      const esFilaOperativa = r.diario_fecha !== null && r.diario_fecha === fechaOperativa;
      if (esFilaOperativa || !itemsMap.has(r.item_id)) {
        itemsMap.set(r.item_id, {
          item_id: r.item_id,
          clave: r.clave,
          etiqueta: r.etiqueta,
          completado: esFilaOperativa ? !!r.completado : false,
          notas: esFilaOperativa ? r.notas : null,
          completado_en: esFilaOperativa ? r.completado_en : null,
          completado_por_nombre: esFilaOperativa ? r.completado_por_nombre : null,
        });
      }
    }

    res.json({
      turno_id: turno.id,
      turno_nombre: turno.nombre,
      items: Array.from(itemsMap.values()),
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
  requireRole('admin', 'lavanderia'),
  asyncHandler(async (req, res) => {
    const data = marcarLavSchema.parse(req.body);

    const [turnos] = await db.query<RowDataPacket[]>(
      'SELECT hora_inicio, hora_fin FROM turnos WHERE id = ?',
      [data.turno_id]
    );
    const turno = turnos[0];
    if (!turno) throw new NotFoundError('Turno no encontrado');
    const fecha = fechaOperativaTurno(turno.hora_inicio, turno.hora_fin);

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
        fecha,
        data.completado ? 1 : 0,
        data.notas ?? null,
        data.completado ? req.user!.userId : null,
        data.completado ? new Date() : null,
      ]
    );

    res.json({ ok: true });
  })
);
