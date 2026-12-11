// 16 — Compras y Almacén conectados: un insumo que se acaba pasa a Compras y, al marcarlo comprado, el stock sube solo.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');

describe('Compras y Almacén conectados', () => {
  let insumo;
  before(async () => {
    const nombre = `Insumo de prueba ${unico()}`;
    const r = await admin.post('/almacen/stock', { area: 'limpieza', nombre, unidad: 'litros', cantidad_actual: 1, umbral_minimo: 5 });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    insumo = { id: r.datos.id, nombre };
  });
  const stock = async () => Number((await consulta('SELECT cantidad_actual c FROM almacen_stock WHERE id = ?', [insumo.id]))[0].c);
  const delStock = async () => (await admin.get('/almacen/stock')).datos.find((s) => s.id === insumo.id);

  it('un insumo con poco stock se agrega a Compras con una cantidad sugerida', async () => {
    assert.equal((await delStock()).compra_id, null, 'todavía no está en compras');
    const r = await admin.post(`/almacen/stock/${insumo.id}/agregar-a-compras`, {});
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.cantidad, 9, 'sugiere lo que falta para tener el doble del mínimo (10 - 1)');
    const fila = (await consulta('SELECT descripcion, cantidad, unidad, categoria, stock_id FROM compras_frecuencia WHERE id = ?', [r.datos.compra_id]))[0];
    assert.equal(fila.descripcion, insumo.nombre);
    assert.equal(fila.unidad, 'litros');
    assert.equal(fila.categoria, 'insumos_limpieza');
    assert.equal(fila.stock_id, insumo.id);
    assert.equal((await delStock()).compra_id, r.datos.compra_id, 'el almacén muestra que ya está en compras');
  });

  it('no se puede agregar dos veces ni agregar lo que no existe', async () => {
    assert.equal((await admin.post(`/almacen/stock/${insumo.id}/agregar-a-compras`, {})).status, 400);
    assert.equal((await admin.post('/almacen/stock/99999999/agregar-a-compras', {})).status, 404);
    assert.equal((await admin.post(`/almacen/stock/${insumo.id}/agregar-a-compras`, { cantidad: -3 })).status, 400);
  });

  it('al marcarlo comprado, la cantidad se suma sola al stock', async () => {
    const compra = (await admin.get('/almacen/stock')).datos.find((s) => s.id === insumo.id).compra_id;
    const antes = await stock();
    const r = await admin.post(`/compras-insumos/compras/${compra}/marcar-comprado`, {});
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.stock_sumado.cantidad, 9);
    assert.equal(await stock(), antes + 9);
    assert.equal(r.datos.stock_sumado.stock_actual, antes + 9);
    // Otra vez comprado (siguiente ciclo): vuelve a sumar
    await admin.post(`/compras-insumos/compras/${compra}/marcar-comprado`, {});
    assert.equal(await stock(), antes + 18);
  });

  it('una compra sin insumo ligado no toca el stock', async () => {
    const antes = await stock();
    const c = await admin.post('/compras-insumos/compras', { descripcion: `Compra suelta ${unico()}`, cantidad: 4, unidad: 'unidades', frecuencia: 'mensual', categoria: 'otros' });
    assert.equal(c.status, 201);
    const r = await admin.post(`/compras-insumos/compras/${c.datos.id}/marcar-comprado`, {});
    assert.equal(r.datos.stock_sumado, null);
    assert.equal(await stock(), antes);
  });

  it('también se puede crear una compra ligada a mano y se rechaza un id inválido', async () => {
    const c = await admin.post('/compras-insumos/compras', { descripcion: 'Ligada a mano', cantidad: 2, unidad: 'litros', frecuencia: 'mensual', categoria: 'otros', stock_id: insumo.id });
    assert.equal(c.status, 201, JSON.stringify(c.datos));
    assert.equal((await admin.post('/compras-insumos/compras', { descripcion: 'X', cantidad: 2, unidad: 'u', frecuencia: 'mensual', stock_id: -5 })).status, 400);
  });

  it('solo el administrador usa Compras y Almacén', async () => {
    assert.equal((await recepcion.post(`/almacen/stock/${insumo.id}/agregar-a-compras`, {})).status, 403);
    assert.equal((await limpieza.get('/almacen/stock')).status, 403);
    assert.equal((await recepcion.post('/compras-insumos/compras/1/marcar-comprado', {})).status, 403);
  });
});
