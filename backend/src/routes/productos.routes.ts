import { Router } from 'express';
import { z } from 'zod';
import { db } from '../config/db.js';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import type { PoolConnection } from 'mysql2/promise';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../utils/errors.js';

export const productosRouter = Router();

productosRouter.use(requireAuth);

// ============================================================================
// PRODUCTOS - CRUD
// ============================================================================

productosRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT p.*,
              (SELECT MAX(r.creado_en) FROM reposiciones_stock r WHERE r.producto_id = p.id) AS ultima_reposicion
       FROM productos p
       WHERE p.activo = TRUE
       ORDER BY p.nombre`
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// Reposición de stock: cuando llega mercadería se SUMA al stock (no se reemplaza el número)
// y queda registrado quién, cuánto y cuándo.
// ----------------------------------------------------------------------------
const reponerSchema = z.object({
  cantidad: z.number().int().min(1).max(100000),
  nota: z.string().trim().max(255).nullable().optional(),
});

// Reponer VARIOS productos de golpe (llegó mercadería de varios): todo o nada
const reponerLoteSchema = z.object({
  items: z.array(z.object({ producto_id: z.number().int().positive(), cantidad: z.number().int().min(1).max(100000) })).min(1).max(300),
  nota: z.string().trim().max(255).nullable().optional(),
});

productosRouter.post(
  '/reponer-lote',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = reponerLoteSchema.parse(req.body);
    const juntos = new Map<number, number>();
    for (const it of data.items) juntos.set(it.producto_id, (juntos.get(it.producto_id) ?? 0) + it.cantidad);

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();
      let unidades = 0;
      for (const [id, cantidad] of juntos) {
        const [filas] = await conn.query<RowDataPacket[]>('SELECT id, nombre, stock, activo FROM productos WHERE id = ? FOR UPDATE', [id]);
        const p = filas[0];
        if (!p) throw new NotFoundError(`Producto ${id} no encontrado`);
        if (!p.activo) throw new BadRequestError(`El producto "${p.nombre}" está desactivado`);
        const antes = Number(p.stock) || 0;
        const despues = antes + cantidad;
        await conn.query('UPDATE productos SET stock = ? WHERE id = ?', [despues, id]);
        await conn.query(
          `INSERT INTO reposiciones_stock (producto_id, cantidad, stock_antes, stock_despues, usuario_id, nota) VALUES (?, ?, ?, ?, ?, ?)`,
          [id, cantidad, antes, despues, req.user!.userId, data.nota || null]
        );
        unidades += cantidad;
      }
      await conn.commit();
      res.status(201).json({ ok: true, productos: juntos.size, unidades });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ----------------------------------------------------------------------------
// Dejar el stock EN un número (inventario / corrección), de varios productos a la vez.
// A diferencia de "reponer" (que suma), aquí se fija el valor. Queda en el mismo historial
// (reposiciones_stock): la cantidad es la diferencia, negativa si el stock bajó.
// ----------------------------------------------------------------------------
const fijarStockLoteSchema = z.object({
  items: z.array(z.object({ producto_id: z.number().int().positive(), stock: z.number().int().min(0).max(100000) })).min(1).max(500),
  nota: z.string().trim().max(200).nullable().optional(),
});

productosRouter.post(
  '/fijar-stock-lote',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = fijarStockLoteSchema.parse(req.body);
    const ids = new Set<number>();
    for (const it of data.items) {
      if (ids.has(it.producto_id)) throw new BadRequestError('Hay un producto repetido en la lista');
      ids.add(it.producto_id);
    }
    const nota = data.nota ? `Ajuste de inventario · ${data.nota}` : 'Ajuste de inventario';

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();
      let subieron = 0;
      let bajaron = 0;
      let sinCambio = 0;
      for (const it of data.items) {
        const [filas] = await conn.query<RowDataPacket[]>('SELECT id, nombre, stock, activo FROM productos WHERE id = ? FOR UPDATE', [it.producto_id]);
        const p = filas[0];
        if (!p) throw new NotFoundError(`Producto ${it.producto_id} no encontrado`);
        if (!p.activo) throw new BadRequestError(`El producto "${p.nombre}" está desactivado`);
        const antes = Number(p.stock) || 0;
        const despues = it.stock;
        await conn.query('UPDATE productos SET stock = ? WHERE id = ?', [despues, it.producto_id]);
        // Si el stock estaba vacío (NULL) también se registra, aunque el número no cambie
        if (despues !== antes || p.stock === null) {
          await conn.query(
            `INSERT INTO reposiciones_stock (producto_id, cantidad, stock_antes, stock_despues, usuario_id, nota) VALUES (?, ?, ?, ?, ?, ?)`,
            [it.producto_id, despues - antes, antes, despues, req.user!.userId, nota]
          );
        }
        if (despues > antes) subieron += 1;
        else if (despues < antes) bajaron += 1;
        else sinCambio += 1;
      }
      await conn.commit();
      res.status(201).json({ ok: true, productos: data.items.length, subieron, bajaron, sin_cambio: sinCambio });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// ----------------------------------------------------------------------------
// Importar productos desde Excel (el archivo se lee en el navegador y llega como filas).
//  · confirmar:false → solo la VISTA PREVIA (qué se crearía / actualizaría / qué filas tienen error).
//  · confirmar:true  → aplica todo en una transacción; si alguna fila tiene error, no se aplica nada.
// Un producto se reconoce por NOMBRE + CONTENIDO (sin importar mayúsculas ni tildes):
// si existe se actualiza solo lo que traiga la fila; si no existe se crea.
// ----------------------------------------------------------------------------
const MAX_FILAS_IMPORTAR = 500;
const celdaSchema = z.union([z.string(), z.number(), z.null()]).optional();
const importarSchema = z.object({
  confirmar: z.boolean().default(false),
  filas: z
    .array(
      z.object({
        fila: z.number().int().positive().optional(),
        nombre: celdaSchema,
        contenido: celdaSchema,
        categoria: celdaSchema,
        precio: celdaSchema,
        precio_compra: celdaSchema,
        stock: celdaSchema,
        stock_minimo: celdaSchema,
        unidad: celdaSchema,
      })
    )
    .min(1, 'El archivo no trae filas')
    .max(MAX_FILAS_IMPORTAR, `Máximo ${MAX_FILAS_IMPORTAR} productos por archivo`),
});

const normaliza = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const textoCelda = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim());

/** Lee un número de una celda ("3,50", "S/ 4", 4). Vacío → undefined. */
function numeroCelda(v: unknown, campo: string, errores: string[], opciones: { entero?: boolean; max?: number } = {}): number | undefined {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) { errores.push(`${campo}: número no válido`); return undefined; }
  }
  const t = textoCelda(v).replace(/s\/\.?/gi, '').replace(/\s/g, '').replace(',', '.');
  if (t === '') return undefined;
  const n = Number(t);
  if (!Number.isFinite(n)) { errores.push(`${campo}: "${textoCelda(v)}" no es un número`); return undefined; }
  if (n < 0) { errores.push(`${campo}: no puede ser negativo`); return undefined; }
  if (opciones.entero && !Number.isInteger(n)) { errores.push(`${campo}: debe ser un número entero`); return undefined; }
  if (opciones.max !== undefined && n > opciones.max) { errores.push(`${campo}: demasiado grande`); return undefined; }
  return n;
}

type Existente = RowDataPacket & {
  id: number; nombre: string; contenido: string | null; precio: string | number; precio_compra: string | number | null;
  stock: number | null; stock_minimo: number; unidad_medida: string; categoria: string; categoria_pos: string; activo: number;
};
type Operacion =
  | { tipo: 'crear'; datos: { nombre: string; contenido: string | null; categoria: string; categoria_pos: string; precio: number; precio_compra: number | null; stock: number; stock_minimo: number; unidad: string } }
  | { tipo: 'actualizar'; id: number; cambios: Record<string, unknown>; stockAntes: number; stockDespues: number | null };
interface FilaPlan {
  fila: number;
  nombre: string;
  contenido: string | null;
  accion: 'crear' | 'actualizar' | 'sin_cambios' | 'error';
  detalle: string[];
  errores: string[];
}

function planificarImportacion(
  filas: z.infer<typeof importarSchema>['filas'],
  existentes: Existente[],
  categorias: { value: string; label: string }[]
): { plan: FilaPlan[]; operaciones: Operacion[] } {
  const porClave = new Map<string, Existente[]>();
  for (const e of existentes) {
    const k = `${normaliza(e.nombre)}|${normaliza(e.contenido ?? '')}`;
    porClave.set(k, [...(porClave.get(k) ?? []), e]);
  }
  const porCategoria = new Map<string, string>();
  for (const c of categorias) { porCategoria.set(normaliza(c.value), c.value); porCategoria.set(normaliza(c.label), c.value); }
  const dinero = (n: number) => `S/ ${n.toFixed(2)}`;

  const vistos = new Set<string>();
  const plan: FilaPlan[] = [];
  const operaciones: Operacion[] = [];

  filas.forEach((f, i) => {
    const errores: string[] = [];
    const detalle: string[] = [];
    const nombre = textoCelda(f.nombre);
    const contenidoTxt = textoCelda(f.contenido);
    const contenido = contenidoTxt || null;
    const fila = f.fila ?? i + 2;
    const base = { fila, nombre: nombre || '(sin nombre)', contenido };

    if (!nombre) errores.push('Falta el nombre del producto');
    if (nombre.length > 100) errores.push('El nombre es demasiado largo (máx. 100 letras)');
    if (contenidoTxt.length > 30) errores.push('El contenido es demasiado largo (máx. 30 letras)');
    const unidadTxt = textoCelda(f.unidad);
    if (unidadTxt.length > 20) errores.push('La unidad es demasiado larga (máx. 20 letras)');

    let categoriaPos: string | undefined;
    const catTxt = textoCelda(f.categoria);
    if (catTxt) {
      categoriaPos = porCategoria.get(normaliza(catTxt));
      if (!categoriaPos) errores.push(`La categoría "${catTxt}" no existe. Usa una de: ${categorias.map((c) => c.label).join(', ')}`);
    }
    const precio = numeroCelda(f.precio, 'Precio de venta', errores, { max: 100000 });
    const precioCompra = numeroCelda(f.precio_compra, 'Precio de compra', errores, { max: 100000 });
    const stock = numeroCelda(f.stock, 'Stock', errores, { entero: true, max: 100000 });
    const stockMinimo = numeroCelda(f.stock_minimo, 'Stock mínimo', errores, { entero: true, max: 100000 });

    const clave = `${normaliza(nombre)}|${normaliza(contenidoTxt)}`;
    if (nombre) {
      if (vistos.has(clave)) errores.push('Este producto está repetido en el archivo');
      vistos.add(clave);
    }

    const coincidencias = nombre ? porClave.get(clave) ?? [] : [];
    if (errores.length === 0 && coincidencias.length > 1) {
      errores.push(`Hay ${coincidencias.length} productos con ese mismo nombre y contenido en el catálogo; edítalo a mano`);
    }
    if (errores.length > 0) { plan.push({ ...base, accion: 'error', detalle, errores }); return; }

    if (coincidencias.length === 0) {
      if (precio === undefined) { plan.push({ ...base, accion: 'error', detalle, errores: ['Para crear un producto nuevo falta el precio de venta'] }); return; }
      const posFinal = categoriaPos ?? 'otros';
      operaciones.push({
        tipo: 'crear',
        datos: {
          nombre, contenido, categoria_pos: posFinal,
          categoria: posFinal === 'cafeteria_autoservicio' ? 'consumible' : 'surtido',
          precio, precio_compra: precioCompra ?? null, stock: stock ?? 0, stock_minimo: stockMinimo ?? 5, unidad: unidadTxt || 'unidad',
        },
      });
      detalle.push(`Precio ${dinero(precio)}`, `Stock inicial ${stock ?? 0}`);
      if (categoriaPos) detalle.push(`Categoría: ${categorias.find((c) => c.value === categoriaPos)?.label ?? categoriaPos}`);
      plan.push({ ...base, accion: 'crear', detalle, errores });
      return;
    }

    const e = coincidencias[0];
    if (!e) return;
    const cambios: Record<string, unknown> = {};
    if (!e.activo) { cambios.activo = 1; detalle.push('Estaba desactivado: se vuelve a activar'); }
    if (precio !== undefined && Number(e.precio) !== precio) { cambios.precio = precio; detalle.push(`Precio ${dinero(Number(e.precio))} → ${dinero(precio)}`); }
    if (precioCompra !== undefined && Number(e.precio_compra ?? -1) !== precioCompra) { cambios.precio_compra = precioCompra; detalle.push(`Precio de compra → ${dinero(precioCompra)}`); }
    if (stockMinimo !== undefined && Number(e.stock_minimo) !== stockMinimo) { cambios.stock_minimo = stockMinimo; detalle.push(`Stock mínimo ${e.stock_minimo} → ${stockMinimo}`); }
    if (unidadTxt && unidadTxt !== e.unidad_medida) { cambios.unidad_medida = unidadTxt; detalle.push(`Unidad ${e.unidad_medida} → ${unidadTxt}`); }
    if (categoriaPos && categoriaPos !== e.categoria_pos) { cambios.categoria_pos = categoriaPos; detalle.push(`Categoría → ${categorias.find((c) => c.value === categoriaPos)?.label ?? categoriaPos}`); }
    const stockAntes = Number(e.stock) || 0;
    let stockDespues: number | null = null;
    if (stock !== undefined && (stock !== stockAntes || e.stock === null)) {
      cambios.stock = stock; stockDespues = stock;
      detalle.push(`Stock ${e.stock === null ? 'vacío' : stockAntes} → ${stock}`);
    }
    if (Object.keys(cambios).length === 0) { plan.push({ ...base, accion: 'sin_cambios', detalle: ['Ya está igual'], errores }); return; }
    operaciones.push({ tipo: 'actualizar', id: e.id, cambios, stockAntes, stockDespues });
    plan.push({ ...base, accion: 'actualizar', detalle, errores });
  });

  return { plan, operaciones };
}

productosRouter.post(
  '/importar',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = importarSchema.parse(req.body);
    const conn = (await db.getConnection()) as PoolConnection;
    try {
      if (data.confirmar) await conn.beginTransaction();
      const [existentes] = await conn.query<Existente[]>(
        `SELECT id, nombre, contenido, precio, precio_compra, stock, stock_minimo, unidad_medida, categoria, categoria_pos, activo
           FROM productos${data.confirmar ? ' FOR UPDATE' : ''}`
      );
      const [cats] = await conn.query<RowDataPacket[]>('SELECT `value`, label FROM categorias_tienda');
      const categorias = cats.map((c) => ({ value: String(c.value), label: String(c.label) }));

      const { plan, operaciones } = planificarImportacion(data.filas, existentes, categorias);
      const resumen = {
        total: plan.length,
        crear: plan.filter((p) => p.accion === 'crear').length,
        actualizar: plan.filter((p) => p.accion === 'actualizar').length,
        sin_cambios: plan.filter((p) => p.accion === 'sin_cambios').length,
        errores: plan.filter((p) => p.accion === 'error').length,
      };

      if (!data.confirmar) {
        res.json({ aplicado: false, resumen, filas: plan });
        return;
      }
      if (resumen.errores > 0) throw new BadRequestError(`Hay ${resumen.errores} fila(s) con error. Corrígelas en el Excel y vuelve a subirlo: no se aplicó nada.`);
      if (operaciones.length === 0) throw new BadRequestError('No hay nada que cambiar: todo ya estaba igual.');

      const usuarioId = req.user!.userId;
      for (const op of operaciones) {
        if (op.tipo === 'crear') {
          const d = op.datos;
          const [r] = await conn.query<ResultSetHeader>(
            `INSERT INTO productos (nombre, contenido, categoria, categoria_pos, precio, precio_compra, stock, stock_minimo, unidad_medida, activo)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
            [d.nombre, d.contenido, d.categoria, d.categoria_pos, d.precio, d.precio_compra, d.stock, d.stock_minimo, d.unidad]
          );
          if (d.stock > 0) {
            await conn.query(
              `INSERT INTO reposiciones_stock (producto_id, cantidad, stock_antes, stock_despues, usuario_id, nota) VALUES (?, ?, 0, ?, ?, ?)`,
              [r.insertId, d.stock, d.stock, usuarioId, 'Stock inicial · importación desde Excel']
            );
          }
        } else {
          const campos = Object.keys(op.cambios);
          await conn.query(`UPDATE productos SET ${campos.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...campos.map((c) => op.cambios[c]), op.id]);
          if (op.stockDespues !== null) {
            await conn.query(
              `INSERT INTO reposiciones_stock (producto_id, cantidad, stock_antes, stock_despues, usuario_id, nota) VALUES (?, ?, ?, ?, ?, ?)`,
              [op.id, op.stockDespues - op.stockAntes, op.stockAntes, op.stockDespues, usuarioId, 'Ajuste de inventario · importación desde Excel']
            );
          }
        }
      }
      await conn.commit();
      res.status(201).json({ aplicado: true, resumen, filas: plan });
    } catch (err) {
      if (data.confirmar) await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

productosRouter.post(
  '/:id/reponer',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = reponerSchema.parse(req.body);

    const conn = (await db.getConnection()) as PoolConnection;
    try {
      await conn.beginTransaction();
      const [filas] = await conn.query<RowDataPacket[]>(
        'SELECT id, nombre, stock, activo FROM productos WHERE id = ? FOR UPDATE',
        [id]
      );
      const producto = filas[0];
      if (!producto) throw new NotFoundError('Producto no encontrado');
      if (!producto.activo) throw new BadRequestError('El producto está desactivado');

      const antes = Number(producto.stock) || 0;
      const despues = antes + data.cantidad;
      await conn.query('UPDATE productos SET stock = ? WHERE id = ?', [despues, id]);
      await conn.query(
        `INSERT INTO reposiciones_stock (producto_id, cantidad, stock_antes, stock_despues, usuario_id, nota)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, data.cantidad, antes, despues, req.user!.userId, data.nota || null]
      );
      await conn.commit();
      res.status(201).json({ ok: true, producto_nombre: producto.nombre, stock_antes: antes, stock_despues: despues });
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  })
);

// Últimas reposiciones de un producto
productosRouter.get(
  '/:id/reposiciones',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.id, r.cantidad, r.stock_antes, r.stock_despues, r.nota, r.creado_en,
              CONCAT(u.nombres, ' ', u.apellidos) AS usuario_nombre
       FROM reposiciones_stock r
       LEFT JOIN usuarios u ON u.id = r.usuario_id
       WHERE r.producto_id = ?
       ORDER BY r.creado_en DESC, r.id DESC
       LIMIT 30`,
      [id]
    );
    res.json(rows);
  })
);

/** Mismos valores que el enum de la columna productos.categoria */
const categoriaProductoSchema = z.enum(['alquiler', 'consumible', 'servicio', 'surtido', 'otro']);

const updateProductoSchema = z.object({
  nombre: z.string().min(1).max(100).optional(),
  descripcion: z.string().nullable().optional(),
  precio: z.number().min(0).optional(),
  stock: z.number().min(0).int().optional(),
  /** Se avisa para reponer cuando el stock baja de esta cantidad */
  stock_minimo: z.number().min(0).int().optional(),
  unidad_medida: z.string().max(20).optional(),
  categoria: categoriaProductoSchema.optional(),
  categoria_pos: z.string().max(30).optional(),
  contenido: z.string().nullable().optional(),
  activo: z.boolean().optional(),
});

productosRouter.put(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateProductoSchema.parse(req.body);

    const [exists] = await db.query<RowDataPacket[]>(
      'SELECT id FROM productos WHERE id = ?',
      [id]
    );
    if (exists.length === 0) throw new NotFoundError('Producto no encontrado');

    const fields: string[] = [];
    const values: unknown[] = [];
    for (const [key, val] of Object.entries(data)) {
      fields.push(`${key} = ?`);
      values.push(val);
    }
    if (fields.length === 0) {
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM productos WHERE id = ?',
        [id]
      );
      res.json(rows[0]);
      return;
    }
    values.push(id);

    await db.query(`UPDATE productos SET ${fields.join(', ')} WHERE id = ?`, values);

    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM productos WHERE id = ?',
      [id]
    );
    res.json(rows[0]);
  })
);

const createProductoSchema = z.object({
  nombre: z.string().min(1).max(100),
  descripcion: z.string().nullable().optional(),
  precio: z.number().min(0),
  stock: z.number().min(0).int().default(0),
  stock_minimo: z.number().min(0).int().default(5),
  unidad_medida: z.string().max(20).default('unidad'),
  categoria: categoriaProductoSchema.default('otro'),
  categoria_pos: z.string().max(30).default('otros'),
  contenido: z.string().nullable().optional(),
});

productosRouter.post(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const data = createProductoSchema.parse(req.body);
    const [result] = await db.query<ResultSetHeader>(
      `INSERT INTO productos (nombre, descripcion, precio, stock, stock_minimo, unidad_medida, categoria, categoria_pos, contenido, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
      [
        data.nombre,
        data.descripcion ?? null,
        data.precio,
        data.stock,
        data.stock_minimo,
        data.unidad_medida,
        data.categoria,
        data.categoria_pos,
        data.contenido ?? null,
      ]
    );
    const [rows] = await db.query<RowDataPacket[]>(
      'SELECT * FROM productos WHERE id = ?',
      [result.insertId]
    );
    res.status(201).json(rows[0]);
  })
);

// ============================================================================
// VENTAS - CON NOMBRES DE COLUMNAS CORRECTOS:
// vendido_por_usuario_id (no recepcionista_id)
// fecha_venta (no fecha)
// ============================================================================

productosRouter.get(
  '/ventas/lista',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const desde =
      typeof req.query.desde === 'string' && req.query.desde
        ? req.query.desde
        : null;
    const hasta =
      typeof req.query.hasta === 'string' && req.query.hasta
        ? req.query.hasta
        : null;
    const habitacion_id = req.query.habitacion_id
      ? Number(req.query.habitacion_id)
      : null;

    const where: string[] = [];
    const params: unknown[] = [];
    if (desde) {
      where.push('DATE(v.fecha_venta) >= ?');
      params.push(desde);
    }
    if (hasta) {
      where.push('DATE(v.fecha_venta) <= ?');
      params.push(hasta);
    }
    if (habitacion_id) {
      where.push('r.habitacion_id = ?');
      params.push(habitacion_id);
    }
    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         v.id, v.cantidad, v.precio_unitario, v.subtotal,
         v.fecha_venta AS fecha, v.notas,
         v.metodo_pago, v.numero_operacion, v.telefono_pago, v.pagado,
         p.id AS producto_id, p.nombre AS producto_nombre, p.unidad_medida,
         r.habitacion_id AS habitacion_id,
         h.numero AS habitacion_numero,
         CONCAT(u.nombres, ' ', u.apellidos) AS vendedor_nombre,
         r.codigo AS reserva_codigo,
         COALESCE(v.cliente_id, r.cliente_id) AS cliente_id,
         COALESCE(CONCAT(c.nombres, ' ', c.apellidos), CONCAT(c2.nombres, ' ', c2.apellidos)) AS cliente_nombre
       FROM ventas_productos v
       JOIN productos p ON p.id = v.producto_id
       LEFT JOIN reservas r ON r.id = v.reserva_id
       LEFT JOIN habitaciones h ON h.id = r.habitacion_id
       LEFT JOIN usuarios u ON u.id = v.vendido_por_usuario_id
       LEFT JOIN clientes c ON c.id = v.cliente_id
       LEFT JOIN clientes c2 ON c2.id = r.cliente_id
       ${whereClause}
       ORDER BY v.fecha_venta DESC
       LIMIT 200`,
      params
    );

    res.json(rows);
  })
);

const createVentaSchema = z
  .object({
    producto_id: z.number().int().positive(),
    cantidad: z.number().int().positive(),
    habitacion_id: z.number().int().positive().nullable().optional(),
    reserva_id: z.number().int().positive().nullable().optional(),
    cliente_id: z.number().int().positive().nullable().optional(),
    metodo_pago: z
      .enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia', 'pendiente'])
      .default('efectivo'),
    numero_operacion: z.string().max(50).nullable().optional(),
    telefono_pago: z.string().max(20).nullable().optional(),
    notas: z.string().nullable().optional(),
  })
  .refine(
    (data) => {
      if (
        ['yape', 'plin', 'transferencia'].includes(data.metodo_pago) &&
        !data.numero_operacion
      ) {
        return false;
      }
      return true;
    },
    {
      message: 'Para Yape, Plin o Transferencia es obligatorio el N° de operación',
      path: ['numero_operacion'],
    }
  )
  .refine(
    (data) => {
      if (data.metodo_pago === 'pendiente' && !data.habitacion_id && !data.reserva_id) {
        return false;
      }
      return true;
    },
    {
      message: 'Para cargar a cuenta pendiente hace falta indicar la habitación',
      path: ['habitacion_id'],
    }
  );

productosRouter.post(
  '/ventas',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const data = createVentaSchema.parse(req.body);

    const [productos] = await db.query<RowDataPacket[]>(
      'SELECT id, nombre, precio, stock, activo FROM productos WHERE id = ?',
      [data.producto_id]
    );
    const producto = productos[0];
    if (!producto) throw new NotFoundError('Producto no encontrado');
    if (!producto.activo) throw new BadRequestError('El producto está desactivado');
    if (producto.stock < data.cantidad) {
      throw new BadRequestError(
        `Stock insuficiente. Disponible: ${producto.stock}, solicitado: ${data.cantidad}`
      );
    }

    const precio_unitario = Number(producto.precio);

    // Si se envía habitacion_id sin reserva_id, buscar la reserva activa
    let reservaId: number | null = data.reserva_id ?? null;
    if (reservaId && data.metodo_pago === 'pendiente') {
      // Un cargo a cuenta solo vale sobre una reserva que sigue abierta: si no, la deuda quedaría perdida
      const [abiertas] = await db.query<RowDataPacket[]>(
        `SELECT id FROM reservas WHERE id = ? AND estado IN ('activa','fecha_abierta')`,
        [reservaId]
      );
      if (abiertas.length === 0) {
        throw new BadRequestError('Esa reserva no está activa: no se puede cargar el consumo a su cuenta');
      }
    }
    if (!reservaId && data.habitacion_id) {
      const [reservas] = await db.query<RowDataPacket[]>(
        `SELECT id FROM reservas
         WHERE habitacion_id = ? AND estado IN ('activa','fecha_abierta')
         ORDER BY (fecha_check_in <= NOW()) DESC, fecha_check_in DESC LIMIT 1`,
        [data.habitacion_id]
      );
      const reservaActiva = reservas[0];
      if (reservaActiva) {
        reservaId = reservaActiva.id;
      }
    }
    if (data.metodo_pago === 'pendiente' && !reservaId) {
      throw new BadRequestError('Esa habitación no tiene un huésped alojado: no hay cuenta a la que cargar el consumo');
    }

    // El descuento de stock y el registro de la venta van juntos: si dos personas venden la última
    // unidad a la vez, solo una lo logra (el UPDATE condicionado es atómico) y, si algo falla, el stock se devuelve.
    const conn = (await db.getConnection()) as PoolConnection;
    let ventaId: number;
    try {
      await conn.beginTransaction();
      const [descuento] = await conn.query<ResultSetHeader>(
        'UPDATE productos SET stock = stock - ? WHERE id = ? AND stock >= ?',
        [data.cantidad, data.producto_id, data.cantidad]
      );
      if (descuento.affectedRows === 0) {
        throw new BadRequestError('Stock insuficiente: otra venta acaba de agotar el producto');
      }
      const [result] = await conn.query<ResultSetHeader>(
        `INSERT INTO ventas_productos
          (producto_id, cantidad, precio_unitario, reserva_id,
           vendido_por_usuario_id, metodo_pago, numero_operacion, telefono_pago,
           fecha_venta, notas, pagado, pagado_en, cliente_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
        [
          data.producto_id,
          data.cantidad,
          precio_unitario,
          reservaId,
          req.user!.userId,
          data.metodo_pago,
          data.numero_operacion ?? null,
          data.telefono_pago ?? null,
          data.notas ?? null,
          data.metodo_pago === 'pendiente' ? 0 : 1,
          data.metodo_pago === 'pendiente' ? null : new Date(),
          data.cliente_id ?? null,
        ]
      );
      ventaId = result.insertId;
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }

    res.status(201).json({
      id: ventaId,
      producto_nombre: producto.nombre,
      subtotal: precio_unitario * data.cantidad,
      ok: true,
    });
  })
);

productosRouter.get(
  '/ventas/resumen',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const desde =
      typeof req.query.desde === 'string' && req.query.desde
        ? req.query.desde
        : null;
    const hasta =
      typeof req.query.hasta === 'string' && req.query.hasta
        ? req.query.hasta
        : null;

    const buildWhere = () => {
      const w: string[] = [];
      const p: unknown[] = [];
      if (desde) {
        w.push('DATE(v.fecha_venta) >= ?');
        p.push(desde);
      }
      if (hasta) {
        w.push('DATE(v.fecha_venta) <= ?');
        p.push(hasta);
      }
      return { sql: w.length > 0 ? 'WHERE ' + w.join(' AND ') : '', params: p };
    };

    const w1 = buildWhere();
    const [porProducto] = await db.query<RowDataPacket[]>(
      `SELECT
         p.id, p.nombre,
         COALESCE(SUM(v.cantidad), 0) AS total_unidades,
         COALESCE(SUM(v.subtotal), 0) AS total_ingresos,
         COUNT(v.id) AS num_ventas
       FROM ventas_productos v
       JOIN productos p ON p.id = v.producto_id
       ${w1.sql}
       GROUP BY p.id
       ORDER BY total_ingresos DESC`,
      w1.params
    );

    const w2 = buildWhere();
    const [totales] = await db.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_ventas,
         COALESCE(SUM(subtotal), 0) AS total_ingresos,
         COALESCE(SUM(cantidad), 0) AS total_unidades
       FROM ventas_productos v
       ${w2.sql}`,
      w2.params
    );

    res.json({
      totales: {
        total_ventas: Number(totales[0]?.total_ventas) || 0,
        total_ingresos: Number(totales[0]?.total_ingresos) || 0,
        total_unidades: Number(totales[0]?.total_unidades) || 0,
      },
      por_producto: porProducto.map((p) => ({
        ...p,
        total_unidades: Number(p.total_unidades) || 0,
        total_ingresos: Number(p.total_ingresos) || 0,
        num_ventas: Number(p.num_ventas) || 0,
      })),
    });
  })
);

// Resumen del día para las tarjetas del dashboard: solo cuenta lo ya cobrado
// (las ventas "pendiente" cargadas a una habitación entran cuando se liquidan).
productosRouter.get(
  '/ventas/resumen/hoy',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS total_ventas,
         COALESCE(SUM(subtotal), 0) AS total_monto
       FROM ventas_productos
       WHERE pagado = 1 AND DATE(COALESCE(pagado_en, fecha_venta)) = CURDATE()`
    );
    res.json({
      total_ventas: Number(rows[0]?.total_ventas) || 0,
      total_monto: Number(rows[0]?.total_monto) || 0,
    });
  })
);

// ============================================================================
// Cuenta pendiente por habitación (ventas cargadas, aún no cobradas)
// El filtro por r.estado evita que compras impagas de un huésped que ya hizo
// check-out (y que el recepcionista olvidó cobrar) se le carguen al siguiente
// ocupante de la misma habitación.
// ============================================================================

productosRouter.get(
  '/ventas/pendientes/:habitacionId',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const habitacionId = Number(req.params.habitacionId);

    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT vp.id, vp.producto_id, p.nombre AS producto_nombre, vp.cantidad,
              vp.precio_unitario, vp.subtotal, vp.fecha_venta, vp.notas
       FROM ventas_productos vp
       JOIN productos p ON p.id = vp.producto_id
       JOIN reservas r ON r.id = vp.reserva_id
       WHERE r.habitacion_id = ? AND vp.pagado = 0
         AND r.estado IN ('activa', 'fecha_abierta')
       ORDER BY vp.fecha_venta ASC`,
      [habitacionId]
    );

    const total = rows.reduce((sum, r) => sum + Number(r.subtotal), 0);
    res.json({ items: rows, total });
  })
);

// POST /api/productos/ventas/pendientes/:habitacionId/liquidar
// Marca TODAS las ventas pendientes de esa habitación como pagadas de una vez
// (para usar en el check-out). metodo_pago es el método real con el que pagó.
const liquidarSchema = z.object({
  metodo_pago: z.enum(['efectivo', 'tarjeta', 'yape', 'plin', 'transferencia']),
  numero_operacion: z.string().max(50).nullable().optional(),
}).refine(
  (data) => !['yape', 'plin', 'transferencia'].includes(data.metodo_pago) || !!data.numero_operacion,
  { message: 'Para Yape, Plin o Transferencia es obligatorio el N° de operación', path: ['numero_operacion'] }
);

productosRouter.post(
  '/ventas/pendientes/:habitacionId/liquidar',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (req, res) => {
    const habitacionId = Number(req.params.habitacionId);
    const data = liquidarSchema.parse(req.body);

    const [result] = await db.query<ResultSetHeader>(
      `UPDATE ventas_productos vp
       JOIN reservas r ON r.id = vp.reserva_id
       SET vp.metodo_pago = ?, vp.numero_operacion = ?, vp.pagado = 1, vp.pagado_en = NOW()
       WHERE r.habitacion_id = ? AND vp.pagado = 0
         AND r.estado IN ('activa', 'fecha_abierta')`,
      [data.metodo_pago, data.numero_operacion ?? null, habitacionId]
    );

    res.json({ ok: true, ventas_liquidadas: result.affectedRows });
  })
);
