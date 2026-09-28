// ============================================================================
// observaciones.routes.ts — Observaciones diarias por turno (general)
// UBICACIÓN: backend/src/routes/observaciones.routes.ts
// Regístralo en index.ts:
//   import { observacionesRouter } from './routes/observaciones.routes.js';
//   app.use('/api/observaciones', observacionesRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { formatFechaLocal, fechaOperativaTurno } from '../utils/fecha.js';

export const observacionesRouter = Router();
observacionesRouter.use(requireAuth);

const areaEnum = z.enum(['recepcion', 'limpieza', 'lavanderia']);

async function fechaOperativaDeTurno(turnoId: number): Promise<string> {
  const [turnos] = await db.query<RowDataPacket[]>(
    'SELECT hora_inicio, hora_fin FROM turnos WHERE id = ?',
    [turnoId]
  );
  const turno = turnos[0];
  if (!turno) throw new NotFoundError('Turno no encontrado');
  return fechaOperativaTurno(turno.hora_inicio, turno.hora_fin);
}

observacionesRouter.get(
  '/hoy',
  asyncHandler(async (req, res) => {
    const area = areaEnum.parse(req.query.area);
    const turnoId = Number(req.query.turno_id);
    const fecha = await fechaOperativaDeTurno(turnoId);

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT o.notas, o.actualizado_en, u.nombres AS actualizado_por_nombre
       FROM turno_observaciones_diarias o
       LEFT JOIN usuarios u ON u.id = o.actualizado_por
       WHERE o.area = ? AND o.turno_id = ? AND o.fecha = ?
       LIMIT 1`,
      [area, turnoId, fecha]
    );

    res.json(rows[0] ?? { notas: '', actualizado_en: null, actualizado_por_nombre: null });
  })
);

// GET /api/observaciones/resumen-hoy — observaciones de TODAS las áreas para
// hoy, de solo lectura. Pensado para que admin y recepción puedan ver lo que
// reportó limpieza/lavandería sin poder editarlo (eso solo lo hace cada área
// desde su propio checklist).
observacionesRouter.get(
  '/resumen-hoy',
  asyncHandler(async (_req, res) => {
    const ahora = new Date();
    const hoy = formatFechaLocal(ahora);
    const ayerDate = new Date(ahora);
    ayerDate.setDate(ayerDate.getDate() - 1);
    const ayer = formatFechaLocal(ayerDate);

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id, t.area, t.nombre AS turno_nombre,
         t.hora_inicio, t.hora_fin,
         o.fecha AS obs_fecha, o.notas, o.actualizado_en,
         u.nombres AS actualizado_por_nombre
       FROM turnos t
       LEFT JOIN turno_observaciones_diarias o
         ON o.turno_id = t.id AND o.area = t.area AND o.fecha IN (?, ?)
       LEFT JOIN usuarios u ON u.id = o.actualizado_por
       WHERE t.area IN ('recepcion', 'limpieza', 'lavanderia')
       ORDER BY FIELD(t.area, 'recepcion', 'limpieza', 'lavanderia'), t.orden`,
      [hoy, ayer]
    );

    const porTurno = new Map<number, any>();
    for (const r of rows) {
      if (!porTurno.has(r.turno_id)) {
        porTurno.set(r.turno_id, {
          turno_id: r.turno_id,
          area: r.area,
          turno_nombre: r.turno_nombre,
          fechaOperativa: fechaOperativaTurno(r.hora_inicio, r.hora_fin, ahora),
          notas: null,
          actualizado_en: null,
          actualizado_por_nombre: null,
        });
      }
      const turno = porTurno.get(r.turno_id);
      if (r.obs_fecha !== null && r.obs_fecha === turno.fechaOperativa) {
        turno.notas = r.notas;
        turno.actualizado_en = r.actualizado_en;
        turno.actualizado_por_nombre = r.actualizado_por_nombre;
      }
    }

    res.json(
      Array.from(porTurno.values())
        .filter((t) => t.notas)
        .map((t) => ({
          turno_id: t.turno_id,
          area: t.area,
          turno_nombre: t.turno_nombre,
          notas: t.notas,
          actualizado_en: t.actualizado_en,
          actualizado_por_nombre: t.actualizado_por_nombre,
        }))
    );
  })
);

const guardarSchema = z.object({
  area: areaEnum,
  turno_id: z.number().int().positive(),
  notas: z.string().max(2000),
});

observacionesRouter.post(
  '/hoy',
  asyncHandler(async (req, res) => {
    const data = guardarSchema.parse(req.body);

    // Cada área solo puede escribir sus propias observaciones (recepción no
    // debe poder editar lo que mandó limpieza o lavandería, y viceversa).
    // Admin sí puede escribir en cualquier área.
    const rol = req.user!.rol;
    const rolSecundario = (req.user as any).rol_secundario as string | null;
    const areaDeRol = (r: string | null) => (r === 'recepcionista' ? 'recepcion' : r);
    const puedeEscribir =
      rol === 'admin' || areaDeRol(rol) === data.area || areaDeRol(rolSecundario) === data.area;
    if (!puedeEscribir) {
      throw new ForbiddenError('No puedes editar las observaciones de esa área');
    }

    const fecha = await fechaOperativaDeTurno(data.turno_id);

    await db.query(
      `INSERT INTO turno_observaciones_diarias (area, turno_id, fecha, notas, actualizado_por, actualizado_en)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         notas = VALUES(notas),
         actualizado_por = VALUES(actualizado_por),
         actualizado_en = VALUES(actualizado_en)`,
      [data.area, data.turno_id, fecha, data.notas, req.user!.userId]
    );

    res.json({ ok: true });
  })
);
