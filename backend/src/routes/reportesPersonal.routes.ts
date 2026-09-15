// ============================================================================
// reportesPersonal.routes.ts — Registro de sesión por turno + reporte de
// rendimiento con productividad real (ventas de recepción, habitaciones
// limpiadas, checklist de lavandería, etc.)
// UBICACIÓN: backend/src/routes/reportesPersonal.routes.ts
// Regístralo en index.ts:
//   import { reportesPersonalRouter } from './routes/reportesPersonal.routes.js';
//   app.use('/api/reportes-personal', reportesPersonalRouter);
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const reportesPersonalRouter = Router();
reportesPersonalRouter.use(requireAuth);

const diasSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

reportesPersonalRouter.post(
  '/registrar-sesion',
  asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    const ahora = new Date();
    const horaActual = ahora.toTimeString().slice(0, 8);
    const hoyDiaSemana = diasSemana[ahora.getDay()];
    const hoy = ahora.toISOString().slice(0, 10);

    const [turnos] = await db.query<RowDataPacket[]>(
      `SELECT p.turno_id, t.area, t.hora_inicio, t.hora_fin
       FROM personal_asignacion_turno p
       JOIN turnos t ON t.id = p.turno_id
       WHERE p.usuario_id = ?
         AND (p.dia_semana IS NULL OR p.dia_semana = ?)`,
      [userId, hoyDiaSemana]
    );

    const turnoActual = turnos.find((t) => {
      const cruza = t.hora_inicio > t.hora_fin;
      return cruza
        ? horaActual >= t.hora_inicio || horaActual <= t.hora_fin
        : horaActual >= t.hora_inicio && horaActual <= t.hora_fin;
    });

    if (!turnoActual) {
      res.json({ registrado: false });
      return;
    }

    await db.query(
      `INSERT INTO turno_sesiones (usuario_id, turno_id, area, fecha, hora_login, hora_ultima_actividad)
       VALUES (?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE hora_ultima_actividad = NOW()`,
      [userId, turnoActual.turno_id, turnoActual.area, hoy]
    );

    res.json({ registrado: true, turno_id: turnoActual.turno_id, area: turnoActual.area });
  })
);

reportesPersonalRouter.get(
  '/detalle',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const fechaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
    const fecha = fechaSchema.parse(req.query.fecha ?? new Date().toISOString().slice(0, 10));

    const [sesiones] = await db.query<RowDataPacket[]>(
      `SELECT
         s.usuario_id, CONCAT(u.nombres, ' ', u.apellidos) AS nombre,
         s.turno_id, t.nombre AS turno_nombre, s.area,
         s.hora_login, s.hora_ultima_actividad, t.hora_inicio, t.hora_fin
       FROM turno_sesiones s
       JOIN usuarios u ON u.id = s.usuario_id
       JOIN turnos t ON t.id = s.turno_id
       WHERE s.fecha = ?
       ORDER BY t.orden`,
      [fecha]
    );

    const resultado = [];
    for (const s of sesiones) {
      let productividad: Record<string, unknown> = {};

      if (s.area === 'recepcion') {
        const [ventas] = await db.query<RowDataPacket[]>(
          `SELECT
             COALESCE((SELECT SUM(monto) FROM cobros WHERE anulado = 0 AND DATE(fecha) = ?
               AND recepcionista_id = ?), 0)
             +
             COALESCE((SELECT SUM(subtotal) FROM ventas_productos WHERE DATE(fecha_venta) = ?
               AND vendido_por_usuario_id = ?), 0) AS total_generado`,
          [fecha, s.usuario_id, fecha, s.usuario_id]
        );
        const [check] = await db.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS total, SUM(completado) AS hechos
           FROM recepcion_checklist_diario WHERE turno_id = ? AND fecha = ?`,
          [s.turno_id, fecha]
        );
        productividad = {
          monto_generado: Number(ventas[0]?.total_generado ?? 0),
          checklist_hechos: Number(check[0]?.hechos ?? 0),
          checklist_total: Number(check[0]?.total ?? 0),
        };
      } else if (s.area === 'limpieza') {
        const [habs] = await db.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS habitaciones_limpiadas
           FROM limpieza_registros
           WHERE empleado_limpieza_id = ? AND DATE(fecha_creacion) = ?
             AND estado IN ('completada_por_limpieza','validada_por_recepcion')`,
          [s.usuario_id, fecha]
        );
        productividad = {
          habitaciones_limpiadas: Number(habs[0]?.habitaciones_limpiadas ?? 0),
        };
      } else if (s.area === 'lavanderia') {
        const [check] = await db.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS total, SUM(completado) AS hechos
           FROM lavanderia_checklist_diario WHERE turno_id = ? AND fecha = ?`,
          [s.turno_id, fecha]
        );
        productividad = {
          checklist_hechos: Number(check[0]?.hechos ?? 0),
          checklist_total: Number(check[0]?.total ?? 0),
        };
      }

      resultado.push({
        usuario_id: s.usuario_id,
        nombre: s.nombre,
        area: s.area,
        turno_nombre: s.turno_nombre,
        hora_login: s.hora_login,
        hora_ultima_actividad: s.hora_ultima_actividad,
        hora_inicio_turno: s.hora_inicio,
        hora_fin_turno: s.hora_fin,
        ...productividad,
      });
    }

    res.json(resultado);
  })
);
