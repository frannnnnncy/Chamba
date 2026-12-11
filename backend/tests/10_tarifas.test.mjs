// 10 — Tarifas: precios por hora de entrada/salida (lista del PDF) y horas adicionales (hoja del dueño)
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');

const TIPOS = ['matrimonial_privada_ducha', 'matrimonial_bano', 'tv_cable', 'simple', 'doble_privada', 'doble_tv_cable'];

describe('Horas adicionales (1, 2 y 3 horas extra)', () => {
  // Hoja manuscrita del dueño: tipo → [1 hora, 2 horas, 3 horas]
  const HOJA = {
    matrimonial_privada_ducha: [10, 15, 25],
    matrimonial_bano: [10, 15, 20],
    tv_cable: [5, 10, 15],
    simple: [5, 10, 10],
    doble_privada: [15, 20, 30],
    doble_tv_cable: [10, 15, 20],
  };

  it('los precios cargados coinciden con la hoja del dueño', async () => {
    const r = await admin.get('/tarifas/horas-extra');
    assert.equal(r.status, 200);
    assert.equal(r.datos.length, 18);
    for (const [tipo, precios] of Object.entries(HOJA)) {
      for (const [i, esperado] of precios.entries()) {
        const fila = r.datos.find((f) => f.tipo_habitacion === tipo && f.horas_extra === i + 1);
        assert.ok(fila, `${tipo} ${i + 1}h`);
        assert.equal(Number(fila.precio), esperado, `${tipo} ${i + 1}h`);
      }
    }
  });

  it('el admin cambia un precio y recepción lo ve (pero no puede cambiarlo)', async () => {
    const lista = (await admin.get('/tarifas/horas-extra')).datos;
    const fila = lista.find((f) => f.tipo_habitacion === 'simple' && f.horas_extra === 1);
    assert.equal((await recepcion.put(`/tarifas/horas-extra/${fila.id}`, { precio: 99 })).status, 403);
    assert.equal((await admin.put(`/tarifas/horas-extra/${fila.id}`, { precio: 6.5 })).status, 200);
    const vista = (await recepcion.get('/tarifas/horas-extra')).datos.find((f) => f.id === fila.id);
    assert.equal(Number(vista.precio), 6.5);
    await admin.put(`/tarifas/horas-extra/${fila.id}`, { precio: 5 }); // lo deja como estaba
  });

  it('rechaza precios negativos, ids inválidos y filas que no existen', async () => {
    const [fila] = await consulta('SELECT id FROM tarifas_horas_extra LIMIT 1');
    assert.equal((await admin.put(`/tarifas/horas-extra/${fila.id}`, { precio: -1 })).status, 400);
    assert.equal((await admin.put('/tarifas/horas-extra/abc', { precio: 5 })).status, 400);
    assert.equal((await admin.put('/tarifas/horas-extra/99999999', { precio: 5 })).status, 404);
  });
});

describe('Precios por hora de entrada y salida (lista del PDF 19.08-2026)', () => {
  const precio = async (tipo, entrada, salida, cruza = 0) => {
    const [f] = await consulta(
      'SELECT precio FROM tarifas_horas_salida WHERE tipo_habitacion = ? AND hora_entrada = ? AND hora_salida = ? AND cruza_dia = ? AND activo = 1',
      [tipo, entrada, salida, cruza]
    );
    return f ? Number(f.precio) : null;
  };

  it('cada tipo trae las entradas de 7:00 a 11:00 con todas sus salidas (70 precios por tipo)', async () => {
    for (const tipo of TIPOS) {
      const [f] = await consulta(
        "SELECT COUNT(*) n FROM tarifas_horas_salida WHERE tipo_habitacion = ? AND hora_entrada BETWEEN '07:00:00' AND '11:00:00' AND activo = 1",
        [tipo]
      );
      assert.equal(Number(f.n), 70, tipo);
    }
  });

  it('precios de ejemplo del PDF', async () => {
    assert.equal(await precio('matrimonial_privada_ducha', '07:00:00', '09:00:00'), 30);
    assert.equal(await precio('matrimonial_privada_ducha', '07:00:00', '23:00:00'), 60);
    assert.equal(await precio('matrimonial_privada_ducha', '07:00:00', '11:00:00', 1), 60, 'hasta mañana 11:00');
    assert.equal(await precio('matrimonial_bano', '09:00:00', '11:00:00'), 20);
    assert.equal(await precio('tv_cable', '08:00:00', '10:00:00'), 25);
    assert.equal(await precio('simple', '11:00:00', '11:00:00', 1), 25);
    assert.equal(await precio('doble_privada', '09:00:00', '11:00:00', 1), 75);
    assert.equal(await precio('doble_tv_cable', '10:00:00', '12:00:00'), 35);
  });

  it('"hasta mañana 11:00" es una fila distinta de "11:00 del mismo día"', async () => {
    const hoy = await precio('matrimonial_privada_ducha', '07:00:00', '11:00:00', 0);
    const manana = await precio('matrimonial_privada_ducha', '07:00:00', '11:00:00', 1);
    assert.equal(hoy, 35);
    assert.equal(manana, 60);
  });

  it('la API devuelve la lista filtrada por tipo', async () => {
    const r = await recepcion.get('/tarifas-horas-salida?tipo=simple');
    assert.equal(r.status, 200);
    assert.ok(r.datos.length >= 70);
    assert.ok(r.datos.every((f) => f.tipo_habitacion === 'simple'));
    assert.equal((await recepcion.get('/tarifas-horas-salida?tipo=inventado')).status, 400);
  });

  it('editar una celda: cambia el precio (solo admin) y se puede volver a dejar como estaba', async () => {
    const lista = (await admin.get('/tarifas-horas-salida?tipo=tv_cable')).datos;
    const f = lista.find((x) => x.hora_entrada.startsWith('08:00') && x.hora_salida.startsWith('10:00') && !x.cruza_dia);
    assert.equal((await recepcion.put(`/tarifas-horas-salida/${f.id}`, { precio: 1 })).status, 403);
    assert.equal((await admin.put(`/tarifas-horas-salida/${f.id}`, { precio: 27.5 })).status, 200);
    assert.equal(await precio('tv_cable', '08:00:00', '10:00:00'), 27.5);
    assert.equal((await admin.put(`/tarifas-horas-salida/${f.id}`, { precio: -3 })).status, 400);
    assert.equal((await admin.put('/tarifas-horas-salida/99999999', { precio: 5 })).status, 404);
    await admin.put(`/tarifas-horas-salida/${f.id}`, { precio: 25 });
    assert.equal(await precio('tv_cable', '08:00:00', '10:00:00'), 25);
  });

  it('agregar una hora nueva (incluida una salida "al día siguiente") y quitarla', async () => {
    const nueva = { tipo_habitacion: 'simple', hora_entrada: '12:30', hora_salida: '09:00', cruza_dia: true, precio: 22 };
    assert.equal((await recepcion.post('/tarifas-horas-salida', nueva)).status, 403);
    assert.equal((await admin.post('/tarifas-horas-salida', nueva)).status, 201);
    assert.equal(await precio('simple', '12:30:00', '09:00:00', 1), 22);
    assert.equal(await precio('simple', '12:30:00', '09:00:00', 0), null, 'no se confunde con la salida del mismo día');

    const f = (await admin.get('/tarifas-horas-salida?tipo=simple')).datos.find((x) => x.hora_entrada.startsWith('12:30'));
    assert.equal((await admin.delete(`/tarifas-horas-salida/${f.id}`)).status, 200);
    assert.equal(await precio('simple', '12:30:00', '09:00:00', 1), null);
    await consulta("DELETE FROM tarifas_horas_salida WHERE hora_entrada = '12:30:00'");
  });

  it('rechaza horas mal escritas y tipos inventados', async () => {
    assert.equal((await admin.post('/tarifas-horas-salida', { tipo_habitacion: 'simple', hora_entrada: '8am', hora_salida: '09:00', precio: 10 })).status, 400);
    assert.equal((await admin.post('/tarifas-horas-salida', { tipo_habitacion: 'castillo', hora_entrada: '08:00', hora_salida: '09:00', precio: 10 })).status, 400);
  });
});
