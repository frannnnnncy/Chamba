import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { UsuarioModel } from '../models/usuario.model.js';
import { hashPassword } from '../utils/auth.js';
import { randomInt } from 'crypto';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';

const removeUndefined = <T extends object>(obj: T): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined)) as any;


export const personalRouter = Router();

// Solo admin puede gestionar personal
personalRouter.use(requireAuth, requireRole('admin'));

// ----------------------------------------------------------------------------
// GET /api/personal - listar usuarios (con filtro opcional por rol)
// ----------------------------------------------------------------------------
personalRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const rol = typeof req.query.rol === 'string'
      ? (req.query.rol as 'admin' | 'recepcionista' | 'limpieza' | 'lavanderia')
      : undefined;
    const usuarios = await UsuarioModel.listAll(rol);
    // Nunca devolver el hash
    const safe = usuarios.map((u) => {
      const { password_hash, ...rest } = u as RowDataPacket & { password_hash?: string };
      void password_hash;
      return rest;
    });
    res.json(safe);
  })
);

// ----------------------------------------------------------------------------
// GET /api/personal/:id
// ----------------------------------------------------------------------------
personalRouter.get(
  '/turnos',
  asyncHandler(async (_req, res) => {
    const [turnos] = await db.query<RowDataPacket[]>(
      'SELECT * FROM turnos ORDER BY area, orden'
    );
    const [asignaciones] = await db.query<RowDataPacket[]>(
      `SELECT pat.turno_id, pat.dia_semana, pat.es_titular, pat.observaciones,
              u.id AS usuario_id, CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre
       FROM personal_asignacion_turno pat
       JOIN usuarios u ON u.id = pat.usuario_id`
    );

    const resultado = turnos.map((t) => ({
      ...t,
      asignados: asignaciones.filter((a) => a.turno_id === t.id),
    }));

    res.json(resultado);
  })
);

const turnoUpdateSchema = z.object({
  nombre: z.string().min(1).max(50).optional(),
  hora_inicio: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM)').optional(),
  hora_fin: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM)').optional(),
});

personalRouter.put(
  '/turnos/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = turnoUpdateSchema.parse(req.body);
    const campos = Object.keys(data);
    if (campos.length === 0) {
      res.json({ ok: true });
      return;
    }
    const sets = campos.map((c) => `${c} = ?`).join(', ');
    const [result] = await db.query<any>(
      `UPDATE turnos SET ${sets} WHERE id = ?`,
      [...campos.map((c) => (data as any)[c]), id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Turno no encontrado');
    res.json({ ok: true });
  })
);

personalRouter.get(
  '/bloqueos',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT b.*, t.area, t.nombre AS turno_nombre
       FROM bloqueos_sistema b
       JOIN turnos t ON t.id = b.turno_id
       ORDER BY b.hora_bloqueo`
    );
    res.json(rows);
  })
);

// PUT /api/personal/bloqueos/:id — editar la hora o descripción de un bloqueo existente
const bloqueoUpdateSchema = z.object({
  hora_bloqueo: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM)'),
  descripcion: z.string().max(255).nullable().optional(),
});

personalRouter.put(
  '/bloqueos/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = bloqueoUpdateSchema.parse(req.body);
    const [result] = await db.query<any>(
      'UPDATE bloqueos_sistema SET hora_bloqueo = ?, descripcion = ? WHERE id = ?',
      [data.hora_bloqueo, data.descripcion ?? null, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Bloqueo no encontrado');
    res.json({ ok: true });
  })
);

// POST /api/personal/bloqueos — crear un bloqueo nuevo
const bloqueoCreateSchema = z.object({
  turno_id: z.number().int().positive(),
  hora_bloqueo: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora inválido (HH:MM)'),
  descripcion: z.string().max(255).nullable().optional(),
});

personalRouter.post(
  '/bloqueos',
  asyncHandler(async (req, res) => {
    const data = bloqueoCreateSchema.parse(req.body);
    const [result] = await db.query<any>(
      'INSERT INTO bloqueos_sistema (turno_id, hora_bloqueo, descripcion) VALUES (?, ?, ?)',
      [data.turno_id, data.hora_bloqueo, data.descripcion ?? null]
    );
    res.status(201).json({ id: result.insertId, ok: true });
  })
);


// GET /api/personal/cuota-limpieza — cuotas configuradas por turno
personalRouter.get(
  '/cuota-limpieza',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT cl.*, t.nombre AS turno_nombre
       FROM cuota_limpieza cl
       JOIN turnos t ON t.id = cl.turno_id
       ORDER BY t.orden`
    );
    res.json(rows);
  })
);

const cuotaUpdateSchema = z.object({
  cantidad_objetivo: z.number().int().positive(),
  hora_reporte_limite: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Formato de hora invalido'),
});

personalRouter.put(
  '/cuota-limpieza/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = cuotaUpdateSchema.parse(req.body);
    const [result] = await db.query<any>(
      'UPDATE cuota_limpieza SET cantidad_objetivo = ?, hora_reporte_limite = ? WHERE id = ?',
      [data.cantidad_objetivo, data.hora_reporte_limite, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Cuota no encontrada');
    res.json({ ok: true });
  })
);

personalRouter.get(
  '/cuadro2',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT c2.*, t.nombre AS turno_nombre, t.hora_inicio, t.hora_fin
       FROM cuadro2_activaciones c2
       JOIN turnos t ON t.id = c2.turno_id
       ORDER BY c2.fecha DESC, c2.creado_en DESC
       LIMIT 100`
    );
    res.json(rows);
  })
);

const resolverSchema = z.object({
  observaciones: z.string().max(500).nullable().optional(),
});

personalRouter.post(
  '/cuadro2/:id/resolver',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = resolverSchema.parse(req.body);
    const [result] = await db.query<any>(
      'UPDATE cuadro2_activaciones SET resuelto = 1, resuelto_en = NOW(), observaciones = ? WHERE id = ?',
      [data.observaciones ?? null, id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Activacion no encontrada');
    res.json({ ok: true });
  })
);

// ============================================================================
// GET /api/personal/cuota-limpieza/progreso-hoy
// Progreso EN VIVO de los 5 turnos de limpieza (Mañana 1, Mañana 2, Tarde 1,
// Tarde 2, Nochero).
//
// Mañana 1 y 2 usan su cuota FIJA (13 y 12, ya confirmada por Gerencia).
// Tarde 1, Tarde 2 y Nochero NO tienen número fijo (varía según el flujo de
// clientes del día) — su objetivo se calcula SOLO, contando cuántas
// habitaciones se ensuciaron dentro de la ventana horaria exacta de ese
// turno hoy. El Nochero cruza medianoche, se maneja aparte.
// ============================================================================
personalRouter.get(
  '/cuota-limpieza/progreso-hoy',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         t.id AS turno_id,
         t.nombre AS turno_nombre,
         COALESCE(cl.cantidad_objetivo, COUNT(lr.id)) AS cantidad_objetivo,
         COALESCE(cl.hora_reporte_limite, t.hora_fin) AS hora_reporte_limite,
         SUM(CASE WHEN lr.estado IN ('completada_por_limpieza','validada_por_recepcion') THEN 1 ELSE 0 END) AS cantidad_limpiadas,
         t.hora_inicio,
         t.hora_fin,
         (cl.id IS NOT NULL) AS tiene_cuota_fija
       FROM turnos t
       LEFT JOIN cuota_limpieza cl ON cl.turno_id = t.id
       LEFT JOIN limpieza_registros lr
         ON DATE(lr.fecha_creacion) = CURDATE()
         AND (
           (t.hora_inicio < t.hora_fin AND TIME(lr.fecha_creacion) BETWEEN t.hora_inicio AND t.hora_fin)
           OR
           (t.hora_inicio > t.hora_fin AND (TIME(lr.fecha_creacion) >= t.hora_inicio OR TIME(lr.fecha_creacion) <= t.hora_fin))
         )
       WHERE t.area = 'limpieza'
       GROUP BY t.id, t.nombre, t.hora_inicio, t.hora_fin, t.orden, cl.id, cl.cantidad_objetivo, cl.hora_reporte_limite
       ORDER BY t.orden`
    );

    const [horaActualRows] = await db.query<RowDataPacket[]>(`SELECT TIME(NOW()) AS ahora`);
    const horaActual: string = horaActualRows[0]?.ahora ?? '00:00:00';

    const resultado = rows.map((r) => {
      const cruzaMedianoche = r.hora_inicio > r.hora_fin;
      const yaPasoLaHora = cruzaMedianoche
        ? horaActual >= r.hora_reporte_limite && horaActual < r.hora_inicio
        : horaActual >= r.hora_reporte_limite;

      const cantidadLimpiadas = Number(r.cantidad_limpiadas) || 0;
      const cantidadObjetivo = Number(r.cantidad_objetivo) || 0;

      return {
        turno_id: r.turno_id,
        turno_nombre: r.turno_nombre,
        hora_inicio: r.hora_inicio,
        hora_fin: r.hora_fin,
        cantidad_objetivo: cantidadObjetivo,
        hora_reporte_limite: r.hora_reporte_limite,
        cantidad_limpiadas: cantidadLimpiadas,
        ya_paso_la_hora: yaPasoLaHora,
        cumplido: cantidadObjetivo === 0 ? true : cantidadLimpiadas >= cantidadObjetivo,
        objetivo_fijo: !!r.tiene_cuota_fija,
      };
    });

    res.json(resultado);
  })
);

// ---- Solicitudes de "olvidé mi contraseña" (solo admin) ----
personalRouter.get(
  '/solicitudes-password',
  asyncHandler(async (_req, res) => {
    const [filas] = await db.query<RowDataPacket[]>(
      `SELECT s.id, s.usuario_id, s.solicitado_en, u.username, u.nombres, u.apellidos, u.rol
       FROM solicitudes_password s JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.estado = 'pendiente' ORDER BY s.solicitado_en DESC`
    );
    res.json(filas);
  })
);

function claveTemporal(): string {
  // Sin caracteres que se confunden (0/O, 1/l/I): se la dictan por teléfono o la leen en pantalla
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz';
  const numeros = '23456789';
  const elegir = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join('');
  return `${elegir(letras, 4)}-${elegir(numeros, 3)}${elegir(letras, 3)}${elegir(numeros, 1)}`;
}

personalRouter.post(
  '/:id/restablecer-password',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const u = await UsuarioModel.findById(id);
    if (!u) throw new NotFoundError('Usuario no encontrado');
    const temporal = claveTemporal();
    const hash = await hashPassword(temporal);
    await db.query('UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 1 WHERE id = ?', [hash, id]);
    await db.query(
      "UPDATE solicitudes_password SET estado = 'atendida', atendido_en = NOW(), atendido_por = ? WHERE usuario_id = ? AND estado = 'pendiente'",
      [req.user!.userId, id]
    );
    await db.query(
      "UPDATE notificaciones_sistema SET resuelta = 1, resuelta_en = NOW() WHERE entidad_tabla = 'solicitud_password' AND entidad_id = ?",
      [id]
    );
    // La clave temporal se muestra UNA vez y no se guarda en ningún registro
    res.json({ password_temporal: temporal, usuario: u.username });
  })
);

personalRouter.post(
  '/:id/descartar-solicitud-password',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await db.query(
      "UPDATE solicitudes_password SET estado = 'descartada', atendido_en = NOW(), atendido_por = ? WHERE usuario_id = ? AND estado = 'pendiente'",
      [req.user!.userId, id]
    );
    await db.query(
      "UPDATE notificaciones_sistema SET resuelta = 1, resuelta_en = NOW() WHERE entidad_tabla = 'solicitud_password' AND entidad_id = ?",
      [id]
    );
    res.json({ ok: true });
  })
);

personalRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const u = await UsuarioModel.findById(Number(req.params.id));
    if (!u) throw new NotFoundError('Usuario no encontrado');
    const { password_hash, ...rest } = u as RowDataPacket & { password_hash?: string };
    void password_hash;
    res.json(rest);
  })
);

// ----------------------------------------------------------------------------
// POST /api/personal - crear empleado
// ----------------------------------------------------------------------------
const createSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(6),
  nombres: z.string().min(1).max(100),
  apellidos: z.string().min(1).max(100),
  dni: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  telefono: z.string().optional().nullable(),
  rol: z.enum(['admin', 'recepcionista', 'limpieza', 'lavanderia']),
  rol_secundario: z.enum(['recepcionista', 'limpieza']).nullable().optional(),
  turno: z.enum(['mañana', 'tarde', 'noche', 'rotativo']).optional().nullable(),
  hora_inicio_turno: z.string().optional().nullable(),
  hora_fin_turno: z.string().optional().nullable(),
  salario: z.number().min(0).optional().nullable(),
});

personalRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const data = createSchema.parse(req.body);

    const existing = await UsuarioModel.findByUsername(data.username);
    if (existing) {
      throw new ConflictError('Ya existe un usuario con ese username');
    }

    const password_hash = await hashPassword(data.password);
    const id = await UsuarioModel.create({
      username: data.username,
      password_hash,
      nombres: data.nombres,
      apellidos: data.apellidos,
      dni: data.dni ?? null,
      email: data.email || null,
      telefono: data.telefono ?? null,
      rol: data.rol,
      rol_secundario: data.rol_secundario ?? null,
      turno: data.turno ?? null,
      hora_inicio_turno: data.hora_inicio_turno ?? null,
      hora_fin_turno: data.hora_fin_turno ?? null,
      salario: data.salario ?? null,
      activo: true,
    });

    const u = await UsuarioModel.findById(id);
    if (u) {
      const { password_hash: _h, ...rest } = u as RowDataPacket & { password_hash?: string };
      void _h;
      res.status(201).json(rest);
    } else {
      res.status(201).json({ id });
    }
  })
);

// ----------------------------------------------------------------------------
// PUT /api/personal/:id - actualizar empleado
// ----------------------------------------------------------------------------
const updateSchema = createSchema
  .omit({ username: true, password: true })
  .extend({
    password: z.string().min(6).optional(),
    activo: z.boolean().optional(),
  });

personalRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const exists = await UsuarioModel.findById(id);
    if (!exists) throw new NotFoundError('Usuario no encontrado');

    const data = removeUndefined(updateSchema.parse(req.body));

    // Si pasaron password, lo hasheamos y actualizamos por separado
    if (data.password) {
      const hash = await hashPassword(data.password);
      await UsuarioModel.updatePasswordHash(id, hash);
    }

    // Actualizar campos editables
    const { password: _pw, ...rest } = data;
    void _pw;
    await UsuarioModel.update(id, {
      ...rest,
      email: rest.email || null,
    });

    const updated = await UsuarioModel.findById(id);
    if (updated) {
      const { password_hash: _h, ...safe } = updated as RowDataPacket & { password_hash?: string };
      void _h;
      res.json(safe);
    } else {
      res.json({ id });
    }
  })
);

// ----------------------------------------------------------------------------
// POST /api/personal/:id/desactivar
// ----------------------------------------------------------------------------
personalRouter.post(
  '/:id/desactivar',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const u = await UsuarioModel.findById(id);
    if (!u) throw new NotFoundError('Usuario no encontrado');
    if (id === req.user!.userId) {
      throw new ConflictError('No puedes desactivarte a ti mismo');
    }
    await UsuarioModel.setActivo(id, false);
    res.json({ ok: true });
  })
);

// ----------------------------------------------------------------------------
// POST /api/personal/:id/activar
// ----------------------------------------------------------------------------
personalRouter.post(
  '/:id/activar',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const u = await UsuarioModel.findById(id);
    if (!u) throw new NotFoundError('Usuario no encontrado');
    await UsuarioModel.setActivo(id, true);
    res.json({ ok: true });
  })
);

// ============================================================================
// REPORTES DE PRODUCTIVIDAD
// ============================================================================

// ----------------------------------------------------------------------------
// GET /api/personal/productividad/limpieza
// Devuelve productividad de limpieza por empleado en un rango de fechas
// Query: desde=YYYY-MM-DD, hasta=YYYY-MM-DD, tarifa_por_hab=N (opcional)
// ----------------------------------------------------------------------------
personalRouter.get(
  '/productividad/limpieza',
  asyncHandler(async (req, res) => {
    const desde = typeof req.query.desde === 'string' ? req.query.desde : null;
    const hasta = typeof req.query.hasta === 'string' ? req.query.hasta : null;
    const tarifaPorHab = req.query.tarifa_por_hab
      ? Number(req.query.tarifa_por_hab)
      : 0;

    const where: string[] = ['u.rol = ?', 'lr.estado IN (?, ?)'];
    const params: unknown[] = ['limpieza', 'completada_por_limpieza', 'validada_por_recepcion'];

    if (desde) {
      where.push('DATE(lr.fecha_fin_limpieza) >= ?');
      params.push(desde);
    }
    if (hasta) {
      where.push('DATE(lr.fecha_fin_limpieza) <= ?');
      params.push(hasta);
    }

    const sql = `
      SELECT
        u.id AS empleado_id,
        CONCAT(u.nombres, ' ', u.apellidos) AS empleado_nombre,
        u.username,
        u.activo,
        COUNT(lr.id) AS total_limpiezas,
        SUM(CASE WHEN lr.estado = 'validada_por_recepcion' THEN 1 ELSE 0 END) AS validadas,
        AVG(TIMESTAMPDIFF(MINUTE, lr.fecha_inicio_limpieza, lr.fecha_fin_limpieza)) AS promedio_minutos
      FROM usuarios u
      LEFT JOIN limpieza_registros lr ON lr.empleado_limpieza_id = u.id
        AND ${where.slice(1).join(' AND ')}
      WHERE u.rol = 'limpieza'
      GROUP BY u.id
      ORDER BY total_limpiezas DESC, u.apellidos ASC
    `;

    // Re-ordenar params: primero los de la JOIN, luego los del WHERE u.rol
    const [rows] = await db.query<RowDataPacket[]>(sql, params.slice(1));

    const enriched = rows.map((r) => ({
      ...r,
      total_limpiezas: Number(r.total_limpiezas) || 0,
      validadas: Number(r.validadas) || 0,
      promedio_minutos: r.promedio_minutos ? Number(r.promedio_minutos) : null,
      pago_calculado: tarifaPorHab > 0 ? Number(r.validadas) * tarifaPorHab : null,
      tarifa_por_hab: tarifaPorHab,
    }));

    res.json(enriched);
  })
);

// ----------------------------------------------------------------------------
// GET /api/personal/productividad/limpieza/:id/detalle
// Detalle de habitaciones limpiadas por un empleado
// ----------------------------------------------------------------------------
personalRouter.get(
  '/productividad/limpieza/:id/detalle',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const desde = typeof req.query.desde === 'string' ? req.query.desde : null;
    const hasta = typeof req.query.hasta === 'string' ? req.query.hasta : null;

    const where: string[] = ['lr.empleado_limpieza_id = ?'];
    const params: unknown[] = [id];

    if (desde) {
      where.push('DATE(lr.fecha_fin_limpieza) >= ?');
      params.push(desde);
    }
    if (hasta) {
      where.push('DATE(lr.fecha_fin_limpieza) <= ?');
      params.push(hasta);
    }

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         lr.id, lr.estado,
         lr.fecha_inicio_limpieza, lr.fecha_fin_limpieza, lr.fecha_validacion,
         TIMESTAMPDIFF(MINUTE, lr.fecha_inicio_limpieza, lr.fecha_fin_limpieza) AS duracion_minutos,
         h.numero AS habitacion_numero, h.piso AS habitacion_piso,
         CONCAT(v.nombres, ' ', v.apellidos) AS validador_nombre
       FROM limpieza_registros lr
       JOIN habitaciones h ON h.id = lr.habitacion_id
       LEFT JOIN usuarios v ON v.id = lr.recepcionista_validador_id
       WHERE ${where.join(' AND ')}
       ORDER BY lr.fecha_fin_limpieza DESC
       LIMIT 200`,
      params
    );

    res.json(rows);
  })
);
