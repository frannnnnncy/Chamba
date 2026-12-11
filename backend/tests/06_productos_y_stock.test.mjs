// 06 — Productos, stock y alertas de stock bajo por urgencia
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');

const crearProducto = async (extra = {}) => {
  const r = await admin.post('/productos', { nombre: `Producto ${unico()}`, precio: 4.5, stock: 20, ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return r.datos;
};
const alertaDe = async (productoId) =>
  (await admin.get('/notificaciones')).datos.find((a) => a.tipo === 'stock_bajo' && a.entidad_id === productoId);

describe('Catálogo de productos', () => {
  it('el catálogo inicial trae los 193 productos activos', async () => {
    const r = await admin.get('/productos');
    assert.equal(r.status, 200);
    assert.equal(r.datos.length, 193);
  });

  it('crea un producto con su stock mínimo (por defecto 5) y lo devuelve', async () => {
    const p = await crearProducto({ stock_minimo: 12 });
    assert.equal(p.stock_minimo, 12);
    const otro = await crearProducto();
    assert.equal(otro.stock_minimo, 5);
  });

  it('solo el admin crea o edita productos', async () => {
    assert.equal((await como('recepcion').post('/productos', { nombre: 'X', precio: 1 })).status, 403);
    const p = await crearProducto();
    assert.equal((await como('recepcion').put(`/productos/${p.id}`, { precio: 9 })).status, 403);
  });

  it('el stock mínimo se puede cambiar por producto', async () => {
    const p = await crearProducto();
    const r = await admin.put(`/productos/${p.id}`, { stock_minimo: 2 });
    assert.equal(r.status, 200);
    assert.equal((await consulta('SELECT stock_minimo s FROM productos WHERE id = ?', [p.id]))[0].s, 2);
  });

  it('rechaza precios negativos', async () => {
    assert.equal((await admin.post('/productos', { nombre: 'Negativo', precio: -1 })).status, 400);
  });
});

describe('Ventas y stock', () => {
  it('una venta descuenta el stock', async () => {
    const p = await crearProducto({ stock: 10 });
    const v = await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: 'efectivo' });
    assert.equal(v.status, 201);
    assert.equal((await consulta('SELECT stock s FROM productos WHERE id = ?', [p.id]))[0].s, 7);
  });

  it('no se puede vender más de lo que hay', async () => {
    const p = await crearProducto({ stock: 2 });
    const v = await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 5, metodo_pago: 'efectivo' });
    assert.equal(v.status, 400);
    assert.match(v.datos.error, /stock insuficiente/i);
    assert.equal((await consulta('SELECT stock s FROM productos WHERE id = ?', [p.id]))[0].s, 2, 'el stock no cambia');
  });

  it('no se vende un producto desactivado', async () => {
    const p = await crearProducto();
    await consulta('UPDATE productos SET activo = 0 WHERE id = ?', [p.id]);
    assert.equal((await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' })).status, 400);
  });

  it('Yape exige número de operación en la venta', async () => {
    const p = await crearProducto();
    assert.equal((await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'yape' })).status, 400);
  });

  it('la recepcionista también puede vender', async () => {
    const p = await crearProducto();
    assert.equal((await como('recepcion').post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' })).status, 201);
  });
});

describe('Alertas de stock bajo: distinguen lo urgente', () => {
  before(async () => {
    // El catálogo inicial ya trae más de 100 productos bajo su mínimo y la lista muestra máximo 100 alertas
    // (las informativas quedan al final). Se apagan esos avisos para que solo cuenten los productos de estas pruebas.
    await consulta('UPDATE productos SET stock_minimo = 0');
    await consulta('UPDATE notificaciones_sistema SET resuelta = 1 WHERE tipo = ?', ['stock_bajo']);
  });

  it('SIN STOCK → crítica', async () => {
    const p = await crearProducto({ stock: 0 });
    const a = await alertaDe(p.id);
    assert.ok(a, 'debe haber alerta');
    assert.equal(a.prioridad, 'critica');
    assert.match(a.mensaje, /sin stock/i);
  });

  it('poco stock de algo que NO se vende → solo informativa', async () => {
    const p = await crearProducto({ stock: 3 });
    const a = await alertaDe(p.id);
    assert.equal(a.prioridad, 'info');
    assert.match(a.mensaje, /sin ventas/i);
  });

  it('poco stock de algo que SÍ se vende → advertencia ("reponer pronto")', async () => {
    const p = await crearProducto({ stock: 6 });
    await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: 'efectivo' }); // queda en 3
    const a = await alertaDe(p.id);
    assert.equal(a.prioridad, 'advertencia');
    assert.match(a.mensaje, /se vendieron 3/);
  });

  it('con stock suficiente no hay alerta', async () => {
    const p = await crearProducto({ stock: 30 });
    assert.equal(await alertaDe(p.id), undefined);
  });

  it('subir el stock o bajar el mínimo resuelve la alerta sola', async () => {
    const p = await crearProducto({ stock: 3 });
    assert.ok(await alertaDe(p.id));
    await admin.put(`/productos/${p.id}`, { stock_minimo: 2 });
    assert.equal(await alertaDe(p.id), undefined, 'bajó el mínimo');

    const q = await crearProducto({ stock: 1 });
    assert.ok(await alertaDe(q.id));
    await admin.put(`/productos/${q.id}`, { stock: 40 });
    assert.equal(await alertaDe(q.id), undefined, 'se repuso el stock');
  });

  it('un mínimo en cero desactiva el aviso de ese producto', async () => {
    const p = await crearProducto({ stock: 1, stock_minimo: 0 });
    assert.equal(await alertaDe(p.id), undefined);
  });

  it('el admin puede marcar una alerta como resuelta', async () => {
    const p = await crearProducto({ stock: 1 });
    const a = await alertaDe(p.id);
    assert.equal((await admin.post(`/notificaciones/${a.id}/resolver`, {})).status, 200);
    const [fila] = await consulta('SELECT resuelta FROM notificaciones_sistema WHERE id = ?', [a.id]);
    assert.equal(fila.resuelta, 1);
  });

  it('recepción y limpieza no ven ni resuelven las alertas del sistema', async () => {
    const p = await crearProducto({ stock: 1 });
    const a = await alertaDe(p.id);
    for (const rol of ['recepcion', 'limpieza', 'lavanderia']) {
      assert.equal((await como(rol).get('/notificaciones')).status, 403, rol);
      assert.equal((await como(rol).post(`/notificaciones/${a.id}/resolver`, {})).status, 403, rol);
    }
    assert.ok(await alertaDe(p.id), 'la alerta sigue activa');
  });
});

describe('Reponer stock (entrada de mercadería)', () => {
  const stockDe = async (id) => (await consulta('SELECT stock s FROM productos WHERE id = ?', [id]))[0].s;

  it('SUMA la cantidad al stock y deja el registro (quién, cuánto, antes y después)', async () => {
    const p = await crearProducto({ stock: 4 });
    const r = await admin.post(`/productos/${p.id}/reponer`, { cantidad: 12, nota: 'Compra del proveedor' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.stock_antes, 4);
    assert.equal(r.datos.stock_despues, 16);
    assert.equal(await stockDe(p.id), 16);

    const hist = (await admin.get(`/productos/${p.id}/reposiciones`)).datos;
    assert.equal(hist.length, 1);
    assert.equal(hist[0].cantidad, 12);
    assert.equal(hist[0].nota, 'Compra del proveedor');
    assert.ok(hist[0].usuario_nombre);
  });

  it('varias reposiciones se acumulan y el listado muestra la última', async () => {
    const p = await crearProducto({ stock: 0 });
    await admin.post(`/productos/${p.id}/reponer`, { cantidad: 5 });
    await admin.post(`/productos/${p.id}/reponer`, { cantidad: 7 });
    assert.equal(await stockDe(p.id), 12);
    const item = (await admin.get('/productos')).datos.find((x) => x.id === p.id);
    assert.ok(item.ultima_reposicion, 'el producto trae la fecha de su última reposición');
  });

  it('reponer un producto agotado resuelve su alerta de stock', async () => {
    const p = await crearProducto({ stock: 0, stock_minimo: 5 });
    assert.ok(await alertaDe(p.id));
    await admin.post(`/productos/${p.id}/reponer`, { cantidad: 30 });
    assert.equal(await alertaDe(p.id), undefined);
  });

  it('rechaza cantidades inválidas, productos que no existen y roles sin permiso', async () => {
    const p = await crearProducto({ stock: 3 });
    for (const cantidad of [0, -5, 1.5, '3', 1000000]) {
      assert.equal((await admin.post(`/productos/${p.id}/reponer`, { cantidad })).status, 400, `cantidad ${cantidad}`);
    }
    assert.equal((await admin.post('/productos/99999999/reponer', { cantidad: 2 })).status, 404);
    for (const rol of ['recepcion', 'limpieza', 'lavanderia']) {
      assert.equal((await como(rol).post(`/productos/${p.id}/reponer`, { cantidad: 2 })).status, 403, rol);
      assert.equal((await como(rol).get(`/productos/${p.id}/reposiciones`)).status, 403, rol);
    }
    assert.equal(await stockDe(p.id), 3, 'nada cambió');
  });

  it('un producto desactivado no se repone', async () => {
    const p = await crearProducto();
    await consulta('UPDATE productos SET activo = 0 WHERE id = ?', [p.id]);
    assert.equal((await admin.post(`/productos/${p.id}/reponer`, { cantidad: 2 })).status, 400);
  });

  it('reposiciones simultáneas no pierden unidades', async () => {
    const p = await crearProducto({ stock: 0 });
    const rs = await Promise.all(Array.from({ length: 8 }, () => admin.post(`/productos/${p.id}/reponer`, { cantidad: 3 })));
    assert.ok(rs.every((r) => r.status === 201));
    assert.equal(await stockDe(p.id), 24);
  });
});
