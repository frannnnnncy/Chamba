// 21 — Importar productos desde Excel (vista previa + aplicar, todo o nada) y
// dejar el stock de varios productos EN un número (inventario).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');

const producto = async (nombre, contenido = null) =>
  (await consulta('SELECT * FROM productos WHERE nombre = ? AND (contenido <=> ?)', [nombre, contenido]))[0];

describe('Productos: dejar el stock en un número (de varios a la vez)', () => {
  let a;
  let b;
  before(async () => {
    [a, b] = await consulta('SELECT id FROM productos WHERE activo = 1 ORDER BY id LIMIT 2');
    await consulta('UPDATE productos SET stock = 2 WHERE id = ?', [a.id]);
    await consulta('UPDATE productos SET stock = 40 WHERE id = ?', [b.id]);
  });
  const stock = async (id) => Number((await consulta('SELECT stock s FROM productos WHERE id = ?', [id]))[0].s);

  it('fija el stock (sube y baja) y deja la diferencia en el historial', async () => {
    const r = await admin.post('/productos/fijar-stock-lote', {
      items: [{ producto_id: a.id, stock: 25 }, { producto_id: b.id, stock: 25 }],
      nota: 'Inventario de diciembre',
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.deepEqual([r.datos.productos, r.datos.subieron, r.datos.bajaron], [2, 1, 1]);
    assert.equal(await stock(a.id), 25);
    assert.equal(await stock(b.id), 25);
    const filas = await consulta(
      "SELECT producto_id, cantidad, stock_antes, stock_despues, nota FROM reposiciones_stock WHERE nota LIKE 'Ajuste de inventario · Inventario de diciembre' AND producto_id IN (?, ?) ORDER BY producto_id",
      [a.id, b.id]
    );
    assert.equal(filas.length, 2);
    const fa = filas.find((f) => f.producto_id === a.id);
    const fb = filas.find((f) => f.producto_id === b.id);
    assert.equal(Number(fa.cantidad), 23);
    assert.equal(Number(fb.cantidad), -15);
    assert.equal(Number(fb.stock_antes), 40);
    assert.equal(Number(fb.stock_despues), 25);
  });

  it('un producto con el stock vacío (NULL) también se puede fijar', async () => {
    await consulta('UPDATE productos SET stock = NULL WHERE id = ?', [a.id]);
    const r = await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 25 }] });
    assert.equal(r.status, 201);
    assert.equal(await stock(a.id), 25);
  });

  it('si uno no existe o está repetido, NO se cambia ninguno', async () => {
    await consulta('UPDATE productos SET stock = 7 WHERE id = ?', [a.id]);
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 99 }, { producto_id: 99999999, stock: 5 }] })).status, 404);
    assert.equal(await stock(a.id), 7);
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 1 }, { producto_id: a.id, stock: 2 }] })).status, 400);
    assert.equal(await stock(a.id), 7);
  });

  it('valida los números; solo el administrador', async () => {
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [] })).status, 400);
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: -1 }] })).status, 400);
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 2.5 }] })).status, 400);
    assert.equal((await admin.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 0 }] })).status, 201, 'cero es válido');
    assert.equal((await recepcion.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 5 }] })).status, 403);
    assert.equal((await limpieza.post('/productos/fijar-stock-lote', { items: [{ producto_id: a.id, stock: 5 }] })).status, 403);
  });
});

describe('Productos: importar desde Excel', () => {
  const sufijo = unico();
  const nuevoA = `Galleta Prueba ${sufijo}`;
  const nuevoB = `Plato Prueba ${sufijo}`;
  let existente;
  before(async () => {
    existente = (await consulta("SELECT id, nombre, contenido, precio, stock FROM productos WHERE activo = 1 AND categoria = 'surtido' AND contenido IS NOT NULL ORDER BY id LIMIT 1"))[0];
    assert.ok(existente, 'se necesita un producto surtido con contenido');
  });

  it('la vista previa dice qué se crea y qué se actualiza, sin cambiar nada', async () => {
    const antes = Number((await consulta('SELECT COUNT(*) n FROM productos'))[0].n);
    const r = await admin.post('/productos/importar', {
      confirmar: false,
      filas: [
        { fila: 2, nombre: nuevoA, contenido: '100g', categoria: 'Galletas', precio: '3,50', stock: 25 },
        // el mismo producto escrito distinto (mayúsculas y espacios) se reconoce y se actualiza
        { fila: 3, nombre: `  ${existente.nombre.toUpperCase()} `, contenido: existente.contenido, precio: Number(existente.precio) + 1 },
      ],
    });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.aplicado, false);
    assert.deepEqual(
      [r.datos.resumen.crear, r.datos.resumen.actualizar, r.datos.resumen.errores],
      [1, 1, 0]
    );
    assert.equal(r.datos.filas[0].accion, 'crear');
    assert.equal(r.datos.filas[1].accion, 'actualizar');
    assert.equal(Number((await consulta('SELECT COUNT(*) n FROM productos'))[0].n), antes, 'la vista previa no crea nada');
  });

  it('al confirmar crea, actualiza y registra el stock en el historial', async () => {
    const nuevoPrecio = Number(existente.precio) + 1;
    const r = await admin.post('/productos/importar', {
      confirmar: true,
      filas: [
        { nombre: nuevoA, contenido: '100g', categoria: 'galletas', precio: 3.5, stock: 25, stock_minimo: 8, unidad: 'paquete' },
        { nombre: nuevoB, categoria: 'cafeteria_autoservicio', precio: 12 },
        { nombre: existente.nombre, contenido: existente.contenido, precio: nuevoPrecio, stock: 25 },
      ],
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.aplicado, true);
    assert.deepEqual([r.datos.resumen.crear, r.datos.resumen.actualizar], [2, 1]);

    const a = await producto(nuevoA, '100g');
    assert.equal(Number(a.precio), 3.5);
    assert.equal(Number(a.stock), 25);
    assert.equal(Number(a.stock_minimo), 8);
    assert.equal(a.unidad_medida, 'paquete');
    assert.equal(a.categoria_pos, 'galletas');
    assert.equal(a.categoria, 'surtido');
    assert.equal(a.activo, 1);

    const b = await producto(nuevoB);
    assert.equal(b.categoria, 'consumible', 'lo de cafetería se crea como consumible');
    assert.equal(Number(b.stock), 0);

    const e = (await consulta('SELECT precio, stock FROM productos WHERE id = ?', [existente.id]))[0];
    assert.equal(Number(e.precio), nuevoPrecio);
    assert.equal(Number(e.stock), 25);

    const hist = await consulta('SELECT cantidad, stock_antes, stock_despues, nota FROM reposiciones_stock WHERE producto_id = ? ORDER BY id DESC LIMIT 1', [a.id]);
    assert.equal(Number(hist[0].stock_despues), 25);
    assert.match(hist[0].nota, /importación/);
  });

  it('repetir el mismo archivo no cambia nada (sin cambios)', async () => {
    const filas = [{ nombre: nuevoA, contenido: '100g', categoria: 'Galletas', precio: 3.5, stock: 25 }];
    const r = await admin.post('/productos/importar', { confirmar: false, filas });
    assert.equal(r.datos.resumen.sin_cambios, 1);
    assert.equal(r.datos.filas[0].accion, 'sin_cambios');
    const c = await admin.post('/productos/importar', { confirmar: true, filas });
    assert.equal(c.status, 400, 'no hay nada que aplicar');
  });

  it('si una fila tiene error, no se aplica NADA (todo o nada)', async () => {
    const nombreOk = `Nuevo ok ${sufijo}`;
    const filas = [
      { nombre: nombreOk, precio: 5 },
      { nombre: `Sin precio ${sufijo}` },
      { nombre: `Cat mala ${sufijo}`, precio: 2, categoria: 'no existe' },
      { nombre: `Precio malo ${sufijo}`, precio: 'abc' },
      { nombre: `Stock malo ${sufijo}`, precio: 2, stock: 1.5 },
      { nombre: `Negativo ${sufijo}`, precio: -4 },
      { precio: 3 },
      { nombre: nombreOk, precio: 5 },
    ];
    const prev = await admin.post('/productos/importar', { confirmar: false, filas });
    assert.equal(prev.status, 200);
    assert.equal(prev.datos.resumen.errores, 7, JSON.stringify(prev.datos.resumen));
    assert.equal(prev.datos.filas[0].accion, 'crear', 'la fila buena se ve bien en la vista previa');
    assert.match(prev.datos.filas[2].errores[0], /no existe/);
    assert.match(prev.datos.filas[7].errores[0], /repetido/);

    const r = await admin.post('/productos/importar', { confirmar: true, filas });
    assert.equal(r.status, 400);
    assert.equal(await producto(nombreOk), undefined, 'ni siquiera la fila buena se creó');
  });

  it('un producto desactivado que vuelve en el archivo se reactiva', async () => {
    await consulta('UPDATE productos SET activo = 0 WHERE nombre = ? AND contenido = ?', [nuevoA, '100g']);
    const r = await admin.post('/productos/importar', { confirmar: true, filas: [{ nombre: nuevoA, contenido: '100g', precio: 4 }] });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const a = await producto(nuevoA, '100g');
    assert.equal(a.activo, 1);
    assert.equal(Number(a.precio), 4);
  });

  it('valida el archivo; solo el administrador', async () => {
    assert.equal((await admin.post('/productos/importar', { filas: [] })).status, 400);
    const muchas = Array.from({ length: 501 }, (_, i) => ({ nombre: `x${i}`, precio: 1 }));
    assert.equal((await admin.post('/productos/importar', { filas: muchas })).status, 400);
    assert.equal((await admin.post('/productos/importar', { filas: [{ nombre: 'x', precio: 1 }], confirmar: 'si' })).status, 400);
    assert.equal((await recepcion.post('/productos/importar', { filas: [{ nombre: 'x', precio: 1 }] })).status, 403);
    assert.equal((await limpieza.post('/productos/importar', { filas: [{ nombre: 'x', precio: 1 }], confirmar: true })).status, 403);
  });
});
