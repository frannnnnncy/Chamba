// 03 — Reservas: disponibilidad, cruces, llegada, no-show, check-out y Recepción Express
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, crearCliente, crearReserva, lima, unico } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const estadoHab = async (id) => (await consulta('SELECT estado_ocupacion o, estado_limpieza l FROM habitaciones WHERE id = ?', [id]))[0];

describe('Crear una reserva', () => {
  it('una estadía que empieza ahora deja la habitación ocupada y el huésped a la vista', async () => {
    const hab = await habitacionLibre();
    const cid = await crearCliente({ apellidos: 'Huesped Actual' });
    const r = await crearReserva({ habitacionId: hab.id, clienteId: cid });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.match(r.datos.codigo, /^R-\d{4}-\d+$/);
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');
    const ocupante = await admin.get(`/habitaciones/${hab.id}/ocupante`);
    assert.equal(ocupante.datos.apellidos, 'Huesped Actual');
  });

  it('no se puede reservar "ahora" una habitación que está ocupada', async () => {
    const [{ id }] = await consulta("SELECT id FROM habitaciones WHERE estado_ocupacion = 'ocupada' LIMIT 1");
    const r = await crearReserva({ habitacionId: id, clienteId: await crearCliente() });
    assert.equal(r.status, 400);
    assert.match(r.datos.error, /ocupada/i);
  });

  it('rechaza una reserva que se cruza con otra activa de la misma habitación', async () => {
    const hab = await habitacionLibre();
    const cid = await crearCliente();
    const primera = await crearReserva({ habitacionId: hab.id, clienteId: cid, entradaMin: 10 * 1440, salidaMin: 11 * 1440 });
    assert.equal(primera.status, 201);
    const cruce = await crearReserva({ habitacionId: hab.id, clienteId: cid, entradaMin: 10 * 1440 + 300, salidaMin: 11 * 1440 });
    assert.equal(cruce.status, 400);
    assert.match(cruce.datos.error, /ya tiene la reserva/i);
    const libre = await crearReserva({ habitacionId: hab.id, clienteId: cid, entradaMin: 20 * 1440, salidaMin: 21 * 1440 });
    assert.equal(libre.status, 201, 'fechas que no se cruzan sí se permiten');
  });

  it('una reserva para otro día NO bloquea la habitación hoy', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 8 * 1440, salidaMin: 9 * 1440 });
    assert.equal(r.status, 201);
    assert.equal((await estadoHab(hab.id)).o, 'disponible');
    const lista = await admin.get('/habitaciones');
    assert.equal(lista.datos.filter((h) => h.id === hab.id).length, 1);
  });

  it('una reserva futura sobre una habitación ocupada no la pisa ni la duplica en el mapa', async () => {
    const hab = await habitacionLibre();
    const actual = await crearCliente({ apellidos: 'Quien Esta Ahora' });
    await crearReserva({ habitacionId: hab.id, clienteId: actual });
    const futura = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente({ apellidos: 'Quien Vendra' }), entradaMin: 9 * 1440, salidaMin: 10 * 1440 });
    assert.equal(futura.status, 201);
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');
    const lista = await admin.get('/habitaciones');
    const filas = lista.datos.filter((h) => h.id === hab.id);
    assert.equal(filas.length, 1, 'la habitación no debe aparecer duplicada');
    assert.match(filas[0].huesped_nombre, /Quien Esta Ahora/, 'el huésped mostrado es el actual, no el de la reserva futura');
    assert.match((await admin.get(`/habitaciones/${hab.id}/ocupante`)).datos.apellidos, /Quien Esta Ahora/);
  });

  it('guarda el descuento aplicado (cliente frecuente) para poder reportarlo', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 30, extra: { descuento_aplicado: 5 } });
    assert.equal(r.status, 201);
    const [f] = await consulta('SELECT precio_total p, descuento_aplicado d FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(Number(f.p), 30);
    assert.equal(Number(f.d), 5);
  });

  it('un pago inicial genera su cobro (anticipo) ligado a la reserva', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 40, pagado: 40 });
    const cobros = await consulta("SELECT monto, tipo_cobro FROM cobros WHERE reserva_id = ?", [r.datos.id]);
    assert.equal(cobros.length, 1);
    assert.equal(cobros[0].tipo_cobro, 'anticipo_reserva');
    assert.equal(Number(cobros[0].monto), 40);
  });

  it('rechaza datos inválidos', async () => {
    const hab = await habitacionLibre();
    const base = { habitacion_id: hab.id, fecha_check_in: lima(60).iso, tipo_estancia: 'por_noche', noches: 1 };
    assert.equal((await admin.post('/reservas', { ...base, cliente_id: await crearCliente(), precio_total: -5 })).status, 400, 'precio negativo');
    assert.equal((await admin.post('/reservas', { ...base, cliente_id: 999999, precio_total: 40 })).status, 400, 'cliente inexistente');
    assert.equal((await admin.post('/reservas', { ...base, cliente_id: await crearCliente(), precio_total: 40, tipo_estancia: 'por_siglos' })).status, 400, 'tipo inválido');
  });
});

describe('Llegada del huésped, no-show y cancelaciones', () => {
  const llegaPronto = lima(20);
  const cercaDeMedianoche = llegaPronto.fecha !== lima().fecha;

  it('reserva para hoy más tarde: habitación "reservada", aparece en "llegan hoy" y se registra la llegada', async (t) => {
    if (cercaDeMedianoche) return t.skip('demasiado cerca de la medianoche');
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 20, salidaMin: 24 * 60 });
    assert.equal((await estadoHab(hab.id)).o, 'reservada');
    const hoy = await admin.get('/reservas/llegan-hoy');
    assert.ok(hoy.datos.some((x) => x.id === r.datos.id), 'debe estar en las llegadas de hoy');
    const pendiente = await admin.get(`/habitaciones/${hab.id}/reserva-pendiente`);
    assert.equal(pendiente.datos.reserva_id, r.datos.id);
    assert.equal(pendiente.datos.llega_hoy, true);
    assert.equal((await admin.post(`/reservas/${r.datos.id}/marcar-llegada`)).status, 200);
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');
    assert.equal((await admin.post(`/reservas/${r.datos.id}/marcar-llegada`)).status, 400, 'no se puede registrar la llegada dos veces');
  });

  it('no se puede registrar la llegada si la habitación aún no está limpia', async (t) => {
    if (cercaDeMedianoche) return t.skip('demasiado cerca de la medianoche');
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 20, salidaMin: 24 * 60 });
    await consulta("UPDATE habitaciones SET estado_limpieza = 'sucia' WHERE id = ?", [hab.id]);
    const llegada = await admin.post(`/reservas/${r.datos.id}/marcar-llegada`);
    assert.equal(llegada.status, 400);
    assert.match(llegada.datos.error, /limpia/i);
  });

  it('"no se presentó" cierra la reserva como no_show y libera la habitación', async (t) => {
    if (cercaDeMedianoche) return t.skip('demasiado cerca de la medianoche');
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 20, salidaMin: 24 * 60 });
    const c = await admin.post(`/reservas/${r.datos.id}/cancelar`, { motivo: 'No llegó', no_show: true });
    assert.equal(c.status, 200);
    const [f] = await consulta('SELECT estado FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(f.estado, 'no_show');
    assert.equal((await estadoHab(hab.id)).o, 'disponible');
  });

  it('cancelar una reserva FUTURA no libera ni ensucia a quien está hospedado ahora', async () => {
    const hab = await habitacionLibre();
    await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const futura = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 6 * 1440, salidaMin: 7 * 1440 });
    assert.equal((await admin.post(`/reservas/${futura.datos.id}/cancelar`, { motivo: 'Cambió de planes' })).status, 200);
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');
  });

  it('con el huésped ya en la habitación NO se puede cancelar: solo check-out o extender', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    for (const quien of [admin, como('recepcion')]) {
      const c = await quien.post(`/reservas/${r.datos.id}/cancelar`, { motivo: 'Fue un error' });
      assert.equal(c.status, 400);
      assert.match(c.datos.error, /check-out/i);
    }
    const [f] = await consulta('SELECT estado FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(f.estado, 'activa', 'la reserva sigue en curso');
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');
  });

  it('cancelar dos veces → 400', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 3 * 1440, salidaMin: 4 * 1440 });
    assert.equal((await admin.post(`/reservas/${r.datos.id}/cancelar`, { motivo: 'Una vez' })).status, 200);
    assert.equal((await admin.post(`/reservas/${r.datos.id}/cancelar`, { motivo: 'Otra vez' })).status, 400);
  });
});

describe('Check-out y limpieza automática', () => {
  it('el check-out cierra la reserva, deja la habitación sucia y crea la tarea de limpieza (triggers)', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const out = await admin.post(`/reservas/${r.datos.id}/check-out`, {});
    assert.equal(out.status, 200, JSON.stringify(out.datos));
    const [res] = await consulta('SELECT estado FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(res.estado, 'check_out');
    const h = await estadoHab(hab.id);
    assert.equal(h.o, 'disponible');
    assert.equal(h.l, 'sucia');
    const tareas = await consulta("SELECT estado FROM limpieza_registros WHERE habitacion_id = ? AND estado = 'pendiente'", [hab.id]);
    assert.equal(tareas.length, 1);
  });

  it('el check-out suma la estadía al historial del cliente (trigger)', async () => {
    const hab = await habitacionLibre();
    const cid = await crearCliente();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: cid, precio: 55 });
    await admin.post(`/reservas/${r.datos.id}/check-out`, {});
    const [c] = await consulta('SELECT total_estancias e FROM clientes WHERE id = ?', [cid]);
    assert.ok(Number(c.e) >= 1);
  });
});

describe('Recepción Express', () => {
  const cuerpo = (habId, extra = {}) => ({
    habitacion_id: habId, tipo_estancia: 'por_noche', noches: 1, precio_total: 40, metodo_pago: 'efectivo', ...extra,
  });

  it('exige un cliente: titular, nuevo o "cliente libre"', async () => {
    const hab = await habitacionLibre();
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id));
    assert.equal(r.status, 400);
  });

  it('"cliente libre" exige un comentario de al menos 5 caracteres', async () => {
    const hab = await habitacionLibre();
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id, { cliente_libre: { comentario: 'no' } }));
    assert.equal(r.status, 400);
  });

  it('un acompañante menor de edad exige su edad', async () => {
    const hab = await habitacionLibre();
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id, {
      cliente_libre: { comentario: 'Llegó sin documentos' },
      acompanantes: [{ nombres: 'Ana', apellidos: 'Quispe', es_menor_edad: true }],
    }));
    assert.equal(r.status, 400);
  });

  it('Yape, Plin y transferencia exigen el número de operación', async () => {
    const hab = await habitacionLibre();
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id, { cliente_libre: { comentario: 'Pago por Yape' }, metodo_pago: 'yape' }));
    assert.equal(r.status, 400);
  });

  it('check-in con cliente libre: crea reserva, cobro, cliente "libre" y guarda a los acompañantes', async () => {
    const hab = await habitacionLibre();
    const comentario = `Sin DNI a la mano ${unico()}`;
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id, {
      cliente_libre: { comentario },
      acompanantes: [
        { nombres: 'Ana', apellidos: 'Quispe', es_menor_edad: true, edad: 7 },
        { nombres: 'Luis', apellidos: 'Quispe', es_menor_edad: false },
      ],
    }));
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal((await estadoHab(hab.id)).o, 'ocupada');

    const [res] = await consulta('SELECT cliente_id, notas, monto_pagado FROM reservas WHERE id = ?', [r.datos.reserva_id]);
    assert.match(res.notas, new RegExp(comentario));
    assert.equal(Number(res.monto_pagado), 40);
    const [cli] = await consulta('SELECT numero_documento d FROM clientes WHERE id = ?', [res.cliente_id]);
    assert.match(cli.d, /^LIBRE-/);
    const cobros = await consulta("SELECT monto FROM cobros WHERE reserva_id = ? AND tipo_cobro = 'anticipo_reserva'", [r.datos.reserva_id]);
    assert.equal(Number(cobros[0].monto), 40);

    const acomp = await admin.get(`/reservas/${r.datos.reserva_id}/acompanantes`);
    assert.equal(acomp.datos.length, 2);
    const menor = acomp.datos.find((a) => a.es_menor_edad);
    assert.equal(menor.edad, 7);
  });

  it('check-in con un cliente registrado', async () => {
    const hab = await habitacionLibre();
    const cid = await crearCliente();
    const r = await admin.post('/reservas/recepcion-express', cuerpo(hab.id, { cliente_id: cid }));
    assert.equal(r.status, 201);
    const [res] = await consulta('SELECT cliente_id FROM reservas WHERE id = ?', [r.datos.reserva_id]);
    assert.equal(res.cliente_id, cid);
  });

  it('no permite check-in en una habitación ocupada ni en una sucia', async () => {
    const [{ id: ocupada }] = await consulta("SELECT id FROM habitaciones WHERE estado_ocupacion = 'ocupada' LIMIT 1");
    assert.equal((await admin.post('/reservas/recepcion-express', cuerpo(ocupada, { cliente_libre: { comentario: 'Prueba ocupada' } }))).status, 400);
    const sucia = await habitacionLibre();
    await consulta("UPDATE habitaciones SET estado_limpieza = 'sucia' WHERE id = ?", [sucia.id]);
    assert.equal((await admin.post('/reservas/recepcion-express', cuerpo(sucia.id, { cliente_libre: { comentario: 'Prueba sucia' } }))).status, 400);
  });

  it('los acompañantes se pueden agregar y quitar después del check-in', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const id = r.datos.id;
    assert.equal((await admin.post(`/reservas/${id}/acompanantes`, { nombres: 'Bebé', apellidos: 'X', es_menor_edad: true })).status, 400, 'menor sin edad');
    const ok = await admin.post(`/reservas/${id}/acompanantes`, { nombres: 'Bebé', apellidos: 'X', es_menor_edad: true, edad: 1 });
    assert.equal(ok.status, 201);
    const lista = await admin.get(`/reservas/${id}/acompanantes`);
    assert.equal(lista.datos.length, 1);
    assert.equal((await admin.delete(`/reservas/acompanantes/${lista.datos[0].id}`)).status < 300, true);
    assert.equal((await admin.get(`/reservas/${id}/acompanantes`)).datos.length, 0);
  });
});

describe('Consultas de apoyo a la recepción', () => {
  it('"pasadas de hora" lista al huésped que se pasó y dice cuánto', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -24 * 60, salidaMin: -100 });
    assert.equal(r.status, 201);
    const lista = await admin.get('/reservas/pasadas-de-hora');
    const fila = lista.datos.find((x) => x.id === r.datos.id);
    assert.ok(fila, 'debe aparecer en el aviso');
    assert.ok(Number(fila.minutos_pasados) >= 100 && Number(fila.minutos_pasados) < 110);
  });

  it('una reserva vieja sin cerrar NO se marca como "pasada de hora" si ya hay un huésped más reciente en esa habitación', async () => {
    const hab = await habitacionLibre();
    const vieja = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -6 * 1440, salidaMin: -5 * 1440 });
    assert.equal(vieja.status, 201);
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ?", [hab.id]); // el huésped se fue pero nadie cerró su reserva
    const actual = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    assert.equal(actual.status, 201);
    const lista = await admin.get('/reservas/pasadas-de-hora');
    assert.equal(lista.datos.some((x) => x.id === vieja.datos.id), false);
  });

  it('las tarifas de horas extra de la reserva dependen del tipo de habitación', async () => {
    const hab = await habitacionLibre('tv_cable');
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const t = await admin.get(`/reservas/${r.datos.id}/tarifas-extra`);
    assert.equal(t.status, 200);
    assert.deepEqual(t.datos.tarifas.map((x) => x.horas_extra), [1, 2, 3]);
    assert.ok(t.datos.tarifas.every((x) => typeof x.precio === 'number'));
  });

  it('el precio sugerido para convertir a noche sale de la matriz de tarifas y es un número', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), tipo: 'por_horas', entradaMin: -30, salidaMin: 120 });
    const t = await admin.get(`/reservas/${r.datos.id}/tarifa-franja-actual`);
    assert.equal(t.status, 200);
    assert.equal(typeof t.datos.precio_sugerido, 'number');
    assert.ok(t.datos.precio_sugerido > 0);
    assert.equal(typeof t.datos.precio_base_noche, 'number');
  });
});
