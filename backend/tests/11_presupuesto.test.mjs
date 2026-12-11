// 11 — Presupuesto: rubros editables (agregar, renombrar, quitar) y copiar metas del mes anterior
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');

describe('Rubros del presupuesto', () => {
  it('solo el admin entra al presupuesto', async () => {
    assert.equal((await como('recepcion').get('/presupuesto/categorias')).status, 403);
    assert.equal((await como('recepcion').post('/presupuesto/categorias', { nombre: 'X' })).status, 403);
  });

  it('agrega un rubro nuevo al final de la lista y no deja repetirlo', async () => {
    const nombre = `Publicidad ${unico()}`;
    const r = await admin.post('/presupuesto/categorias', { nombre });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const lista = (await admin.get('/presupuesto/categorias')).datos;
    const nueva = lista.find((c) => c.id === r.datos.id);
    assert.ok(nueva);
    assert.equal(nueva.orden, Math.max(...lista.map((c) => c.orden)), 'queda al final');
    assert.equal((await admin.post('/presupuesto/categorias', { nombre })).status, 409);
  });

  it('rechaza nombres vacíos o de solo espacios', async () => {
    assert.equal((await admin.post('/presupuesto/categorias', { nombre: '   ' })).status, 400);
    assert.equal((await admin.post('/presupuesto/categorias', {})).status, 400);
  });

  it('cambia el nombre de un rubro (y no admite uno repetido)', async () => {
    const a = (await admin.post('/presupuesto/categorias', { nombre: `Rubro A ${unico()}` })).datos.id;
    const b = (await admin.post('/presupuesto/categorias', { nombre: `Rubro B ${unico()}` })).datos.id;
    const nuevo = `Renombrado ${unico()}`;
    assert.equal((await admin.put(`/presupuesto/categorias/${a}`, { nombre: nuevo })).status, 200);
    assert.ok((await admin.get('/presupuesto/categorias')).datos.some((c) => c.nombre === nuevo));
    assert.equal((await admin.put(`/presupuesto/categorias/${b}`, { nombre: nuevo })).status, 409);
    assert.equal((await admin.put('/presupuesto/categorias/99999999', { nombre: 'Nada' })).status, 404);
  });

  it('quitar un rubro y volver a agregarlo con el mismo nombre lo reactiva', async () => {
    const nombre = `Temporal ${unico()}`;
    const id = (await admin.post('/presupuesto/categorias', { nombre })).datos.id;
    assert.equal((await admin.delete(`/presupuesto/categorias/${id}`)).status, 200);
    assert.ok(!(await admin.get('/presupuesto/categorias')).datos.some((c) => c.id === id));
    const otra = await admin.post('/presupuesto/categorias', { nombre });
    assert.equal(otra.status, 201);
    assert.equal(otra.datos.id, id);
    assert.ok((await admin.get('/presupuesto/categorias')).datos.some((c) => c.id === id));
  });

  it('un rubro con gastos o metas no se puede quitar', async () => {
    const id = (await admin.post('/presupuesto/categorias', { nombre: `Con meta ${unico()}` })).datos.id;
    await admin.post('/presupuesto/metas', { categoria_id: id, mes_anio: '2026-03', monto_objetivo: 100 });
    assert.equal((await admin.delete(`/presupuesto/categorias/${id}`)).status, 400);
  });
});

describe('Metas del mes', () => {
  it('guardar la meta de un rubro la refleja en el resumen del mes', async () => {
    const id = (await admin.post('/presupuesto/categorias', { nombre: `Meta ${unico()}` })).datos.id;
    assert.equal((await admin.post('/presupuesto/metas', { categoria_id: id, mes_anio: '2026-11', monto_objetivo: 250 })).status, 201);
    const resumen = (await admin.get('/presupuesto/resumen?mes=2026-11')).datos;
    const fila = resumen.find((f) => f.categoria_id === id);
    assert.equal(Number(fila.presupuestado), 250);
    assert.equal(Number(fila.disponible), 250);
  });

  it('copia las metas del mes anterior solo a los rubros que no tienen meta', async () => {
    const a = (await admin.post('/presupuesto/categorias', { nombre: `Copia A ${unico()}` })).datos.id;
    const b = (await admin.post('/presupuesto/categorias', { nombre: `Copia B ${unico()}` })).datos.id;
    await admin.post('/presupuesto/metas', { categoria_id: a, mes_anio: '2027-04', monto_objetivo: 100 });
    await admin.post('/presupuesto/metas', { categoria_id: b, mes_anio: '2027-04', monto_objetivo: 200 });
    await admin.post('/presupuesto/metas', { categoria_id: b, mes_anio: '2027-05', monto_objetivo: 999 }); // ya tiene la suya

    const r = await admin.post('/presupuesto/metas/copiar-mes-anterior', { mes_anio: '2027-05' });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.desde, '2027-04');
    const metas = await consulta('SELECT categoria_id, monto_objetivo FROM presupuesto_metas WHERE mes_anio = ? AND categoria_id IN (?, ?)', ['2027-05', a, b]);
    assert.equal(Number(metas.find((m) => m.categoria_id === a).monto_objetivo), 100, 'se copió');
    assert.equal(Number(metas.find((m) => m.categoria_id === b).monto_objetivo), 999, 'no se pisó la que ya existía');

    const otra = await admin.post('/presupuesto/metas/copiar-mes-anterior', { mes_anio: '2027-05' });
    assert.equal(otra.datos.copiadas, 0, 'copiar dos veces no duplica');
  });

  it('copiar desde enero toma diciembre del año anterior', async () => {
    const id = (await admin.post('/presupuesto/categorias', { nombre: `Año ${unico()}` })).datos.id;
    await admin.post('/presupuesto/metas', { categoria_id: id, mes_anio: '2028-12', monto_objetivo: 80 });
    const r = await admin.post('/presupuesto/metas/copiar-mes-anterior', { mes_anio: '2029-01' });
    assert.equal(r.datos.desde, '2028-12');
    assert.ok(r.datos.copiadas >= 1);
  });

  it('rechaza un mes con formato inválido', async () => {
    assert.equal((await admin.post('/presupuesto/metas/copiar-mes-anterior', { mes_anio: 'noviembre' })).status, 400);
  });
});
