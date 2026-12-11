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
import { NotFoundError, BadRequestError } from '../utils/errors.js';
import { hoyLocal, formatFechaLocal, fechaOperativaTurno } from '../utils/fecha.js';

export const recepcionRouter = Router();
recepcionRouter.use(requireAuth);

// ============================================================================
// Checklist diario — cualquier recepcionista o admin puede marcar
// ============================================================================

// GET /api/recepcion/checklist/hoy — progreso de los 4 turnos, hoy
recepcionRouter.get(
  '/checklist/hoy',
  asyncHandler(async (_req, res) => {
    const ahora = new Date();
    const hoy = hoyLocal();
    const ayerDate = new Date(ahora);
    ayerDate.setDate(ayerDate.getDate() - 1);
    const ayer = formatFechaLocal(ayerDate);

    // Traemos tanto la fila de hoy como la de ayer: un turno que cruza
    // medianoche (ej. Nochero) sigue "operando" bajo la fecha de ayer hasta
    // que termina, así que no basta con filtrar por CURDATE().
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
         rcd.fecha AS diario_fecha,
         rcd.completado,
         rcd.notas,
         rcd.completado_en,
         u.nombres AS completado_por_nombre
       FROM turnos t
       CROSS JOIN recepcion_checklist_items ci
       LEFT JOIN recepcion_checklist_diario rcd
         ON rcd.turno_id = t.id AND rcd.item_id = ci.id AND rcd.fecha IN (?, ?)
       LEFT JOIN usuarios u ON u.id = rcd.completado_por
       WHERE t.area = 'recepcion' AND ci.activo = 1
       ORDER BY t.orden, ci.orden`,
      [hoy, ayer]
    );

    // Agrupar por turno para que el frontend reciba una tarjeta por turno,
    // quedándonos por cada ítem con la fila de su fecha operativa (no CURDATE()).
    const porTurno = new Map<number, any>();
    for (const r of rows) {
      if (!porTurno.has(r.turno_id)) {
        porTurno.set(r.turno_id, {
          turno_id: r.turno_id,
          turno_nombre: r.turno_nombre,
          hora_inicio: r.hora_inicio,
          hora_fin: r.hora_fin,
          fechaOperativa: fechaOperativaTurno(r.hora_inicio, r.hora_fin, ahora),
          itemsMap: new Map<number, any>(),
        });
      }
      const turno = porTurno.get(r.turno_id);
      const esFilaOperativa = r.diario_fecha !== null && r.diario_fecha === turno.fechaOperativa;
      if (esFilaOperativa || !turno.itemsMap.has(r.item_id)) {
        turno.itemsMap.set(r.item_id, {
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

    res.json(
      Array.from(porTurno.values()).map((t) => ({
        turno_id: t.turno_id,
        turno_nombre: t.turno_nombre,
        hora_inicio: t.hora_inicio,
        hora_fin: t.hora_fin,
        items: Array.from(t.itemsMap.values()),
      }))
    );
  })
);

const marcarSchema = z.object({
  turno_id: z.number().int().positive(),
  item_id: z.number().int().positive(),
  completado: z.boolean(),
  notas: z.string().max(255).nullable().optional(),
});

// POST /api/recepcion/checklist/marcar — marca/desmarca un ítem del turno en curso
recepcionRouter.post(
  '/checklist/marcar',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const data = marcarSchema.parse(req.body);

    const [turnos] = await db.query<RowDataPacket[]>(
      'SELECT hora_inicio, hora_fin FROM turnos WHERE id = ?',
      [data.turno_id]
    );
    const turno = turnos[0];
    if (!turno) throw new NotFoundError('Turno no encontrado');
    const fecha = fechaOperativaTurno(turno.hora_inicio, turno.hora_fin);

    // El personal solo marca las tareas del turno que está en curso (la administración puede marcar cualquiera)
    if (req.user!.rol !== 'admin') {
      const ahora = new Date();
      const min = ahora.getHours() * 60 + ahora.getMinutes();
      const aMin = (h: string) => Number(String(h).slice(0, 2)) * 60 + Number(String(h).slice(3, 5));
      const ini = aMin(turno.hora_inicio);
      const fin = aMin(turno.hora_fin);
      const enCurso = ini <= fin ? min >= ini && min < fin : min >= ini || min < fin;
      if (!enCurso) {
        throw new BadRequestError('Este turno no está en curso: solo puedes marcar las tareas de tu turno actual.');
      }
    }

    // Lo que ya quedó guardado no se desmarca ni se vuelve a editar: solo la administración lo corrige
    const [previo] = await db.query<RowDataPacket[]>(
      'SELECT completado FROM recepcion_checklist_diario WHERE turno_id = ? AND item_id = ? AND fecha = ?',
      [data.turno_id, data.item_id, fecha]
    );
    if (Number(previo[0]?.completado) === 1 && req.user!.rol !== 'admin') {
      throw new BadRequestError('Esta tarea ya quedó guardada y no se puede cambiar. Si hay un error, avisa a la administración.');
    }
    // El inventario de papel, jabón y toalla no es un simple "check": exige las cantidades contadas
    const [item] = await db.query<RowDataPacket[]>('SELECT clave FROM recepcion_checklist_items WHERE id = ?', [data.item_id]);
    if (item[0]?.clave === 'inventario_papel_jabon_toalla' && data.completado && !(data.notas ?? '').trim()) {
      throw new BadRequestError('Anota las cantidades de papel, jabón y toalla que contaste.');
    }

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
