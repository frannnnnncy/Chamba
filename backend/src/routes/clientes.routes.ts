import { Router } from 'express';
import { z } from 'zod';
import { ClienteModel } from '../models/cliente.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';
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

// Solo el admin puede fijar/editar el monto de descuento del cliente frecuente.
function sinDescuentoSiNoEsAdmin<T extends { descuento_monto?: number | undefined }>(
  req: { user?: { rol: string } },
  data: T
): T {
  if (data.descuento_monto !== undefined && req.user?.rol !== 'admin') {
    const { descuento_monto, ...resto } = data;
    return resto as T;
  }
  return data;
}

clientesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createSchema.parse(req.body);
    const data = sinDescuentoSiNoEsAdmin(req, parsed) as unknown as import('../models/cliente.model.js').ClienteCreate;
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
    const data = sinDescuentoSiNoEsAdmin(req, parsed);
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
