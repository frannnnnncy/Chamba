// 12 — Checklist de actividades: el administrador edita las tareas; el personal las marca
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');

describe('Editar las tareas del checklist (solo admin)', () => {
  it('recepción, limpieza y lavandería no pueden editar tareas', async () => {
    for (const rol of ['recepcion', 'limpieza', 'lavanderia']) {
      assert.equal((await como(rol).get('/checklist-items/recepcion')).status, 403, rol);
      assert.equal((await como(rol).post('/checklist-items/recepcion', { etiqueta: 'Intento no permitido' })).status, 403, rol);
    }
  });

  for (const area of ['recepcion', 'lavanderia', 'admin']) {
    it(`agrega, cambia y quita una tarea de ${area}`, async () => {
      const antes = (await admin.get(`/checklist-items/${area}`)).datos.length;
      const texto = `Tarea de prueba ${unico()}`;
      const nueva = await admin.post(`/checklist-items/${area}`, { etiqueta: texto });
      assert.equal(nueva.status, 201, JSON.stringify(nueva.datos));

      let lista = (await admin.get(`/checklist-items/${area}`)).datos;
      assert.equal(lista.length, antes + 1);
      assert.equal(lista.at(-1).etiqueta, texto, 'queda al final');

      const cambio = await admin.put(`/checklist-items/${area}/${nueva.datos.id}`, { etiqueta: `${texto} (editada)` });
      assert.equal(cambio.status, 200);
      lista = (await admin.get(`/checklist-items/${area}`)).datos;
      assert.ok(lista.some((t) => t.etiqueta === `${texto} (editada)`));

      assert.equal((await admin.delete(`/checklist-items/${area}/${nueva.datos.id}`)).status, 200);
      lista = (await admin.get(`/checklist-items/${area}`)).datos;
      assert.equal(lista.length, antes);
      assert.equal((await admin.delete(`/checklist-items/${area}/${nueva.datos.id}`)).status, 404, 'ya estaba quitada');
    });
  }

  it('una tarea nueva de recepción aparece en el checklist de todos los turnos', async () => {
    const texto = `Revisar extintores ${unico()}`;
    const nueva = await admin.post('/checklist-items/recepcion', { etiqueta: texto });
    const turnos = (await recepcion.get('/recepcion/checklist/hoy')).datos;
    assert.ok(turnos.length >= 1);
    for (const t of turnos) assert.ok(t.items.some((i) => i.etiqueta === texto), `turno ${t.turno_nombre}`);
    await admin.delete(`/checklist-items/recepcion/${nueva.datos.id}`);
    const despues = (await recepcion.get('/recepcion/checklist/hoy')).datos;
    for (const t of despues) assert.ok(!t.items.some((i) => i.etiqueta === texto));
  });

  it('rechaza áreas inventadas, textos muy cortos y ids inválidos', async () => {
    assert.equal((await admin.get('/checklist-items/cocina')).status, 400);
    assert.equal((await admin.post('/checklist-items/recepcion', { etiqueta: 'ab' })).status, 400);
    assert.equal((await admin.post('/checklist-items/recepcion', { etiqueta: '     ' })).status, 400);
    assert.equal((await admin.put('/checklist-items/recepcion/abc', { etiqueta: 'Texto válido' })).status, 400);
    assert.equal((await admin.put('/checklist-items/recepcion/99999999', { etiqueta: 'Texto válido' })).status, 404);
  });

  it('el nombre de la tabla nunca viene del cliente (no hay inyección por el área)', async () => {
    assert.equal((await admin.get('/checklist-items/usuarios')).status, 400);
    assert.equal((await admin.get('/checklist-items/recepcion_checklist_items;DROP')).status, 400);
  });
});

describe('Marcar tareas del día', () => {
  it('la recepcionista marca una tarea de su turno y queda su nombre; solo el admin la desmarca', async (ctx) => {
    const turnos = (await recepcion.get('/recepcion/checklist/hoy')).datos;
    const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    const ahora = new Date().getHours() * 60 + new Date().getMinutes();
    const t = turnos.find((x) => { const i = aMin(x.hora_inicio); const f = aMin(x.hora_fin); return i <= f ? ahora >= i && ahora < f : ahora >= i || ahora < f; });
    if (!t) return ctx.skip('no hay turno de recepción en curso');
    const item = t.items.find((i) => i.clave !== 'inventario_papel_jabon_toalla');
    await consulta('DELETE FROM recepcion_checklist_diario WHERE turno_id = ? AND item_id = ?', [t.turno_id, item.item_id]);
    const marcar = await recepcion.post('/recepcion/checklist/marcar', { turno_id: t.turno_id, item_id: item.item_id, completado: true });
    assert.equal(marcar.status, 200, JSON.stringify(marcar.datos));
    const hecha = (await recepcion.get('/recepcion/checklist/hoy')).datos.find((x) => x.turno_id === t.turno_id).items.find((i) => i.item_id === item.item_id);
    assert.equal(hecha.completado, true);
    assert.ok(hecha.completado_por_nombre);
    assert.equal((await recepcion.post('/recepcion/checklist/marcar', { turno_id: t.turno_id, item_id: item.item_id, completado: false })).status, 400);
    assert.equal((await como('admin').post('/recepcion/checklist/marcar', { turno_id: t.turno_id, item_id: item.item_id, completado: false })).status, 200);
    const deshecha = (await recepcion.get('/recepcion/checklist/hoy')).datos.find((x) => x.turno_id === t.turno_id).items.find((i) => i.item_id === item.item_id);
    assert.equal(deshecha.completado, false);
  });

  it('limpieza no marca el checklist de recepción ni el de lavandería', async () => {
    const t = (await recepcion.get('/recepcion/checklist/hoy')).datos[0];
    assert.equal((await como('limpieza').post('/recepcion/checklist/marcar', { turno_id: t.turno_id, item_id: t.items[0].item_id, completado: true })).status, 403);
    const lav = (await como('lavanderia').get('/lavanderia-checklist/hoy')).datos;
    assert.equal((await como('limpieza').post('/lavanderia-checklist/marcar', { turno_id: lav.turno_id ?? 1, item_id: lav.items[0]?.item_id ?? 1, completado: true })).status, 403);
  });

  it('la lavandería marca su propio checklist', async () => {
    const lav = (await como('lavanderia').get('/lavanderia-checklist/hoy')).datos;
    assert.ok(lav.turno_id, 'hay turno de lavandería');
    const item = lav.items[0];
    assert.equal((await como('lavanderia').post('/lavanderia-checklist/marcar', { turno_id: lav.turno_id, item_id: item.item_id, completado: true })).status, 200);
    await como('lavanderia').post('/lavanderia-checklist/marcar', { turno_id: lav.turno_id, item_id: item.item_id, completado: false });
  });

  it('el cotejo del administrador es solo del administrador', async () => {
    assert.equal((await recepcion.get('/calendario/checklist-admin/hoy')).status, 403);
    assert.equal((await admin.get('/calendario/checklist-admin/hoy')).status, 200);
  });
});
