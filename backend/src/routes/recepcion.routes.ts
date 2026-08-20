// ============================================================================
// recepcion.routes.ts — Checklist diario de recepción + Reportes semanales
// UBICACIÓN: backend/src/routes/recepcion.routes.ts
// Regístralo en index.ts:
//   import { recepcionRouter } from './routes/recepcion.routes.js';
//   app.use('/api/recepcion', recepcionRouter);
// ============================================================================
//
// Cubre el gap del documento de administración: "VERIFICAR RECEPCIONISTAS...
// REPORTES SEMANAL SEGÚN EL TURNO... YA AGREGADO EN LIMPIEZA, FALTA PARA
// RECEPCION" — mismo patrón que Cuadro 2 de limpieza, aplicado a recepción.
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const recepcionRouter = Router();
recepcionRouter.use(requireAuth);

// ============================================================================
// Checklist diario — cualquier recepcionista o admin puede marcar
// ============================================================================

// GET /api/recepcion/checklist/hoy — progreso de los 4 turnos, hoy
recepcionRouter.get(
  '/checklist/hoy',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id,
         t.nombre AS turno_nombre,
         t.hora_inicio,
         t.hora_fin,
         ci.id AS item_id,
         ci.clave,
         ci.etiqueta,
         ci.orden,
         COALESCE(rcd.completado, 0) AS completado,
         rcd.notas,
         rcd.completado_en,
         u.nombres AS completado_por_nombre
       FROM turnos t
       CROSS JOIN recepcion_checklist_items ci
       LEFT JOIN recepcion_checklist_diario rcd
         ON rcd.turno_id = t.id AND rcd.item_id = ci.id AND rcd.fecha = CURDATE()
       LEFT JOIN usuarios u ON u.id = rcd.completado_por
       WHERE t.area = 'recepcion' AND ci.activo = 1
       ORDER BY t.orden, ci.orden`
    );

    // Agrupar por turno para que el frontend reciba una tarjeta por turno
    const porTurno = new Map<number, any>();
    for (const r of rows) {
      if (!porTurno.has(r.turno_id)) {
        porTurno.set(r.turno_id, {
          turno_id: r.turno_id,
          turno_nombre: r.turno_nombre,
          hora_inicio: r.hora_inicio,
          hora_fin: r.hora_fin,
          items: [],
        });
      }
      porTurno.get(r.turno_id).items.push({
        item_id: r.item_id,
        clave: r.clave,
        etiqueta: r.etiqueta,
        completado: !!r.completado,
        notas: r.notas,
        completado_en: r.completado_en,
        completado_por_nombre: r.completado_por_nombre,
      });
    }

    res.json(Array.from(porTurno.values()));
  })
);

const marcarSchema = z.object({
  turno_id: z.number().int().positive(),
  item_id: z.number().int().positive(),
  completado: z.boolean(),
  notas: z.string().max(255).nullable().optional(),
});

// POST /api/recepcion/checklist/marcar — marca/desmarca un ítem de hoy
recepcionRouter.post(
  '/checklist/marcar',
  asyncHandler(async (req, res) => {
    const data = marcarSchema.parse(req.body);
    const hoy = new Date().toISOString().slice(0, 10);

    await db.query(
      `INSERT INTO recepcion_checklist_diario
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

// ============================================================================
// Reportes semanales — SOLO admin (verificación de desempeño)
// ============================================================================

// GET /api/recepcion/reportes-semanales?semana=YYYY-MM-DD (lunes de la semana)
recepcionRouter.get(
  '/reportes-semanales',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const semana = typeof req.query.semana === 'string' ? req.query.semana : null;

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, u.nombres AS recepcionista_nombre, u.apellidos AS recepcionista_apellidos,
              t.nombre AS turno_nombre, a.nombres AS admin_nombre
       FROM recepcion_reportes_semanales r
       JOIN usuarios u ON u.id = r.usuario_id
       JOIN turnos t ON t.id = r.turno_id
       JOIN usuarios a ON a.id = r.creado_por
       ${semana ? 'WHERE r.semana_inicio = ?' : ''}
       ORDER BY r.semana_inicio DESC, t.orden`,
      semana ? [semana] : []
    );
    res.json(rows);
  })
);

const reporteSchema = z.object({
  usuario_id: z.number().int().positive(),
  turno_id: z.number().int().positive(),
  semana_inicio: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato esperado: YYYY-MM-DD (lunes)'),
  observaciones: z.string().max(2000).nullable().optional(),
});

// POST /api/recepcion/reportes-semanales — crear o actualizar (upsert por semana+usuario)
recepcionRouter.post(
  '/reportes-semanales',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = reporteSchema.parse(req.body);

    await db.query(
      `INSERT INTO recepcion_reportes_semanales
         (usuario_id, turno_id, semana_inicio, observaciones, creado_por)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         turno_id = VALUES(turno_id),
         observaciones = VALUES(observaciones),
         creado_por = VALUES(creado_por)`,
      [data.usuario_id, data.turno_id, data.semana_inicio, data.observaciones ?? null, req.user!.userId]
    );

    res.status(201).json({ ok: true });
  })
);

recepcionRouter.delete(
  '/reportes-semanales/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `DELETE FROM recepcion_reportes_semanales WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Reporte no encontrado');
    res.json({ ok: true });
  })
);
