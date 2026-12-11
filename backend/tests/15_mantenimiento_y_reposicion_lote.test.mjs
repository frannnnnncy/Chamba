// 15 — Actividades de mantenimiento para el personal de limpieza, catálogo administrable,
// catálogo sin duplicados y reposición de stock por lote.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, unico, lima } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');
const idUsuario = async (u) => Number((await consulta('SELECT id FROM usuarios WHERE username = ?', [u]))[0].id);

describe('Mantenimiento: el catálogo no tiene tareas repetidas', () => {
  it('no hay dos tareas con el mismo nombre y frecuencia', async () => {
    const dup = await consulta('SELECT nombre, periodicidad, COUNT(*) n FROM mantenimiento_tareas GROUP BY nombre, periodicidad HAVING n > 1');
    assert.equal(dup.length, 0);
  });
});

describe('Mantenimiento: el admin agrega y quita actividades', () => {
  const nombre = `Limpiar el aire acondicionado ${unico()}`;
  let id;

  it('agrega una actividad nueva y aparece en el catálogo', async () => {
    const r = await admin.post('/mantenimiento/tareas', { nombre, periodicidad: 'semestral' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    id = r.datos.id;
    const lista = (await admin.get('/mantenimiento/tareas')).datos;
    assert.ok(lista.some((t) => t.id === id && t.periodicidad === 'semestral'));
  });

  it('no deja repetirla ni crear nombres vacíos o frecuencias inventadas', async () => {
    assert.equal((await admin.post('/mantenimiento/tareas', { nombre, periodicidad: 'semestral' })).status, 400);
    assert.equal((await admin.post('/mantenimiento/tareas', { nombre: 'ab', periodicidad: 'mensual' })).status, 400);
    assert.equal((await admin.post('/mantenimiento/tareas', { nombre: 'Algo válido', periodicidad: 'semanal' })).status, 400);
  });

  it('se puede renombrar y cambiar la frecuencia', async () => {
    assert.equal((await admin.put(`/mantenimiento/tareas/${id}`, { periodicidad: 'anual' })).status, 200);
    assert.equal((await consulta('SELECT periodicidad p FROM mantenimiento_tareas WHERE id = ?', [id]))[0].p, 'anual');
    assert.equal((await admin.put('/mantenimiento/tareas/99999999', { nombre: 'No existe' })).status, 404);
  });

  it('quitarla la saca del catálogo; volver a agregarla la reactiva (no se duplica)', async () => {
    assert.equal((await admin.delete(`/mantenimiento/tareas/${id}`)).status, 200);
    assert.ok(!(await admin.get('/mantenimiento/tareas')).datos.some((t) => t.id === id));
    const otra = await admin.post('/mantenimiento/tareas', { nombre, periodicidad: 'anual' });
    assert.equal(otra.status, 201);
    assert.equal(otra.datos.id, id);
    assert.equal(otra.datos.reactivada, true);
    assert.equal((await admin.delete('/mantenimiento/tareas/99999999')).status, 404);
    await admin.delete(`/mantenimiento/tareas/${id}`);
  });

  it('solo el administrador cambia el catálogo', async () => {
    assert.equal((await limpieza.post('/mantenimiento/tareas', { nombre: 'No puedo', periodicidad: 'mensual' })).status, 403);
    assert.equal((await recepcion.post('/mantenimiento/tareas', { nombre: 'Tampoco', periodicidad: 'mensual' })).status, 403);
    assert.equal((await limpieza.delete('/mantenimiento/tareas/1')).status, 403);
  });
});

describe('Mantenimiento: lo que le toca hoy al personal de limpieza', () => {
  let uid;
  let hab;
  let otraHab;
  let turno;
  before(async () => {
    uid = await idUsuario('limpieza_test');
    [hab, otraHab] = await consulta('SELECT id, numero FROM habitaciones WHERE activo = 1 ORDER BY id LIMIT 2');
    turno = (await consulta("SELECT id FROM turnos WHERE area = 'limpieza' ORDER BY id LIMIT 1"))[0].id;
    await consulta('DELETE FROM limpieza_asignaciones WHERE fecha = ? AND usuario_id = ?', [lima().fecha, uid]);
    await consulta('DELETE FROM mantenimiento_asignaciones WHERE asignado_a = ?', [uid]);
    await consulta('DELETE FROM mantenimiento_registro WHERE habitacion_id IN (?, ?)', [hab.id, otraHab.id]);
    await consulta('INSERT INTO limpieza_asignaciones (fecha, turno_id, habitacion_id, usuario_id) VALUES (?, ?, ?, ?)', [lima().fecha, turno, hab.id, uid]);
  });
  after(async () => {
    await consulta('DELETE FROM limpieza_asignaciones WHERE fecha = ? AND usuario_id = ?', [lima().fecha, uid]);
    await consulta('DELETE FROM mantenimiento_asignaciones WHERE asignado_a = ?', [uid]);
    await consulta('DELETE FROM mantenimiento_registro WHERE habitacion_id IN (?, ?)', [hab.id, otraHab.id]);
  });

  it('ve solo las actividades de SUS habitaciones de hoy (y no todas de golpe)', async () => {
    const r = await limpieza.get('/mantenimiento/mis-tareas');
    assert.equal(r.status, 200);
    assert.ok(r.datos.length > 0 && r.datos.length <= 2, `salieron ${r.datos.length}`);
    assert.ok(r.datos.every((t) => t.habitacion_id === hab.id));
    assert.ok(r.datos.every((t) => t.tarea_nombre && t.periodicidad && t.vencido === true));
  });

  it('al marcarla como hecha se registra y deja de pedirse hasta su próxima fecha', async () => {
    const [t] = (await limpieza.get('/mantenimiento/mis-tareas')).datos;
    const ok = await limpieza.post('/mantenimiento/registro', { habitacion_id: t.habitacion_id, tarea_id: t.tarea_id });
    assert.equal(ok.status, 201, JSON.stringify(ok.datos));
    const [reg] = await consulta('SELECT realizado_por r, fecha_proxima p FROM mantenimiento_registro WHERE habitacion_id = ? AND tarea_id = ?', [t.habitacion_id, t.tarea_id]);
    assert.equal(Number(reg.r), uid, 'queda quién lo hizo');
    assert.ok(reg.p);
    const despues = (await limpieza.get('/mantenimiento/mis-tareas')).datos;
    assert.ok(!despues.some((x) => x.tarea_id === t.tarea_id && x.habitacion_id === t.habitacion_id));
  });

  it('lo que el admin le asigna a mano le sale aunque sea de otra habitación', async () => {
    const tarea = (await consulta('SELECT id FROM mantenimiento_tareas WHERE activo = 1 ORDER BY id LIMIT 1'))[0].id;
    const a = await admin.post('/mantenimiento/asignar', { habitacion_id: otraHab.id, tarea_id: tarea, asignado_a: uid, notas: 'Urgente' });
    assert.equal(a.status, 201, JSON.stringify(a.datos));
    const lista = (await limpieza.get('/mantenimiento/mis-tareas')).datos;
    const mia = lista.find((x) => x.habitacion_id === otraHab.id && x.tarea_id === tarea);
    assert.ok(mia && mia.asignada === true);
    assert.equal(lista[0].asignada, true, 'lo asignado va primero');
  });

  it('recepción y lavandería no usan esta lista; el admin sí', async () => {
    assert.equal((await recepcion.get('/mantenimiento/mis-tareas')).status, 403);
    assert.equal((await como('lavanderia').get('/mantenimiento/mis-tareas')).status, 403);
    assert.equal((await admin.get('/mantenimiento/mis-tareas')).status, 200);
  });
});

describe('Productos: reponer stock por lote (todo o nada)', () => {
  let a;
  let b;
  before(async () => {
    [a, b] = await consulta('SELECT id, stock FROM productos WHERE activo = 1 ORDER BY id LIMIT 2');
    await consulta('UPDATE productos SET stock = 2 WHERE id IN (?, ?)', [a.id, b.id]);
  });
  const stock = async (id) => Number((await consulta('SELECT stock s FROM productos WHERE id = ?', [id]))[0].s);

  it('repone varios productos de golpe y deja el historial de cada uno', async () => {
    const r = await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 10 }, { producto_id: b.id, cantidad: 10 }], nota: 'Pedido del lunes' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.productos, 2);
    assert.equal(r.datos.unidades, 20);
    assert.equal(await stock(a.id), 12);
    assert.equal(await stock(b.id), 12);
    const filas = await consulta("SELECT producto_id, stock_antes, stock_despues, nota FROM reposiciones_stock WHERE nota = 'Pedido del lunes' AND producto_id IN (?, ?)", [a.id, b.id]);
    assert.equal(filas.length, 2);
    assert.ok(filas.every((f) => Number(f.stock_despues) - Number(f.stock_antes) === 10));
  });

  it('un producto repetido en la lista se suma', async () => {
    const antes = await stock(a.id);
    const r = await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 3 }, { producto_id: a.id, cantidad: 4 }] });
    assert.equal(r.status, 201);
    assert.equal(await stock(a.id), antes + 7);
  });

  it('si uno no existe o está desactivado, NO se repone ninguno', async () => {
    const antes = await stock(a.id);
    assert.equal((await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 5 }, { producto_id: 99999999, cantidad: 5 }] })).status, 404);
    assert.equal(await stock(a.id), antes);
    await consulta('UPDATE productos SET activo = 0 WHERE id = ?', [b.id]);
    try {
      const r = await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 5 }, { producto_id: b.id, cantidad: 5 }] });
      assert.equal(r.status, 400);
      assert.equal(await stock(a.id), antes);
    } finally {
      await consulta('UPDATE productos SET activo = 1 WHERE id = ?', [b.id]);
    }
  });

  it('valida cantidades y lista; solo el administrador', async () => {
    assert.equal((await admin.post('/productos/reponer-lote', { items: [] })).status, 400);
    assert.equal((await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 0 }] })).status, 400);
    assert.equal((await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: -4 }] })).status, 400);
    assert.equal((await admin.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 1.5 }] })).status, 400);
    assert.equal((await recepcion.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 5 }] })).status, 403);
    assert.equal((await limpieza.post('/productos/reponer-lote', { items: [{ producto_id: a.id, cantidad: 5 }] })).status, 403);
  });
});
