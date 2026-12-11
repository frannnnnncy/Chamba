// ============================================================================
// checklistItems.routes.ts — Las tareas de cada checklist (recepción, lavandería,
// administración) las edita el administrador: agregar, renombrar y quitar.
// UBICACIÓN: backend/src/routes/checklistItems.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const checklistItemsRouter = Router();
checklistItemsRouter.use(requireAuth, requireRole('admin'));

// Lista blanca: el nombre de la tabla nunca viene del cliente
const TABLAS = {
  recepcion: 'recepcion_checklist_items',
  lavanderia: 'lavanderia_checklist_items',
  admin: 'admin_checklist_items',
  limpieza: 'limpieza_checklist_items',
} as const;
type Area = keyof typeof TABLAS;

function tablaDe(area: string): string {
  if (!(area in TABLAS)) throw new BadRequestError('Área de checklist inválida');
  return TABLAS[area as Area];
}

const etiquetaSchema = z.object({ etiqueta: z.string().trim().min(3).max(150) });

// GET /api/checklist-items/:area
checklistItemsRouter.get(
  '/:area',
  asyncHandler(async (req, res) => {
    const tabla = tablaDe(String(req.params.area));
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, etiqueta, orden FROM ${tabla} WHERE activo = 1 ORDER BY orden, id`
    );
    res.json(rows);
  })
);

// POST /api/checklist-items/:area — agrega una tarea al final
checklistItemsRouter.post(
  '/:area',
  asyncHandler(async (req, res) => {
    const tabla = tablaDe(String(req.params.area));
    const { etiqueta } = etiquetaSchema.parse(req.body);
    const [maximo] = await db.query<RowDataPacket[]>(`SELECT COALESCE(MAX(orden), 0) AS m FROM ${tabla}`);
    const clave = `tarea_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO ${tabla} (clave, etiqueta, orden) VALUES (?, ?, ?)`,
      [clave, etiqueta, Number(maximo[0]?.m ?? 0) + 1]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);

// PUT /api/checklist-items/:area/:id — cambia el texto de una tarea
checklistItemsRouter.put(
  '/:area/:id',
  asyncHandler(async (req, res) => {
    const tabla = tablaDe(String(req.params.area));
    const id = Number(req.params.id);
    const { etiqueta } = etiquetaSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE ${tabla} SET etiqueta = ? WHERE id = ? AND activo = 1`,
      [etiqueta, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarea no encontrada');
    res.json({ ok: true });
  })
);

// DELETE /api/checklist-items/:area/:id — la tarea deja de aparecer (el historial se conserva)
checklistItemsRouter.delete(
  '/:area/:id',
  asyncHandler(async (req, res) => {
    const tabla = tablaDe(String(req.params.area));
    const id = Number(req.params.id);
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE ${tabla} SET activo = 0 WHERE id = ? AND activo = 1`,
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Tarea no encontrada');
    res.json({ ok: true });
  })
);
