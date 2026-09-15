// ============================================================================
// comunicados.routes.ts — Comunicados programables del admin hacia el personal
// UBICACIÓN: backend/src/routes/comunicados.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const comunicadosRouter = Router();
comunicadosRouter.use(requireAuth);

const rolDestinoEnum = z.enum(['admin', 'recepcionista', 'limpieza', 'lavanderia', 'todos']);

// GET /api/comunicados — lista completa (admin), con los roles destino de cada uno
comunicadosRouter.get(
  '/',
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         c.id, c.titulo, c.mensaje, c.fecha_desde, c.fecha_hasta, c.activo, c.creado_en,
         CONCAT(u.nombres, ' ', u.apellidos) AS creado_por_nombre,
         GROUP_CONCAT(d.rol ORDER BY d.rol) AS roles
       FROM comunicados c
       JOIN usuarios u ON u.id = c.creado_por
       LEFT JOIN comunicados_destinatarios d ON d.comunicado_id = c.id
       GROUP BY c.id
       ORDER BY c.fecha_desde DESC`
    );
    const data = rows.map((r) => ({ ...r, roles: r.roles ? String(r.roles).split(',') : [] }));
    res.json(data);
  })
);

// GET /api/comunicados/activos — los vigentes para el rol del usuario autenticado
comunicadosRouter.get(
  '/activos',
  asyncHandler(async (req, res) => {
    const rol = req.user!.rol;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT DISTINCT c.id, c.titulo, c.mensaje, c.fecha_desde, c.fecha_hasta
       FROM comunicados c
       JOIN comunicados_destinatarios d ON d.comunicado_id = c.id
       WHERE c.activo = 1
         AND c.fecha_desde <= NOW()
         AND (c.fecha_hasta IS NULL OR c.fecha_hasta >= NOW())
         AND d.rol IN (?, 'todos')
       ORDER BY c.fecha_desde DESC`,
      [rol]
    );
    res.json(rows);
  })
);

const comunicadoSchema = z.object({
  titulo: z.string().min(3).max(150),
  mensaje: z.string().min(3).max(2000),
  fecha_desde: z.string().min(1),
  fecha_hasta: z.string().min(1).nullable().optional(),
  roles: z.array(rolDestinoEnum).min(1),
});

comunicadosRouter.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = comunicadoSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO comunicados (titulo, mensaje, fecha_desde, fecha_hasta, creado_por)
       VALUES (?, ?, ?, ?, ?)`,
      [data.titulo, data.mensaje, data.fecha_desde, data.fecha_hasta || null, req.user!.userId]
    );
    const comunicadoId = result.insertId;
    for (const rol of data.roles) {
      await db.query(
        `INSERT INTO comunicados_destinatarios (comunicado_id, rol) VALUES (?, ?)`,
        [comunicadoId, rol]
      );
    }
    res.status(201).json({ ok: true, id: comunicadoId });
  })
);

comunicadosRouter.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = comunicadoSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE comunicados SET titulo = ?, mensaje = ?, fecha_desde = ?, fecha_hasta = ?
       WHERE id = ?`,
      [data.titulo, data.mensaje, data.fecha_desde, data.fecha_hasta || null, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Comunicado no encontrado');

    await db.query(`DELETE FROM comunicados_destinatarios WHERE comunicado_id = ?`, [id]);
    for (const rol of data.roles) {
      await db.query(
        `INSERT INTO comunicados_destinatarios (comunicado_id, rol) VALUES (?, ?)`,
        [id, rol]
      );
    }
    res.json({ ok: true });
  })
);

// DELETE /api/comunicados/:id — cancela (soft delete, igual que tarifas_horas_salida)
comunicadosRouter.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE comunicados SET activo = 0 WHERE id = ?`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Comunicado no encontrado');
    res.json({ ok: true });
  })
);
