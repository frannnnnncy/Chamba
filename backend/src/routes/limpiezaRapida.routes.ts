// ============================================================================
// limpiezaRapida.routes.ts — "Registrar limpieza de habitación" en pocos toques
//   · GET  /api/limpieza/mi-turno            las habitaciones asignadas a la trabajadora en su turno
//   · POST /api/limpieza/registrar-rapida    registra una habitación como limpia (con validaciones)
//   · asignaciones: recepción/admin reparten las habitaciones de cada turno
//   · observaciones: catálogo de chips y lo que se envió a Mantenimiento, Lavandería o Compras
// Reutiliza limpieza_registros (y su trigger, que actualiza el mapa de recepción), turnos,
// cuota_limpieza y personal_asignacion_turno. Se monta en /api/limpieza.
// UBICACIÓN: backend/src/routes/limpiezaRapida.routes.ts
// ============================================================================

import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { emitToRoom } from '../sockets/index.js';
import {
  cuotaEfectiva,
  enHorarioDeTurno,
  leerTemporadaAlta,
  temporadaAltaVigente,
  turnoEnumPorHora,
} from '../utils/cuotaLimpieza.js';

export const limpiezaRapidaRouter = Router();
limpiezaRapidaRouter.use(requireAuth);

type Destino = 'mantenimiento' | 'lavanderia' | 'compras';
const DESTINO_LABEL: Record<Destino, string> = {
  mantenimiento: 'Mantenimiento',
  lavanderia: 'Lavandería',
  compras: 'Compras',
};

// ----------------------------------------------------------------------------
// Utilidades
// ----------------------------------------------------------------------------

async function ahoraServidor() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS hoy, TIME_FORMAT(NOW(), '%H:%i:%s') AS hora"
  );
  const hora = String(rows[0]?.hora);
  return { hoy: String(rows[0]?.hoy), hora, hhmm: hora.slice(0, 5) };
}

interface TurnoLimpieza {
  id: number;
  nombre: string;
  hora_inicio: string;
  hora_fin: string;
}

/** Condición SQL: la asignación es de la trabajadora (directa, o del turno sin trabajadora si ella pertenece a ese turno) */
const VISIBLE_PARA_USUARIO = `(a.usuario_id = ? OR (a.usuario_id IS NULL AND EXISTS (
  SELECT 1 FROM personal_asignacion_turno p WHERE p.turno_id = a.turno_id AND p.usuario_id = ?)))`;

async function turnosDeHoy(usuarioId: number, hoy: string): Promise<TurnoLimpieza[]> {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT t.id, t.nombre, t.hora_inicio, t.hora_fin
     FROM limpieza_asignaciones a
     JOIN turnos t ON t.id = a.turno_id AND t.area = 'limpieza' AND t.activo = 1
     WHERE a.fecha = ? AND ${VISIBLE_PARA_USUARIO}
     ORDER BY t.hora_inicio`,
    [hoy, usuarioId, usuarioId]
  );
  return rows as TurnoLimpieza[];
}

function elegirTurno(turnos: TurnoLimpieza[], hora: string): { turno: TurnoLimpieza; enHorario: boolean } | null {
  const vigente = turnos.find((t) => enHorarioDeTurno(t.hora_inicio, t.hora_fin, hora));
  if (vigente) return { turno: vigente, enHorario: true };
  const primero = turnos[0];
  return primero ? { turno: primero, enHorario: false } : null;
}

async function cuotaDelTurno(turnoId: number, totalAsignadas: number): Promise<{ objetivo: number; alta: boolean }> {
  const [rows] = await db.query<RowDataPacket[]>(
    'SELECT cantidad_objetivo, cantidad_temporada_alta FROM cuota_limpieza WHERE turno_id = ?',
    [turnoId]
  );
  const vigente = temporadaAltaVigente(await leerTemporadaAlta());
  const objetivo = cuotaEfectiva(
    rows[0] ? Number(rows[0].cantidad_objetivo) : null,
    rows[0]?.cantidad_temporada_alta != null ? Number(rows[0].cantidad_temporada_alta) : null,
    vigente
  );
  return { objetivo: objetivo ?? totalAsignadas, alta: vigente && rows[0]?.cantidad_temporada_alta != null };
}

const hhmm = (t: string) => String(t).slice(0, 5);

// ----------------------------------------------------------------------------
// GET /api/limpieza/mi-turno
// ----------------------------------------------------------------------------
limpiezaRapidaRouter.get(
  '/mi-turno',
  requireRole('limpieza'),
  asyncHandler(async (req, res) => {
    const usuarioId = req.user!.userId;
    const { hoy, hora, hhmm: horaCorta } = await ahoraServidor();

    const elegido = elegirTurno(await turnosDeHoy(usuarioId, hoy), hora);
    if (!elegido) {
      res.json({
        fecha: hoy, hora: horaCorta, turno: null, en_horario: false, habitaciones: [],
        cuota: null, avance: 0,
        mensaje: 'Todavía no tienes habitaciones asignadas hoy. Pide a recepción que te asigne tu turno.',
      });
      return;
    }
    const { turno, enHorario } = elegido;

    const [asignadas] = await db.query<RowDataPacket[]>(
      `SELECT a.id AS asignacion_id, a.habitacion_id, h.numero, h.piso, h.tipo, h.estado_ocupacion
       FROM limpieza_asignaciones a
       JOIN habitaciones h ON h.id = a.habitacion_id
       WHERE a.fecha = ? AND a.turno_id = ? AND ${VISIBLE_PARA_USUARIO}
       ORDER BY h.numero`,
      [hoy, turno.id, usuarioId, usuarioId]
    );

    const ids = asignadas.map((a) => a.habitacion_id as number);
    const hechas = new Map<number, { hora: string; estado_final: string | null }>();
    const checkouts = new Map<number, string>();
    if (ids.length > 0) {
      const [registros] = await db.query<RowDataPacket[]>(
        `SELECT habitacion_id, estado_final, DATE_FORMAT(fecha_fin_limpieza, '%H:%i') AS hora
         FROM limpieza_registros
         WHERE habitacion_id IN (?) AND estado IN ('completada_por_limpieza', 'validada_por_recepcion')
           AND DATE(fecha_fin_limpieza) = ? AND (turno_id = ? OR empleado_limpieza_id = ?)
         ORDER BY fecha_fin_limpieza ASC`,
        [ids, hoy, turno.id, usuarioId]
      );
      for (const r of registros) hechas.set(r.habitacion_id as number, { hora: String(r.hora), estado_final: r.estado_final ?? null });

      const [salidas] = await db.query<RowDataPacket[]>(
        `SELECT habitacion_id, DATE_FORMAT(MAX(fecha_check_out_real), '%H:%i') AS hora
         FROM reservas WHERE habitacion_id IN (?) AND fecha_check_out_real IS NOT NULL
         GROUP BY habitacion_id`,
        [ids]
      );
      for (const s of salidas) checkouts.set(s.habitacion_id as number, String(s.hora));
    }

    const habitaciones = asignadas.map((a) => {
      const hecha = hechas.get(a.habitacion_id);
      let estado: 'por_limpiar' | 'limpia' | 'ocupada' | 'fuera_de_servicio' = 'por_limpiar';
      if (hecha) estado = 'limpia';
      else if (a.estado_ocupacion === 'ocupada') estado = 'ocupada';
      else if (a.estado_ocupacion === 'fuera_de_servicio') estado = 'fuera_de_servicio';
      return {
        habitacion_id: a.habitacion_id,
        numero: a.numero,
        piso: a.piso,
        tipo: a.tipo,
        estado,
        hora_limpieza: hecha?.hora ?? null,
        estado_final: hecha?.estado_final ?? null,
        ultimo_checkout: checkouts.get(a.habitacion_id) ?? null,
        motivo:
          estado === 'ocupada' ? 'Hay un huésped sin check-out' : estado === 'fuera_de_servicio' ? 'Habitación fuera de servicio' : null,
      };
    });

    const cuota = await cuotaDelTurno(turno.id, asignadas.length);
    res.json({
      fecha: hoy,
      hora: horaCorta,
      turno: { id: turno.id, nombre: turno.nombre, hora_inicio: hhmm(turno.hora_inicio), hora_fin: hhmm(turno.hora_fin) },
      en_horario: enHorario,
      habitaciones,
      cuota,
      avance: habitaciones.filter((h) => h.estado === 'limpia').length,
      mensaje: enHorario ? null : `Estás fuera de tu turno (${turno.nombre} ${hhmm(turno.hora_inicio)}–${hhmm(turno.hora_fin)}). Solo puedes registrar durante tu turno.`,
    });
  })
);

// ----------------------------------------------------------------------------
// GET /api/limpieza/observaciones-catalogo — chips activos (para el personal)
// ----------------------------------------------------------------------------
limpiezaRapidaRouter.get(
  '/observaciones-catalogo',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT id, nombre, destino FROM limpieza_obs_catalogo WHERE activa = 1 ORDER BY orden, id'
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// POST /api/limpieza/registrar-rapida
// ----------------------------------------------------------------------------
const registrarSchema = z.object({
  habitacion_id: z.number().int().positive(),
  estado_final: z.enum(['limpia', 'limpia_con_observacion', 'requiere_mantenimiento']),
  observaciones: z
    .array(
      z.union([
        z.object({ catalogo_id: z.number().int().positive() }),
        z.object({ otro: z.string().trim().min(2).max(120) }),
      ])
    )
    .max(10)
    .default([]),
  /** Obligatorio para "Requiere mantenimiento": la pantalla pide confirmación antes de guardarlo */
  confirmado: z.boolean().optional(),
});

limpiezaRapidaRouter.post(
  '/registrar-rapida',
  requireRole('limpieza'),
  asyncHandler(async (req, res) => {
    const usuarioId = req.user!.userId;
    const data = registrarSchema.parse(req.body);
    const { hoy, hora, hhmm: horaCorta } = await ahoraServidor();

    // 1) La habitación existe
    const [habs] = await db.query<RowDataPacket[]>(
      'SELECT id, numero, estado_ocupacion FROM habitaciones WHERE id = ? AND activo = 1',
      [data.habitacion_id]
    );
    const hab = habs[0];
    if (!hab) throw new NotFoundError('La habitación no existe');
    const numero = String(hab.numero);

    // 2) Está asignada a la trabajadora en un turno de hoy, y ese turno está en curso
    const turnos = await turnosDeHoy(usuarioId, hoy);
    if (turnos.length === 0) {
      throw new ForbiddenError(`La habitación ${numero} no está asignada a tu turno: hoy no tienes habitaciones asignadas`);
    }
    const [asig] = await db.query<RowDataPacket[]>(
      `SELECT a.turno_id FROM limpieza_asignaciones a
       WHERE a.fecha = ? AND a.habitacion_id = ? AND ${VISIBLE_PARA_USUARIO}`,
      [hoy, data.habitacion_id, usuarioId, usuarioId]
    );
    const turnosDeLaHabitacion = turnos.filter((t) => asig.some((a) => a.turno_id === t.id));
    if (turnosDeLaHabitacion.length === 0) {
      throw new ForbiddenError(`La habitación ${numero} no está asignada a tu turno`);
    }
    const turno = turnosDeLaHabitacion.find((t) => enHorarioDeTurno(t.hora_inicio, t.hora_fin, hora));
    if (!turno) {
      const t = turnosDeLaHabitacion[0]!;
      throw new ConflictError(
        `Estás fuera de tu turno (${t.nombre} ${hhmm(t.hora_inicio)}–${hhmm(t.hora_fin)}): no puedes registrar la habitación ${numero} ahora`
      );
    }

    // 3) No está ocupada ni fuera de servicio
    if (hab.estado_ocupacion === 'ocupada') {
      throw new ConflictError(`La habitación ${numero} está ocupada (hay un huésped sin check-out)`);
    }
    if (hab.estado_ocupacion === 'fuera_de_servicio') {
      throw new ConflictError(`La habitación ${numero} está fuera de servicio`);
    }

    // 4) Reglas del estado final
    if (data.estado_final === 'requiere_mantenimiento' && !data.confirmado) {
      throw new BadRequestError('Confirma que la habitación requiere mantenimiento antes de registrarla');
    }
    if (data.estado_final === 'limpia_con_observacion' && data.observaciones.length === 0) {
      throw new BadRequestError('Elige al menos una observación, o registra la habitación como "Limpia"');
    }
    const estadoFinal =
      data.estado_final === 'limpia' && data.observaciones.length > 0 ? 'limpia_con_observacion' : data.estado_final;

    // 5) Observaciones del catálogo: deben existir y estar activas
    const idsCatalogo = data.observaciones.flatMap((o) => ('catalogo_id' in o ? [o.catalogo_id] : []));
    const catalogo = new Map<number, { nombre: string; destino: Destino }>();
    if (idsCatalogo.length > 0) {
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT id, nombre, destino FROM limpieza_obs_catalogo WHERE id IN (?) AND activa = 1',
        [idsCatalogo]
      );
      for (const r of rows) catalogo.set(r.id as number, { nombre: String(r.nombre), destino: r.destino as Destino });
      if (catalogo.size !== new Set(idsCatalogo).size) {
        throw new BadRequestError('Una de las observaciones elegidas ya no está disponible');
      }
    }

    // 6) Registro (transacción): bloquea la habitación para que dos toques seguidos no la dupliquen
    const conn = (await db.getConnection()) as PoolConnection;
    let registroId = 0;
    const enviadas: Array<{ id: number; texto: string; destino: Destino; urgente: boolean }> = [];
    try {
      await conn.beginTransaction();
      await conn.query('SELECT id FROM habitaciones WHERE id = ? FOR UPDATE', [data.habitacion_id]);

      const [yaHecha] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM limpieza_registros
         WHERE habitacion_id = ? AND estado IN ('completada_por_limpieza', 'validada_por_recepcion')
           AND DATE(fecha_fin_limpieza) = ? AND (turno_id = ? OR empleado_limpieza_id = ?)
         LIMIT 1`,
        [data.habitacion_id, hoy, turno.id, usuarioId]
      );
      if (yaHecha.length > 0) {
        throw new ConflictError(`La habitación ${numero} ya fue registrada como limpia en este turno`);
      }

      const turnoEnum = turnoEnumPorHora(turno.hora_inicio);
      const notas = data.observaciones
        .map((o) => ('catalogo_id' in o ? catalogo.get(o.catalogo_id)!.nombre : o.otro))
        .join(', ');

      // Si la habitación ya estaba "por limpiar" se completa ese registro; si no, se crea uno
      const [previo] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM limpieza_registros
         WHERE habitacion_id = ? AND estado IN ('pendiente', 'en_progreso')
         ORDER BY fecha_creacion DESC LIMIT 1 FOR UPDATE`,
        [data.habitacion_id]
      );
      if (previo[0]) {
        registroId = previo[0].id as number;
        await conn.query(
          `UPDATE limpieza_registros
           SET empleado_limpieza_id = ?, turno = ?, turno_id = ?, estado = 'en_progreso',
               fecha_inicio_limpieza = COALESCE(fecha_inicio_limpieza, NOW())
           WHERE id = ?`,
          [usuarioId, turnoEnum, turno.id, registroId]
        );
      } else {
        const [ins] = await conn.query<ResultSetHeader>(
          `INSERT INTO limpieza_registros (habitacion_id, empleado_limpieza_id, turno, turno_id, estado, fecha_inicio_limpieza)
           VALUES (?, ?, ?, ?, 'en_progreso', NOW())`,
          [data.habitacion_id, usuarioId, turnoEnum, turno.id]
        );
        registroId = ins.insertId;
      }
      // Segunda actualización: el trigger deja la habitación "pendiente de validación" para recepción
      await conn.query(
        `UPDATE limpieza_registros
         SET estado = 'completada_por_limpieza', fecha_fin_limpieza = NOW(), notas_limpieza = ?, estado_final = ?
         WHERE id = ?`,
        [notas || null, estadoFinal, registroId]
      );

      // Observaciones → al área que indica el catálogo
      const aEnviar: Array<{ catalogo_id: number | null; texto: string; destino: Destino; urgente: boolean }> = data.observaciones.map((o) =>
        'catalogo_id' in o
          ? { catalogo_id: o.catalogo_id, texto: catalogo.get(o.catalogo_id)!.nombre, destino: catalogo.get(o.catalogo_id)!.destino, urgente: false }
          : { catalogo_id: null, texto: o.otro, destino: 'mantenimiento', urgente: false }
      );
      if (estadoFinal === 'requiere_mantenimiento') {
        aEnviar.push({ catalogo_id: null, texto: 'Requiere mantenimiento', destino: 'mantenimiento', urgente: true });
      }
      for (const o of aEnviar) {
        const [r] = await conn.query<ResultSetHeader>(
          `INSERT INTO limpieza_obs_enviadas (registro_id, habitacion_id, catalogo_id, texto, destino, prioridad, creado_por)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [registroId, data.habitacion_id, o.catalogo_id, o.texto, o.destino, o.urgente ? 'urgente' : 'normal', usuarioId]
        );
        enviadas.push({ id: r.insertId, texto: o.texto, destino: o.destino, urgente: o.urgente });
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    // 7) Avisos (si fallan no deshacen el registro): centro de notificaciones del admin y sockets de recepción
    const [quien] = await db.query<RowDataPacket[]>('SELECT CONCAT(nombres, \' \', apellidos) AS nombre FROM usuarios WHERE id = ?', [usuarioId]);
    const nombreTrabajadora = String(quien[0]?.nombre ?? 'Limpieza');
    for (const o of enviadas) {
      try {
        await db.query(
          `INSERT INTO notificaciones_sistema (tipo, titulo, mensaje, prioridad, entidad_tabla, entidad_id)
           VALUES (?, ?, ?, ?, 'limpieza_obs_enviadas', ?)
           ON DUPLICATE KEY UPDATE resuelta = 0, resuelta_en = NULL`,
          [
            o.destino === 'lavanderia' ? 'lavanderia' : 'otro',
            `Hab. ${numero}: ${o.texto}`,
            `Reportado por ${nombreTrabajadora} (limpieza) → ${DESTINO_LABEL[o.destino]}`,
            o.urgente ? 'critica' : 'advertencia',
            o.id,
          ]
        );
      } catch (e) {
        console.warn('[limpieza] no se pudo crear la notificación', e);
      }
    }
    const aviso = {
      registro_id: registroId,
      habitacion_id: data.habitacion_id,
      habitacion_numero: numero,
      estado_final: estadoFinal,
      hora: horaCorta,
      trabajadora: nombreTrabajadora,
    };
    emitToRoom('recepcion', 'limpieza:lista_para_validar', aviso);
    emitToRoom('recepcion', 'habitacion:estado', { habitacion_id: data.habitacion_id });
    emitToRoom('admins', 'limpieza:lista_para_validar', aviso);
    emitToRoom('limpieza', 'limpieza:cambio', aviso);

    // 8) Respuesta con mensaje específico y el avance de la cuota
    const destinos = [...new Set(enviadas.map((o) => DESTINO_LABEL[o.destino]))];
    let mensaje = `✓ Habitación ${numero} registrada como limpia – ${horaCorta}. Recepción fue notificada.`;
    if (estadoFinal === 'limpia_con_observacion') {
      mensaje = `✓ Habitación ${numero} registrada como limpia con observación – ${horaCorta}. Recepción fue notificada y la observación se envió a ${destinos.join(' y ')}.`;
    } else if (estadoFinal === 'requiere_mantenimiento') {
      mensaje = `✓ Habitación ${numero} registrada: requiere mantenimiento – ${horaCorta}. Recepción y Mantenimiento fueron notificados.`;
    }

    const [conteoRows] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT habitacion_id) AS n FROM limpieza_registros
       WHERE estado IN ('completada_por_limpieza', 'validada_por_recepcion') AND DATE(fecha_fin_limpieza) = ?
         AND (turno_id = ? OR empleado_limpieza_id = ?)`,
      [hoy, turno.id, usuarioId]
    );
    const [totalAsignadas] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM limpieza_asignaciones a WHERE a.fecha = ? AND a.turno_id = ? AND ${VISIBLE_PARA_USUARIO}`,
      [hoy, turno.id, usuarioId, usuarioId]
    );
    const cuota = await cuotaDelTurno(turno.id, Number(totalAsignadas[0]?.n) || 0);

    res.status(201).json({
      ok: true,
      registro_id: registroId,
      habitacion_numero: numero,
      hora: horaCorta,
      estado_final: estadoFinal,
      enviadas: enviadas.map((o) => ({ texto: o.texto, destino: o.destino })),
      mensaje,
      avance: Number(conteoRows[0]?.n) || 0,
      cuota,
    });
  })
);

// ----------------------------------------------------------------------------
// Asignación de habitaciones a los turnos (recepción y admin)
// ----------------------------------------------------------------------------
const soloEncargados = requireRole('admin', 'recepcionista');
const fechaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// GET /api/limpieza/asignaciones?turno_id=&fecha=
limpiezaRapidaRouter.get(
  '/asignaciones',
  soloEncargados,
  asyncHandler(async (req, res) => {
    const { hoy } = await ahoraServidor();
    const fecha = req.query.fecha ? fechaSchema.parse(req.query.fecha) : hoy;
    const turnoId = req.query.turno_id ? Number(req.query.turno_id) : null;
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT a.id, a.fecha, a.turno_id, a.habitacion_id, a.usuario_id,
              h.numero AS habitacion_numero, h.piso AS habitacion_piso, h.tipo AS habitacion_tipo,
              CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre
       FROM limpieza_asignaciones a
       JOIN habitaciones h ON h.id = a.habitacion_id
       LEFT JOIN usuarios u ON u.id = a.usuario_id
       WHERE a.fecha = ? ${turnoId ? 'AND a.turno_id = ?' : ''}
       ORDER BY h.numero`,
      turnoId ? [fecha, turnoId] : [fecha]
    );
    res.json(rows);
  })
);

// GET /api/limpieza/turnos-activos — turnos de limpieza vigentes (para elegir a cuál asignar)
limpiezaRapidaRouter.get(
  '/turnos-activos',
  soloEncargados,
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, nombre, TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_fin, '%H:%i') AS hora_fin
       FROM turnos WHERE area = 'limpieza' AND activo = 1 ORDER BY hora_inicio, id`
    );
    res.json(rows);
  })
);

async function validarTurnoLimpieza(turnoId: number): Promise<void> {
  const [t] = await db.query<RowDataPacket[]>("SELECT id FROM turnos WHERE id = ? AND area = 'limpieza' AND activo = 1", [turnoId]);
  if (t.length === 0) throw new NotFoundError('El turno de limpieza no existe o está desactivado');
}

const asignarSchema = z.object({
  turno_id: z.number().int().positive(),
  usuario_id: z.number().int().positive().nullable().optional(),
  habitaciones: z.array(z.number().int().positive()).min(1).max(100),
  fecha: fechaSchema.optional(),
});

// POST /api/limpieza/asignaciones — asigna (o reasigna) habitaciones a un turno y, si se indica, a una trabajadora
limpiezaRapidaRouter.post(
  '/asignaciones',
  soloEncargados,
  asyncHandler(async (req, res) => {
    const data = asignarSchema.parse(req.body);
    const { hoy } = await ahoraServidor();
    const fecha = data.fecha ?? hoy;
    await validarTurnoLimpieza(data.turno_id);

    if (data.usuario_id) {
      const [u] = await db.query<RowDataPacket[]>(
        "SELECT id FROM usuarios WHERE id = ? AND activo = 1 AND (rol = 'limpieza' OR rol_secundario = 'limpieza')",
        [data.usuario_id]
      );
      if (u.length === 0) throw new BadRequestError('Esa persona no es de limpieza o está desactivada');
    }
    const [habs] = await db.query<RowDataPacket[]>('SELECT id FROM habitaciones WHERE id IN (?) AND activo = 1', [data.habitaciones]);
    if (habs.length !== new Set(data.habitaciones).size) throw new BadRequestError('Alguna de las habitaciones no existe');

    for (const hid of new Set(data.habitaciones)) {
      await db.query(
        `INSERT INTO limpieza_asignaciones (fecha, turno_id, habitacion_id, usuario_id, creado_por)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE usuario_id = VALUES(usuario_id), creado_por = VALUES(creado_por)`,
        [fecha, data.turno_id, hid, data.usuario_id ?? null, req.user!.userId]
      );
    }
    res.status(201).json({ ok: true, asignadas: new Set(data.habitaciones).size });
  })
);

// DELETE /api/limpieza/asignaciones/:id
limpiezaRapidaRouter.delete(
  '/asignaciones/:id',
  soloEncargados,
  asyncHandler(async (req, res) => {
    const [r] = await db.query<ResultSetHeader>('DELETE FROM limpieza_asignaciones WHERE id = ?', [Number(req.params.id)]);
    if (r.affectedRows === 0) throw new NotFoundError('Asignación no encontrada');
    res.json({ ok: true });
  })
);

// POST /api/limpieza/asignaciones/repartir — reparte las habitaciones aún sin asignar entre las trabajadoras del turno
limpiezaRapidaRouter.post(
  '/asignaciones/repartir',
  soloEncargados,
  asyncHandler(async (req, res) => {
    const { turno_id, fecha: f } = z.object({ turno_id: z.number().int().positive(), fecha: fechaSchema.optional() }).parse(req.body);
    const { hoy } = await ahoraServidor();
    const fecha = f ?? hoy;
    await validarTurnoLimpieza(turno_id);

    // Las trabajadoras del turno; si el turno no tiene personal asignado, todas las de limpieza activas
    let [equipo] = await db.query<RowDataPacket[]>(
      `SELECT DISTINCT u.id FROM personal_asignacion_turno p
       JOIN usuarios u ON u.id = p.usuario_id AND u.activo = 1
       WHERE p.turno_id = ? ORDER BY u.id`,
      [turno_id]
    );
    if (equipo.length === 0) {
      [equipo] = await db.query<RowDataPacket[]>(
        "SELECT id FROM usuarios WHERE activo = 1 AND (rol = 'limpieza' OR rol_secundario = 'limpieza') ORDER BY id"
      );
    }
    if (equipo.length === 0) throw new BadRequestError('No hay personal de limpieza activo para repartir las habitaciones');

    const [libres] = await db.query<RowDataPacket[]>(
      `SELECT h.id FROM habitaciones h
       WHERE h.activo = 1 AND h.estado_ocupacion <> 'fuera_de_servicio'
         AND NOT EXISTS (SELECT 1 FROM limpieza_asignaciones a WHERE a.fecha = ? AND a.turno_id = ? AND a.habitacion_id = h.id)
       ORDER BY h.piso, h.numero`,
      [fecha, turno_id]
    );
    if (libres.length === 0) {
      res.json({ ok: true, asignadas: 0, mensaje: 'Todas las habitaciones ya estaban asignadas en este turno' });
      return;
    }
    // Reparto en bloques seguidos (cada trabajadora recorre habitaciones cercanas)
    const porPersona = Math.ceil(libres.length / equipo.length);
    for (let i = 0; i < libres.length; i++) {
      const persona = equipo[Math.min(Math.floor(i / porPersona), equipo.length - 1)]!;
      await db.query(
        `INSERT INTO limpieza_asignaciones (fecha, turno_id, habitacion_id, usuario_id, creado_por) VALUES (?, ?, ?, ?, ?)`,
        [fecha, turno_id, libres[i]!.id, persona.id, req.user!.userId]
      );
    }
    res.status(201).json({ ok: true, asignadas: libres.length, trabajadoras: equipo.length });
  })
);

// ----------------------------------------------------------------------------
// Observaciones enviadas a las áreas (Mantenimiento, Lavandería, Compras)
// ----------------------------------------------------------------------------
const destinoSchema = z.enum(['mantenimiento', 'lavanderia', 'compras']);

/** Quién puede ver cada bandeja: el admin todas; lavandería la suya; limpieza la de mantenimiento */
function puedeVer(req: { user?: { rol: string; rol_secundario?: string | null } }, destino: Destino): boolean {
  const roles = [req.user?.rol, req.user?.rol_secundario];
  if (roles.includes('admin')) return true;
  if (destino === 'lavanderia') return roles.includes('lavanderia');
  if (destino === 'mantenimiento') return roles.includes('limpieza');
  return false;
}

// GET /api/limpieza/observaciones-enviadas?destino=mantenimiento&todas=1
limpiezaRapidaRouter.get(
  '/observaciones-enviadas',
  asyncHandler(async (req, res) => {
    const destino = destinoSchema.parse(req.query.destino);
    if (!puedeVer(req as never, destino)) throw new ForbiddenError('No tienes acceso a estas observaciones');
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT o.id, o.texto, o.destino, o.prioridad, o.atendida, o.creado_en, o.atendida_en,
              h.numero AS habitacion_numero, h.piso AS habitacion_piso,
              CONCAT(u.nombres, ' ', u.apellidos) AS reportado_por
       FROM limpieza_obs_enviadas o
       JOIN habitaciones h ON h.id = o.habitacion_id
       LEFT JOIN usuarios u ON u.id = o.creado_por
       WHERE o.destino = ? ${req.query.todas === '1' ? '' : 'AND o.atendida = 0'}
       ORDER BY o.atendida, (o.prioridad = 'urgente') DESC, o.creado_en DESC
       LIMIT 200`,
      [destino]
    );
    res.json(rows);
  })
);

// POST /api/limpieza/observaciones-enviadas/:id/atender
limpiezaRapidaRouter.post(
  '/observaciones-enviadas/:id/atender',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [filas] = await db.query<RowDataPacket[]>('SELECT destino FROM limpieza_obs_enviadas WHERE id = ?', [id]);
    if (!filas[0]) throw new NotFoundError('Observación no encontrada');
    if (!puedeVer(req as never, filas[0].destino as Destino)) throw new ForbiddenError('No tienes acceso a esta observación');
    await db.query('UPDATE limpieza_obs_enviadas SET atendida = 1, atendida_en = NOW() WHERE id = ?', [id]);
    // La notificación del admin también se da por resuelta
    await db.query(
      "UPDATE notificaciones_sistema SET resuelta = 1, resuelta_en = NOW() WHERE entidad_tabla = 'limpieza_obs_enviadas' AND entidad_id = ?",
      [id]
    );
    res.json({ ok: true });
  })
);
