// ============================================================================
// cuotaLimpieza.routes.ts — Cuota de limpieza dinámica por turno
// UBICACIÓN: backend/src/routes/cuotaLimpieza.routes.ts
// Regístralo en index.ts:
//   import { cuotaLimpiezaRouter } from './routes/cuotaLimpieza.routes.js';
//   app.use('/api/cuota-limpieza', cuotaLimpiezaRouter);
// ============================================================================
//
// DISEÑO: en vez de un número fijo por turno (como Mañana 1 = 13, Mañana 2 = 12,
// que sí tienen dato real confirmado), Tarde 1, Tarde 2 y Nochero calculan su
// objetivo dinámicamente: cuenta cuántas habitaciones se ensuciaron (se creó su
// limpieza_registros) dentro de la ventana horaria de ESE turno específico hoy,
// usando `turnos.hora_inicio`/`hora_fin` — no toca el ENUM turno de
// limpieza_registros ni la asignación de personal. El Nochero cruza medianoche,
// así que la condición de ventana horaria maneja ese caso aparte.
// ============================================================================

import { Router } from 'express';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { cuotaEfectiva, leerTemporadaAlta, temporadaAltaVigente } from '../utils/cuotaLimpieza.js';

export const cuotaLimpiezaRouter = Router();
cuotaLimpiezaRouter.use(requireAuth);

// GET /api/cuota-limpieza/hoy
// Devuelve, para cada turno de limpieza, el objetivo (fijo si existe en
// cuota_limpieza, dinámico si no) y cuántas se limpiaron hoy.
cuotaLimpiezaRouter.get(
  '/hoy',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id,
         t.nombre AS turno,
         t.hora_inicio,
         t.hora_fin,
         t.orden,
         cl.cantidad_objetivo AS objetivo_fijo,
         cl.cantidad_temporada_alta AS objetivo_alta,
         cl.hora_reporte_limite,
         COUNT(lr.id) AS objetivo_dinamico,
         SUM(CASE WHEN lr.estado IN ('completada_por_limpieza','validada_por_recepcion') THEN 1 ELSE 0 END) AS limpiadas
       FROM turnos t
       LEFT JOIN cuota_limpieza cl ON cl.turno_id = t.id
       LEFT JOIN limpieza_registros lr
         ON DATE(lr.fecha_creacion) = CURDATE()
         AND (
           (t.hora_inicio < t.hora_fin AND TIME(lr.fecha_creacion) BETWEEN t.hora_inicio AND t.hora_fin)
           OR
           (t.hora_inicio > t.hora_fin AND (TIME(lr.fecha_creacion) >= t.hora_inicio OR TIME(lr.fecha_creacion) <= t.hora_fin))
         )
       WHERE t.area = 'limpieza' AND t.activo = 1
       GROUP BY t.id, t.nombre, t.hora_inicio, t.hora_fin, t.orden, cl.cantidad_objetivo, cl.cantidad_temporada_alta, cl.hora_reporte_limite
       ORDER BY t.orden`
    );

    // objetivo final: usa el fijo si existe (con su valor de temporada alta cuando rige), si no el dinámico
    const vigente = temporadaAltaVigente(await leerTemporadaAlta());
    const resultado = rows.map((r) => ({
      turno_id: r.turno_id,
      turno: r.turno,
      hora_inicio: r.hora_inicio,
      hora_fin: r.hora_fin,
      hora_reporte_limite: r.hora_reporte_limite,
      objetivo: r.objetivo_fijo !== null ? cuotaEfectiva(r.objetivo_fijo, r.objetivo_alta, vigente) : r.objetivo_dinamico,
      tipo_objetivo: r.objetivo_fijo !== null ? 'fijo' : 'dinamico',
      limpiadas: Number(r.limpiadas) || 0,
    }));

    res.json(resultado);
  })
);
