// ============================================================================
// limpiezaConfig.routes.ts — Configuración de limpieza (solo admin)
//   · turnos de limpieza con su cuota normal y de temporada alta
//   · rango de fechas de la temporada alta
//   · catálogo de observaciones rápidas (a qué área se envía cada una)
// Todo vive en la base de datos: nada va fijo en el código.
// Se monta en /api/limpieza-config.
// UBICACIÓN: backend/src/routes/limpiezaConfig.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import { leerTemporadaAlta } from '../utils/cuotaLimpieza.js';

export const limpiezaConfigRouter = Router();
limpiezaConfigRouter.use(requireAuth, requireRole('admin'));

const AVISO = 'Los cambios se aplicarán desde el siguiente turno. El avance de cuota y los reportes se recalculan automáticamente.';

const hora = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Hora inválida (usa HH:MM)');
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (usa AAAA-MM-DD)');
const cuota = z.number().int().min(1).max(200);

// ----------------------------------------------------------------------------
// GET /api/limpieza-config
// ----------------------------------------------------------------------------
limpiezaConfigRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [turnos] = await db.query<RowDataPacket[]>(
      `SELECT t.id, t.nombre, TIME_FORMAT(t.hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(t.hora_fin, '%H:%i') AS hora_fin,
              t.activo, cl.cantidad_objetivo AS cuota_normal, cl.cantidad_temporada_alta AS cuota_alta
       FROM turnos t
       LEFT JOIN cuota_limpieza cl ON cl.turno_id = t.id
       WHERE t.area = 'limpieza'
       ORDER BY t.activo DESC, t.hora_inicio, t.id`
    );
    const [observaciones] = await db.query<RowDataPacket[]>(
      'SELECT id, nombre, destino, activa FROM limpieza_obs_catalogo ORDER BY activa DESC, orden, id'
    );
    res.json({ turnos, temporada_alta: await leerTemporadaAlta(), observaciones });
  })
);

// ----------------------------------------------------------------------------
// Turnos y cuota
// ----------------------------------------------------------------------------
const turnoSchema = z
  .object({
    nombre: z.string().trim().min(1).max(50),
    hora_inicio: hora,
    hora_fin: hora,
    // Sin cuota normal el turno queda "automático": la cuota se calcula con las habitaciones que se ensucian en su horario
    cuota_normal: cuota.nullable(),
    cuota_alta: cuota.nullable().optional(),
  })
  .refine((t) => t.hora_inicio.slice(0, 5) !== t.hora_fin.slice(0, 5), {
    message: 'La hora de inicio y la de fin no pueden ser iguales',
    path: ['hora_fin'],
  })
  .refine((t) => t.cuota_normal !== null || t.cuota_alta == null, {
    message: 'No puedes poner cuota de temporada alta sin cuota normal',
    path: ['cuota_alta'],
  });

async function guardarCuota(turnoId: number, normal: number | null, alta: number | null | undefined, horaFin: string) {
  if (normal === null) {
    await db.query('DELETE FROM cuota_limpieza WHERE turno_id = ?', [turnoId]);
    return;
  }
  await db.query(
    `INSERT INTO cuota_limpieza (turno_id, cantidad_objetivo, cantidad_temporada_alta, hora_reporte_limite)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE cantidad_objetivo = VALUES(cantidad_objetivo),
       cantidad_temporada_alta = VALUES(cantidad_temporada_alta), hora_reporte_limite = VALUES(hora_reporte_limite)`,
    [turnoId, normal, alta ?? null, horaFin]
  );
}

// POST /api/limpieza-config/turnos — "+ Agregar turno"
limpiezaConfigRouter.post(
  '/turnos',
  asyncHandler(async (req, res) => {
    const d = turnoSchema.parse(req.body);
    if (d.cuota_normal === null) throw new BadRequestError('Indica la cuota normal del turno (cuántas habitaciones debe limpiar)');
    const [repetido] = await db.query<RowDataPacket[]>("SELECT id FROM turnos WHERE area = 'limpieza' AND nombre = ?", [d.nombre]);
    if (repetido.length > 0) throw new ConflictError('Ya existe un turno de limpieza con ese nombre');
    const [maximo] = await db.query<RowDataPacket[]>("SELECT COALESCE(MAX(orden), 0) AS m FROM turnos WHERE area = 'limpieza'");
    const [r] = await db.query<ResultSetHeader>(
      "INSERT INTO turnos (area, nombre, hora_inicio, hora_fin, orden) VALUES ('limpieza', ?, ?, ?, ?)",
      [d.nombre, d.hora_inicio, d.hora_fin, Number(maximo[0]?.m ?? 0) + 1]
    );
    await guardarCuota(r.insertId, d.cuota_normal, d.cuota_alta, d.hora_fin);
    res.status(201).json({ ok: true, id: r.insertId, aviso: AVISO });
  })
);

// PUT /api/limpieza-config/turnos/:id — horario, cuotas, nombre y activo
limpiezaConfigRouter.put(
  '/turnos/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = turnoSchema.and(z.object({ activo: z.boolean().optional() })).parse(req.body);
    const [t] = await db.query<RowDataPacket[]>("SELECT id FROM turnos WHERE id = ? AND area = 'limpieza'", [id]);
    if (t.length === 0) throw new NotFoundError('Turno de limpieza no encontrado');
    const [repetido] = await db.query<RowDataPacket[]>("SELECT id FROM turnos WHERE area = 'limpieza' AND nombre = ? AND id <> ?", [d.nombre, id]);
    if (repetido.length > 0) throw new ConflictError('Ya existe otro turno de limpieza con ese nombre');
    await db.query(
      'UPDATE turnos SET nombre = ?, hora_inicio = ?, hora_fin = ?, activo = COALESCE(?, activo) WHERE id = ?',
      [d.nombre, d.hora_inicio, d.hora_fin, d.activo === undefined ? null : d.activo ? 1 : 0, id]
    );
    await guardarCuota(id, d.cuota_normal, d.cuota_alta, d.hora_fin);
    res.json({ ok: true, aviso: AVISO });
  })
);

// ----------------------------------------------------------------------------
// Temporada alta: interruptor + rango de fechas
// ----------------------------------------------------------------------------
limpiezaConfigRouter.put(
  '/temporada-alta',
  asyncHandler(async (req, res) => {
    const d = z.object({ activa: z.boolean(), desde: fecha.nullable().optional(), hasta: fecha.nullable().optional() }).parse(req.body);
    if (d.activa && (!d.desde || !d.hasta)) {
      throw new BadRequestError('Indica desde y hasta qué fecha rige la temporada alta');
    }
    if (d.desde && d.hasta && d.desde > d.hasta) {
      throw new BadRequestError('La fecha de inicio no puede ser posterior a la de fin');
    }
    const valores: Array<[string, string]> = [
      ['limpieza_temporada_alta_activa', d.activa ? '1' : '0'],
      ['limpieza_temporada_alta_desde', d.desde ?? ''],
      ['limpieza_temporada_alta_hasta', d.hasta ?? ''],
    ];
    for (const [clave, valor] of valores) {
      await db.query(
        `INSERT INTO configuracion_hotel (clave, valor, tipo) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
        [clave, valor, clave.endsWith('_activa') ? 'boolean' : 'string']
      );
    }
    res.json({ ok: true, aviso: AVISO });
  })
);

// ----------------------------------------------------------------------------
// Catálogo de observaciones rápidas
// ----------------------------------------------------------------------------
const destino = z.enum(['mantenimiento', 'lavanderia', 'compras']);

// POST /api/limpieza-config/observaciones — "+ Agregar observación"
limpiezaConfigRouter.post(
  '/observaciones',
  asyncHandler(async (req, res) => {
    const d = z.object({ nombre: z.string().trim().min(2).max(60), destino }).parse(req.body);
    const [repetida] = await db.query<RowDataPacket[]>('SELECT id FROM limpieza_obs_catalogo WHERE nombre = ? AND destino = ?', [d.nombre, d.destino]);
    if (repetida.length > 0) throw new ConflictError('Esa observación ya existe para esa área');
    const [maximo] = await db.query<RowDataPacket[]>('SELECT COALESCE(MAX(orden), 0) AS m FROM limpieza_obs_catalogo');
    const [r] = await db.query<ResultSetHeader>(
      'INSERT INTO limpieza_obs_catalogo (nombre, destino, orden) VALUES (?, ?, ?)',
      [d.nombre, d.destino, Number(maximo[0]?.m ?? 0) + 1]
    );
    res.status(201).json({ ok: true, id: r.insertId, aviso: AVISO });
  })
);

// PUT /api/limpieza-config/observaciones/:id — editar, cambiar de área o desactivar
limpiezaConfigRouter.put(
  '/observaciones/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = z.object({ nombre: z.string().trim().min(2).max(60), destino, activa: z.boolean() }).parse(req.body);
    const [repetida] = await db.query<RowDataPacket[]>(
      'SELECT id FROM limpieza_obs_catalogo WHERE nombre = ? AND destino = ? AND id <> ?',
      [d.nombre, d.destino, id]
    );
    if (repetida.length > 0) throw new ConflictError('Esa observación ya existe para esa área');
    const [r] = await db.query<ResultSetHeader>(
      'UPDATE limpieza_obs_catalogo SET nombre = ?, destino = ?, activa = ? WHERE id = ?',
      [d.nombre, d.destino, d.activa ? 1 : 0, id]
    );
    if (r.affectedRows === 0) throw new NotFoundError('Observación no encontrada');
    res.json({ ok: true, aviso: AVISO });
  })
);
