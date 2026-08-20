// ============================================================================
// turnos.routes.ts — "Mi turno" (solo lectura, filtrado por rol)
// UBICACIÓN: backend/src/routes/turnos.routes.ts
// Regístralo en index.ts:
//   import { turnosRouter } from './routes/turnos.routes.js';
//   app.use('/api/turnos', turnosRouter);
// ============================================================================
//
// Distinto de /api/personal/turnos (que es admin-only y sirve para editar).
// Este endpoint es de SOLO LECTURA y cualquier usuario autenticado puede
// verlo, pero cada rol ve solo lo que le corresponde:
//   - limpieza      -> solo turnos de área 'limpieza'
//   - lavanderia    -> solo turnos de área 'lavanderia'
//   - recepcionista -> turnos de 'limpieza' Y 'lavanderia' (para coordinar
//                       cambios de turno), pero nunca puede editarlos
//   - admin         -> todos (aunque admin ya tiene su propia vista editable
//                       en /api/personal/turnos)
// ============================================================================

import { Router } from 'express';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth } from '../middleware/auth.js';

export const turnosRouter = Router();
turnosRouter.use(requireAuth);

turnosRouter.get(
  '/mi-equipo',
  asyncHandler(async (req, res) => {
    const rol = req.user!.rol;
    const rolSecundario = (req.user as any).rol_secundario as string | null;

    let areas: string[];
    if (rol === 'admin') {
      areas = ['limpieza', 'lavanderia', 'recepcion'];
    } else if (rol === 'recepcionista') {
      areas = ['limpieza', 'lavanderia'];
    } else if (rol === 'limpieza' || rolSecundario === 'limpieza') {
      areas = rolSecundario === 'lavanderia' || rol === 'lavanderia' ? ['limpieza', 'lavanderia'] : ['limpieza'];
    } else if (rol === 'lavanderia' || rolSecundario === 'lavanderia') {
      areas = ['lavanderia'];
    } else {
      areas = [rol];
    }

    const placeholders = areas.map(() => '?').join(',');
    const diasSemana = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    const hoyDiaSemana = diasSemana[new Date().getDay()];

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id, t.area, t.nombre, t.hora_inicio, t.hora_fin, t.orden,
         GROUP_CONCAT(
           DISTINCT CONCAT(u.nombres, ' ', u.apellidos,
             IF(p.es_titular = 0, ' (suplente)', ''))
           ORDER BY p.es_titular DESC SEPARATOR ', '
         ) AS personal_asignado,
         MAX(CASE WHEN p.usuario_id = ? AND p.es_titular = 1 THEN 1 ELSE 0 END) AS soy_titular,
         MAX(CASE WHEN p.usuario_id = ? AND p.es_titular = 0
                    AND (p.dia_semana IS NULL OR p.dia_semana = ?) THEN 1 ELSE 0 END) AS soy_suplente_hoy
       FROM turnos t
       LEFT JOIN personal_asignacion_turno p ON p.turno_id = t.id
       LEFT JOIN usuarios u ON u.id = p.usuario_id
       WHERE t.area IN (${placeholders})
       GROUP BY t.id, t.area, t.nombre, t.hora_inicio, t.hora_fin, t.orden
       ORDER BY FIELD(t.area, 'limpieza', 'lavanderia', 'recepcion'), t.orden`,
      [req.user!.userId, req.user!.userId, hoyDiaSemana, ...areas]
    );

    const resultado = rows.map((r) => ({
      ...r,
      soy_titular: !!r.soy_titular,
      soy_suplente_hoy: !!r.soy_suplente_hoy,
    }));

    res.json(resultado);
  })
);
