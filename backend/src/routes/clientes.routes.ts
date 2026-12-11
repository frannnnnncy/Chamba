import { Router } from 'express';
import { z } from 'zod';
import { ClienteModel } from '../models/cliente.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError, ConflictError } from '../utils/errors.js';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';

const removeUndefined = <T extends object>(obj: T): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(obj).filter(([, value]) => value !== undefined)) as any;

export const clientesRouter = Router();

// Limpieza no toca clientes
clientesRouter.use(requireAuth, requireRole('admin', 'recepcionista'));

// ----------------------------------------------------------------------------
// GET /api/clientes/buscar?q=Pérez
// ----------------------------------------------------------------------------
clientesRouter.get(
  '/buscar',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '');
    const results = await ClienteModel.search(q);
    res.json(results);
  })
);

// ----------------------------------------------------------------------------
// GET /api/clientes/frecuentes
// ----------------------------------------------------------------------------
clientesRouter.get(
  '/frecuentes',
  asyncHandler(async (_req, res) => {
    const clientes = await ClienteModel.listFrecuentes();
    res.json(clientes);
  })
);

// ----------------------------------------------------------------------------
// Descuento GENERAL de los frecuentes: se define una vez y vale para todos.
// GET /api/clientes/config-frecuentes   (admin y recepción lo ven)
// PUT /api/clientes/config-frecuentes   (solo admin)
// ----------------------------------------------------------------------------
async function leerConfigFrecuentes() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT clave, valor FROM configuracion_hotel WHERE clave IN ('descuento_frecuente_monto', 'estancias_para_frecuente')"
  );
  const get = (k: string, def: number) => {
    const v = Number(rows.find((r) => r.clave === k)?.valor);
    return Number.isFinite(v) ? v : def;
  };
  const [cuenta] = await db.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS n FROM clientes WHERE tipo_cliente = 'frecuente' AND activo = TRUE"
  );
  return {
    descuento_monto: get('descuento_frecuente_monto', 5),
    estancias_minimas: get('estancias_para_frecuente', 10),
    total_frecuentes: Number(cuenta[0]?.n) || 0,
  };
}

clientesRouter.get(
  '/config-frecuentes',
  asyncHandler(async (_req, res) => {
    res.json(await leerConfigFrecuentes());
  })
);

const configFrecuentesSchema = z.object({
  descuento_monto: z.number().min(0).max(1000),
  estancias_minimas: z.number().int().min(1).max(1000),
});

clientesRouter.put(
  '/config-frecuentes',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { descuento_monto, estancias_minimas } = configFrecuentesSchema.parse(req.body);
    await db.query(
      `INSERT INTO configuracion_hotel (clave, valor, tipo, descripcion) VALUES
         ('descuento_frecuente_monto', ?, 'number', 'Descuento fijo en soles por estancia para TODOS los clientes frecuentes'),
         ('estancias_para_frecuente', ?, 'number', 'Estancias mínimas para volverse frecuente automáticamente')
       ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
      [String(descuento_monto), String(estancias_minimas)]
    );
    // El mismo descuento para TODOS los frecuentes actuales
    const [r] = await db.query<ResultSetHeader>(
      "UPDATE clientes SET descuento_monto = ? WHERE tipo_cliente = 'frecuente'",
      [descuento_monto]
    );
    res.json({ ...(await leerConfigFrecuentes()), actualizados: r.affectedRows });
  })
);

// ----------------------------------------------------------------------------
// GET /api/clientes — TODOS los clientes (frecuentes y de primera vez), el que se
// hospedó más recientemente primero. ?limite=200 (máx. 500) &desde=0 para paginar.
// ----------------------------------------------------------------------------
clientesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const limite = Math.min(Math.max(Number(req.query.limite) || 200, 1), 500);
    const desde = Math.max(Number(req.query.desde) || 0, 0);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT * FROM clientes
       ORDER BY (fecha_ultima_estancia IS NULL), fecha_ultima_estancia DESC, id DESC
       LIMIT ? OFFSET ?`,
      [limite, desde]
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// GET /api/clientes/:id
// ----------------------------------------------------------------------------
clientesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const cliente = await ClienteModel.findById(Number(req.params.id));
    if (!cliente) throw new NotFoundError('Cliente no encontrado');
    res.json(cliente);
  })
);

// ----------------------------------------------------------------------------
// POST /api/clientes
// ----------------------------------------------------------------------------
const createSchema = z.object({
  tipo_documento: z.enum(['DNI', 'CI', 'Pasaporte', 'Otros']),
  // trim: un texto de solo espacios no cuenta como dato
  numero_documento: z.string().trim().min(1).max(20),
  nombres: z.string().trim().min(1).max(100),
  apellidos: z.string().trim().min(1).max(100),
  fecha_nacimiento: z.string().optional().nullable(),
  nacionalidad: z.string().optional(),
  procedencia: z.string().optional().nullable(),
  motivo_viaje: z
    .enum(['turismo', 'negocios', 'salud', 'familia', 'transito', 'otro'])
    .optional(),
  telefono: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  direccion: z.string().optional().nullable(),
  tipo_cliente: z.enum(['frecuente', 'temporal']).optional(),
  descuento_monto: z.number().min(0).max(1000).optional(),
});

// Solo el admin decide quién es frecuente y cuánto descuento recibe.
function sinDescuentoSiNoEsAdmin<T extends { descuento_monto?: number | undefined; tipo_cliente?: string | undefined }>(
  req: { user?: { rol: string } },
  data: T
): T {
  if (req.user?.rol !== 'admin') {
    const { descuento_monto, tipo_cliente, ...resto } = data;
    void descuento_monto; void tipo_cliente;
    return resto as T;
  }
  return data;
}

/** Cuando el admin marca a alguien como frecuente, recibe el descuento general vigente */
async function descuentoGeneralSiCorresponde<T extends { descuento_monto?: number | undefined; tipo_cliente?: string | undefined }>(
  data: T,
  yaEraFrecuente: boolean
): Promise<T> {
  if (data.tipo_cliente === 'frecuente' && !yaEraFrecuente && data.descuento_monto === undefined) {
    return { ...data, descuento_monto: (await leerConfigFrecuentes()).descuento_monto };
  }
  return data;
}

/** El DNI es fijo: exactamente 8 números (otros documentos no tienen formato único) */
export function validarDocumento(tipo: string | undefined, numero: string | undefined) {
  if (tipo === 'DNI' && numero !== undefined && !/^\d{8}$/.test(numero)) {
    throw new BadRequestError('El DNI debe tener exactamente 8 números');
  }
}

clientesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    // Reserva por teléfono / cliente que aún no trae su documento: se registra con un documento
    // provisional ("PEND-...") para completarlo en el check-in (editando el cliente).
    const cuerpo = { ...(req.body ?? {}) } as Record<string, unknown>;
    if (cuerpo.sin_documento === true) {
      if (!cuerpo.telefono || String(cuerpo.telefono).trim().length < 6) {
        throw new BadRequestError('Sin documento, anota al menos un teléfono para poder ubicar al cliente');
      }
      cuerpo.tipo_documento = 'Otros';
      cuerpo.numero_documento = `PEND-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`;
    }
    delete cuerpo.sin_documento;
    const parsed = createSchema.parse(cuerpo);
    validarDocumento(parsed.tipo_documento, parsed.numero_documento);
    const [yaExiste] = await db.query<RowDataPacket[]>(
      "SELECT id, nombres, apellidos, tipo_documento, numero_documento FROM clientes WHERE tipo_documento = ? AND numero_documento = ?",
      [parsed.tipo_documento, parsed.numero_documento]
    );
    if (yaExiste[0]) {
      throw new ConflictError(
        `Ese ${parsed.tipo_documento} ya está registrado a nombre de ${yaExiste[0].nombres} ${yaExiste[0].apellidos}.`,
        { codigo: 'CLIENTE_EXISTE', cliente_id: yaExiste[0].id }
      );
    }
    const permitido = sinDescuentoSiNoEsAdmin(req, parsed);
    const data = (await descuentoGeneralSiCorresponde(permitido, false)) as unknown as import('../models/cliente.model.js').ClienteCreate;
    const id = await ClienteModel.create(data);
    const cliente = await ClienteModel.findById(id);
    res.status(201).json(cliente);
  })
);

// ----------------------------------------------------------------------------
// PUT /api/clientes/:id
// ----------------------------------------------------------------------------
clientesRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const exists = await ClienteModel.findById(id);
    if (!exists) throw new NotFoundError('Cliente no encontrado');

    const parsed = removeUndefined(createSchema.partial().parse(req.body));
    if (parsed.tipo_documento !== undefined || parsed.numero_documento !== undefined) {
      validarDocumento(parsed.tipo_documento ?? exists.tipo_documento, parsed.numero_documento ?? exists.numero_documento);
    }
    const permitido = sinDescuentoSiNoEsAdmin(req, parsed);
    const data = await descuentoGeneralSiCorresponde(permitido, exists.tipo_cliente === 'frecuente');
    await ClienteModel.update(id, data);

    const updated = await ClienteModel.findById(id);
    res.json(updated);
  })
);

// ============================================================================
// Notas/incidentes de recepción sobre un cliente — historial acumulable para
// saber si conviene volver a recibirlo (ej. causó daños, fue conflictivo).
// ============================================================================

// GET /api/clientes/:id/incidentes
clientesRouter.get(
  '/:id/incidentes',
  asyncHandler(async (req, res) => {
    const clienteId = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ci.id, ci.tipo, ci.descripcion, ci.creado_en,
              CONCAT(u.nombres, ' ', u.apellidos) AS creado_por_nombre
       FROM cliente_incidentes ci
       LEFT JOIN usuarios u ON u.id = ci.creado_por
       WHERE ci.cliente_id = ?
       ORDER BY ci.creado_en DESC`,
      [clienteId]
    );
    res.json(rows);
  })
);

const incidenteSchema = z.object({
  tipo: z.enum(['nota', 'incidente']).default('nota'),
  descripcion: z.string().min(1).max(2000),
});

// POST /api/clientes/:id/incidentes
clientesRouter.post(
  '/:id/incidentes',
  asyncHandler(async (req, res) => {
    const clienteId = Number(req.params.id);
    const exists = await ClienteModel.findById(clienteId);
    if (!exists) throw new NotFoundError('Cliente no encontrado');

    const data = incidenteSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO cliente_incidentes (cliente_id, tipo, descripcion, creado_por)
       VALUES (?, ?, ?, ?)`,
      [clienteId, data.tipo, data.descripcion.trim(), req.user!.userId]
    );

    res.status(201).json({ id: result.insertId, ok: true });
  })
);

// DELETE /api/clientes/incidentes/:incidenteId — solo admin (corregir un error de carga)
clientesRouter.delete(
  '/incidentes/:incidenteId',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.incidenteId);
    const [result] = await db.query<ResultSetHeader>(
      'DELETE FROM cliente_incidentes WHERE id = ?',
      [id]
    );
    if (result.affectedRows === 0) throw new NotFoundError('Registro no encontrado');
    res.json({ ok: true });
  })
);
