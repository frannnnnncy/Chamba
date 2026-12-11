// 14 — Escenarios de las mejoras recientes: clientes (DNI, frecuentes), disponibilidad y salida de
// habitaciones, recargos por fiestas, entregas de almacén, pagos por día, checklist de limpieza y de
// recepción, reportes y avisos de recepción. Cada bloque prueba el caso normal, los errores y los permisos.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, crearCliente, crearReserva, lima, unico } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');
const lavanderia = como('lavanderia');
const hoy = () => lima().fecha;
const idUsuario = async (username) => Number((await consulta('SELECT id FROM usuarios WHERE username = ?', [username]))[0].id);
const dni = () => String(Math.floor(10000000 + Math.random() * 89999999));

// ============================================================================
describe('Clientes: el DNI es fijo (8 números) y no se duplican', () => {
  const nuevo = (extra = {}) => ({ tipo_documento: 'DNI', numero_documento: dni(), nombres: 'Lupe', apellidos: `Quispe ${unico()}`, ...extra });

  it('rechaza DNI de 7 o 9 números, con letras, con espacios o vacío', async () => {
    for (const malo of ['1234567', '123456789', '1234567a', '1234 5678', ' ', '']) {
      const r = await recepcion.post('/clientes', nuevo({ numero_documento: malo }));
      assert.equal(r.status, 400, `"${malo}" debió rechazarse`);
    }
  });

  it('acepta un DNI de 8 números y deja otros documentos con formato libre', async () => {
    assert.equal((await recepcion.post('/clientes', nuevo())).status, 201);
    assert.equal((await recepcion.post('/clientes', nuevo({ tipo_documento: 'Pasaporte', numero_documento: `AB-${unico()}` }))).status, 201);
    assert.equal((await recepcion.post('/clientes', nuevo({ tipo_documento: 'CI', numero_documento: `FR${unico()}` }))).status, 201);
  });

  it('un DNI repetido avisa a nombre de quién está y da su id para usarlo', async () => {
    const cuerpo = nuevo();
    const primero = await recepcion.post('/clientes', cuerpo);
    assert.equal(primero.status, 201);
    const repetido = await recepcion.post('/clientes', { ...cuerpo, nombres: 'Otra' });
    assert.equal(repetido.status, 409);
    assert.match(repetido.datos.error, /ya está registrado a nombre de/i);
    assert.equal(repetido.datos.details.codigo, 'CLIENTE_EXISTE');
    assert.equal(repetido.datos.details.cliente_id, primero.datos.id);
  });

  it('al editar, el DNI también debe tener 8 números', async () => {
    const id = await crearCliente();
    assert.equal((await admin.put(`/clientes/${id}`, { numero_documento: '123' })).status, 400);
    assert.equal((await admin.put(`/clientes/${id}`, { numero_documento: dni() })).status, 200);
  });

  it('reserva por teléfono sin documento: pide teléfono y deja un documento provisional', async () => {
    const sinTelefono = await recepcion.post('/clientes', { nombres: 'Rosa', apellidos: 'Sin Doc', sin_documento: true });
    assert.equal(sinTelefono.status, 400);
    const r = await recepcion.post('/clientes', { nombres: 'Rosa', apellidos: `Sin Doc ${unico()}`, telefono: '951234567', sin_documento: true });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.match(r.datos.numero_documento, /^PEND-/);
    assert.equal(r.datos.tipo_documento, 'Otros');
  });
});

// ============================================================================
describe('Clientes frecuentes: un descuento general que decide el administrador', () => {
  let original;
  before(async () => { original = (await admin.get('/clientes/config-frecuentes')).datos; });
  after(async () => { await admin.put('/clientes/config-frecuentes', { descuento_monto: original.descuento_monto, estancias_minimas: original.estancias_minimas }); });

  it('recepción ve la configuración pero no la cambia', async () => {
    const g = await recepcion.get('/clientes/config-frecuentes');
    assert.equal(g.status, 200);
    assert.ok(g.datos.descuento_monto >= 0 && g.datos.estancias_minimas >= 1);
    assert.equal((await recepcion.put('/clientes/config-frecuentes', { descuento_monto: 9, estancias_minimas: 10 })).status, 403);
    assert.equal((await limpieza.get('/clientes/config-frecuentes')).status, 403);
  });

  it('valida los valores (nada negativo ni cero estancias)', async () => {
    assert.equal((await admin.put('/clientes/config-frecuentes', { descuento_monto: -1, estancias_minimas: 10 })).status, 400);
    assert.equal((await admin.put('/clientes/config-frecuentes', { descuento_monto: 5, estancias_minimas: 0 })).status, 400);
    assert.equal((await admin.put('/clientes/config-frecuentes', { descuento_monto: 5 })).status, 400);
  });

  it('cambiar el descuento lo cambia para TODOS los frecuentes a la vez', async () => {
    const a = await crearCliente();
    const b = await crearCliente();
    await admin.put(`/clientes/${a}`, { tipo_cliente: 'frecuente' });
    await admin.put(`/clientes/${b}`, { tipo_cliente: 'frecuente' });
    const r = await admin.put('/clientes/config-frecuentes', { descuento_monto: 7.5, estancias_minimas: 10 });
    assert.equal(r.status, 200);
    assert.ok(r.datos.actualizados >= 2);
    const filas = await consulta('SELECT descuento_monto d FROM clientes WHERE id IN (?, ?)', [a, b]);
    assert.ok(filas.every((f) => Number(f.d) === 7.5));
  });

  it('solo el administrador decide quién es frecuente; el elegido recibe el descuento general', async () => {
    await admin.put('/clientes/config-frecuentes', { descuento_monto: 6, estancias_minimas: 10 });
    const id = await crearCliente();
    await recepcion.put(`/clientes/${id}`, { tipo_cliente: 'frecuente', descuento_monto: 99 });
    assert.equal((await consulta('SELECT tipo_cliente t FROM clientes WHERE id = ?', [id]))[0].t, 'temporal', 'recepción no marca frecuentes');
    await admin.put(`/clientes/${id}`, { tipo_cliente: 'frecuente' });
    const [f] = await consulta('SELECT tipo_cliente t, descuento_monto d FROM clientes WHERE id = ?', [id]);
    assert.equal(f.t, 'frecuente');
    assert.equal(Number(f.d), 6);
    await admin.put(`/clientes/${id}`, { tipo_cliente: 'temporal' });
    assert.equal((await consulta('SELECT tipo_cliente t FROM clientes WHERE id = ?', [id]))[0].t, 'temporal');
  });

  it('al llegar al mínimo de estancias se vuelve frecuente solo y recibe el descuento general (trigger)', async () => {
    await admin.put('/clientes/config-frecuentes', { descuento_monto: 8, estancias_minimas: 10 });
    const id = await crearCliente();
    await consulta('UPDATE clientes SET total_estancias = 9 WHERE id = ?', [id]);
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: id, precio: 40 });
    assert.equal((await admin.post(`/reservas/${r.datos.id}/check-out`, {})).status, 200);
    const [c] = await consulta('SELECT tipo_cliente t, total_estancias e, descuento_monto d FROM clientes WHERE id = ?', [id]);
    assert.equal(Number(c.e), 10);
    assert.equal(c.t, 'frecuente');
    assert.equal(Number(c.d), 8);
  });

  it('con 9 estancias todavía NO es frecuente', async () => {
    await admin.put('/clientes/config-frecuentes', { descuento_monto: 5, estancias_minimas: 10 });
    const id = await crearCliente();
    await consulta('UPDATE clientes SET total_estancias = 8 WHERE id = ?', [id]);
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: id });
    await admin.post(`/reservas/${r.datos.id}/check-out`, {});
    assert.equal((await consulta('SELECT tipo_cliente t FROM clientes WHERE id = ?', [id]))[0].t, 'temporal');
  });
});

// ============================================================================
describe('Habitaciones: disponibilidad, próximas reservas y hora de salida', () => {
  it('conflicto: libre, reservada más adelante y ocupada ahora', async () => {
    const hab = await habitacionLibre();
    const q = (desdeMin, hastaMin) => `/reservas/conflicto?habitacion_id=${hab.id}&desde=${lima(desdeMin).iso}&hasta=${lima(hastaMin).iso}`;
    const libre = await recepcion.get(q(60, 24 * 60));
    assert.equal(libre.status, 200);
    assert.equal(libre.datos.conflicto, null);
    assert.equal(libre.datos.ocupada_ahora, false);

    const futura = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 2 * 1440, salidaMin: 3 * 1440 });
    assert.equal(futura.status, 201, JSON.stringify(futura.datos));
    const choca = await recepcion.get(q(2 * 1440 + 60, 2 * 1440 + 600));
    assert.equal(choca.datos.conflicto.codigo, futura.datos.codigo);
    assert.ok(choca.datos.conflicto.cliente);
    assert.equal((await recepcion.get(q(5 * 1440, 6 * 1440))).datos.conflicto, null, 'otra fecha: libre');

    const adentro = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -30, salidaMin: 120 });
    assert.equal(adentro.status, 201);
    const ahora = await recepcion.get(`/reservas/conflicto?habitacion_id=${hab.id}&desde=${lima(-1).iso}`);
    assert.equal(ahora.datos.ocupada_ahora, true);
  });

  it('conflicto valida los datos que recibe', async () => {
    assert.equal((await recepcion.get('/reservas/conflicto?habitacion_id=abc&desde=2026-01-01')).status, 400);
    assert.equal((await recepcion.get('/reservas/conflicto?habitacion_id=1')).status, 400);
    assert.equal((await recepcion.get(`/reservas/conflicto?habitacion_id=999999&desde=${hoy()}`)).status, 404);
  });

  it('próximas reservas: una por habitación, la más cercana', async () => {
    const hab = await habitacionLibre();
    const cercana = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 2 * 1440, salidaMin: 3 * 1440 });
    await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 6 * 1440, salidaMin: 7 * 1440 });
    const r = await recepcion.get('/reservas/proximas-por-habitacion');
    assert.equal(r.status, 200);
    const mias = r.datos.filter((x) => x.habitacion_id === hab.id);
    assert.equal(mias.length, 1);
    assert.equal(mias[0].codigo, cercana.datos.codigo);
  });

  it('fijar la hora de salida (ej. "me quedo hasta la 1 de la madrugada")', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -60, salidaMin: 60 });
    const nueva = lima(5 * 60);
    const ok = await recepcion.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: nueva.iso });
    assert.equal(ok.status, 200, JSON.stringify(ok.datos));
    const [f] = await consulta('SELECT fecha_check_out s, notas FROM reservas WHERE id = ?', [r.datos.id]);
    assert.ok(f.s.startsWith(nueva.fecha) && f.s.slice(11, 16) === nueva.hora, `salida guardada ${f.s}`);
    assert.match(f.notas ?? '', /Salida fijada/);
  });

  it('una estancia de fecha abierta (sin salida) puede recibir su hora de salida', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -120, tipo: 'fecha_abierta', precio: 0, extra: { fecha_check_out: null, noches: null } });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const salida = lima(6 * 60);
    assert.equal((await admin.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: salida.iso })).status, 200);
    assert.ok((await consulta('SELECT fecha_check_out s FROM reservas WHERE id = ?', [r.datos.id]))[0].s);
  });

  it('fijar salida rechaza hora pasada, anterior a la entrada, reserva terminada o inexistente', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -60, salidaMin: 60 });
    assert.equal((await admin.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: lima(-10).iso })).status, 400);
    assert.equal((await admin.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: 'mañana' })).status, 400);
    assert.equal((await admin.post('/reservas/99999999/fijar-salida', { fecha_check_out: lima(120).iso })).status, 404);
    await admin.post(`/reservas/${r.datos.id}/check-out`, {});
    assert.equal((await admin.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: lima(300).iso })).status, 400);
    assert.equal((await limpieza.post(`/reservas/${r.datos.id}/fijar-salida`, { fecha_check_out: lima(300).iso })).status, 403);
  });

  it('no deja alargar la salida si choca con la reserva siguiente de la misma habitación', async () => {
    const hab = await habitacionLibre();
    const actual = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -60, salidaMin: 60 });
    const siguiente = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: 180, salidaMin: 24 * 60 });
    assert.equal(siguiente.status, 201, JSON.stringify(siguiente.datos));
    const choca = await admin.post(`/reservas/${actual.datos.id}/fijar-salida`, { fecha_check_out: lima(300).iso });
    assert.equal(choca.status, 400);
    assert.match(choca.datos.error, new RegExp(siguiente.datos.codigo));
    assert.equal((await admin.post(`/reservas/${actual.datos.id}/fijar-salida`, { fecha_check_out: lima(120).iso })).status, 200);
  });
});

// ============================================================================
describe('Recepción Express por horas: la salida elegida es la que queda registrada', () => {
  const cuerpo = (habId, extra = {}) => ({
    habitacion_id: habId, tipo_estancia: 'por_horas', horas: 3, precio_total: 60, metodo_pago: 'efectivo',
    cliente_libre: { comentario: 'Check-in sin documento (prueba)' }, ...extra,
  });

  it('guarda la hora de salida elegida (no "ahora + 1 hora")', async () => {
    const hab = await habitacionLibre();
    const salida = lima(180);
    const cruza = salida.fecha !== lima(0).fecha;
    const r = await recepcion.post('/reservas/recepcion-express', cuerpo(hab.id, { hora_salida: salida.hora, cruza_dia: cruza }));
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const [f] = await consulta('SELECT fecha_check_out s FROM reservas WHERE id = ?', [r.datos.reserva_id]);
    assert.equal(f.s.slice(11, 16), salida.hora);
    assert.equal(f.s.slice(0, 10), salida.fecha);
  });

  it('rechaza una hora de salida que ya pasó', async (t) => {
    if (lima(0).hora < '01:00') return t.skip('demasiado cerca de la medianoche');
    const hab = await habitacionLibre();
    const r = await recepcion.post('/reservas/recepcion-express', cuerpo(hab.id, { hora_salida: lima(-30).hora, cruza_dia: false }));
    assert.equal(r.status, 400);
    assert.match(r.datos.error, /ya pasó/i);
  });

  it('sin hora de salida mantiene el comportamiento anterior (horas contratadas)', async () => {
    const hab = await habitacionLibre();
    const r = await recepcion.post('/reservas/recepcion-express', cuerpo(hab.id, { horas: 2 }));
    assert.equal(r.status, 201);
  });

  it('el cliente nuevo debe traer un DNI de 8 números', async () => {
    const hab = await habitacionLibre();
    const base = { tipo_documento: 'DNI', nombres: 'Lupe', apellidos: 'Quispe', nacionalidad: 'Peruana' };
    const mal = await recepcion.post('/reservas/recepcion-express', cuerpo(hab.id, { cliente_libre: undefined, cliente_nuevo: { ...base, numero_documento: '787878787' } }));
    assert.equal(mal.status, 400);
    assert.match(mal.datos.error, /8 números/);
    const bien = await recepcion.post('/reservas/recepcion-express', cuerpo(hab.id, { cliente_libre: undefined, cliente_nuevo: { ...base, numero_documento: dni() } }));
    assert.equal(bien.status, 201, JSON.stringify(bien.datos));
  });
});

// ============================================================================
describe('Períodos especiales (fiestas): recargo, fechas, horario y encendido', () => {
  const creados = [];
  after(async () => { for (const id of creados) await consulta('DELETE FROM periodos_especiales WHERE id = ?', [id]); });
  const crear = async (extra = {}) => {
    const r = await admin.post('/tarifas/periodos', { nombre: `Fiestas ${unico()}`, tipo: 'fiestas', fecha_inicio: hoy(), fecha_fin: hoy(), activo: true, recargo_monto: 10, ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    creados.push(r.datos.id);
    return r.datos;
  };
  const recargos = async (hora, fecha = hoy()) => (await recepcion.get(`/tarifas/recargos-activos?fecha=${fecha}&hora=${hora}`)).datos;
  const incluye = (r, id) => r.items.some((i) => i.id === id);

  it('un período de todo el día suma su recargo a cualquier hora de ese día', async () => {
    const p = await crear();
    assert.ok(incluye(await recargos('08:00'), p.id));
    assert.ok(incluye(await recargos('23:30'), p.id));
  });

  it('fuera de sus fechas no suma (un solo día)', async () => {
    const p = await crear();
    assert.ok(!incluye(await recargos('10:00', lima(2 * 1440).fecha), p.id));
    assert.ok(!incluye(await recargos('10:00', lima(-2 * 1440).fecha), p.id));
  });

  it('con horario (6 pm a 6 am, cruza la medianoche) solo suma dentro de la ventana', async () => {
    const p = await crear({ hora_desde: '18:00', hora_hasta: '06:00' });
    assert.ok(incluye(await recargos('20:00'), p.id));
    assert.ok(incluye(await recargos('03:00'), p.id));
    assert.ok(!incluye(await recargos('12:00'), p.id));
    assert.ok(!incluye(await recargos('06:00'), p.id), 'la hora final ya no cuenta');
  });

  it('con horario normal (9 am a 2 pm)', async () => {
    const p = await crear({ hora_desde: '09:00', hora_hasta: '14:00' });
    assert.ok(incluye(await recargos('09:00'), p.id));
    assert.ok(!incluye(await recargos('14:00'), p.id));
    assert.ok(!incluye(await recargos('20:00'), p.id));
  });

  it('apagado no suma; vuelve a sumar al encenderlo', async () => {
    const p = await crear();
    await admin.put(`/tarifas/periodos/${p.id}`, { activo: false });
    assert.ok(!incluye(await recargos('10:00'), p.id));
    await admin.put(`/tarifas/periodos/${p.id}`, { activo: true });
    assert.ok(incluye(await recargos('10:00'), p.id));
  });

  it('dos períodos a la vez se suman y un recargo de 0 no cuenta', async () => {
    const a = await crear({ recargo_monto: 10 });
    const b = await crear({ recargo_monto: 5 });
    const cero = await crear({ recargo_monto: 0 });
    const r = await recargos('11:00');
    assert.ok(incluye(r, a.id) && incluye(r, b.id));
    assert.ok(!incluye(r, cero.id));
    assert.ok(r.total >= 15);
  });

  it('se puede cambiar el recargo y el horario de un período existente', async () => {
    const p = await crear({ recargo_monto: 10 });
    const e = await admin.put(`/tarifas/periodos/${p.id}`, { recargo_monto: 12, hora_desde: '10:00', hora_hasta: '12:00' });
    assert.equal(e.status, 200);
    assert.equal(Number(e.datos.recargo_monto), 12);
    assert.ok(!incluye(await recargos('15:00'), p.id));
    assert.ok(incluye(await recargos('11:00'), p.id));
  });

  it('validaciones y permisos', async () => {
    assert.equal((await admin.post('/tarifas/periodos', { nombre: 'x', tipo: 'fiestas', fecha_inicio: hoy(), fecha_fin: hoy(), recargo_monto: -3 })).status, 400);
    assert.equal((await admin.post('/tarifas/periodos', { nombre: 'x', tipo: 'fiestas', fecha_inicio: hoy(), fecha_fin: hoy(), hora_desde: '25:99' })).status, 400);
    assert.equal((await recepcion.post('/tarifas/periodos', { nombre: 'x', tipo: 'fiestas', fecha_inicio: hoy(), fecha_fin: hoy() })).status, 403);
    assert.equal((await recepcion.get('/tarifas/recargos-activos?fecha=2026-13-45&hora=10:00')).status, 400);
  });
});

// ============================================================================
describe('Almacén: entregas al personal con varios insumos, todo o nada', () => {
  let a;
  let b;
  let persona;
  before(async () => {
    const stock = (await admin.get('/almacen/stock')).datos;
    [a, b] = stock.slice(0, 2).map((s) => s.id);
    await consulta('UPDATE almacen_stock SET cantidad_actual = 10 WHERE id IN (?, ?)', [a, b]);
    persona = await idUsuario('limpieza_test');
  });
  const cant = async (id) => Number((await consulta('SELECT cantidad_actual c FROM almacen_stock WHERE id = ?', [id]))[0].c);

  it('entrega varios insumos de golpe y el stock baja solo', async () => {
    const r = await admin.post('/almacen/distribucion', { fecha: hoy(), usuario_id: persona, nota: 'Piso 3', items: [{ stock_id: a, cantidad: 3 }, { stock_id: b, cantidad: 2 }] });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.insumos, 2);
    assert.equal(await cant(a), 7);
    assert.equal(await cant(b), 8);
    const lista = (await admin.get(`/almacen/distribucion?usuario_id=${persona}`)).datos;
    const delLote = lista.filter((x) => x.lote === r.datos.lote);
    assert.equal(delLote.length, 2);
    assert.ok(delLote.every((x) => x.nota === 'Piso 3' && x.entregado_por_nombre && x.usuario_nombre));
  });

  it('si uno de los insumos no alcanza, NO se entrega nada (atómico)', async () => {
    const antesA = await cant(a);
    const antesB = await cant(b);
    const r = await admin.post('/almacen/distribucion', { fecha: hoy(), usuario_id: persona, nota: 'No debe quedar', items: [{ stock_id: a, cantidad: 1 }, { stock_id: b, cantidad: 500 }] });
    assert.equal(r.status, 400);
    assert.match(r.datos.error, /insuficiente/i);
    assert.equal(await cant(a), antesA);
    assert.equal(await cant(b), antesB);
    assert.equal((await consulta("SELECT COUNT(*) n FROM almacen_distribucion WHERE nota = 'No debe quedar'"))[0].n, 0);
  });

  it('un mismo insumo repetido se suma antes de comprobar el stock', async () => {
    await consulta('UPDATE almacen_stock SET cantidad_actual = 5 WHERE id = ?', [a]);
    const r = await admin.post('/almacen/distribucion', { fecha: hoy(), usuario_id: persona, items: [{ stock_id: a, cantidad: 3 }, { stock_id: a, cantidad: 3 }] });
    assert.equal(r.status, 400);
    assert.equal(await cant(a), 5);
  });

  it('sigue aceptando la forma antigua (un solo insumo)', async () => {
    await consulta('UPDATE almacen_stock SET cantidad_actual = 10 WHERE id = ?', [a]);
    const r = await admin.post('/almacen/distribucion', { fecha: hoy(), usuario_id: persona, stock_id: a, cantidad: 4 });
    assert.equal(r.status, 201);
    assert.equal(await cant(a), 6);
  });

  it('valida datos y permisos', async () => {
    const base = { fecha: hoy(), usuario_id: persona };
    assert.equal((await admin.post('/almacen/distribucion', { ...base, items: [] })).status, 400);
    assert.equal((await admin.post('/almacen/distribucion', { ...base, items: [{ stock_id: a, cantidad: 0 }] })).status, 400);
    assert.equal((await admin.post('/almacen/distribucion', { ...base, items: [{ stock_id: a, cantidad: -2 }] })).status, 400);
    assert.equal((await admin.post('/almacen/distribucion', { ...base, fecha: 'ayer', items: [{ stock_id: a, cantidad: 1 }] })).status, 400);
    assert.equal((await admin.post('/almacen/distribucion', { ...base, usuario_id: 999999, items: [{ stock_id: a, cantidad: 1 }] })).status, 404);
    assert.equal((await admin.post('/almacen/distribucion', { ...base, items: [{ stock_id: 999999, cantidad: 1 }] })).status, 404);
    assert.equal((await recepcion.post('/almacen/distribucion', { ...base, items: [{ stock_id: a, cantidad: 1 }] })).status, 403);
    assert.equal((await limpieza.get('/almacen/distribucion')).status, 403);
  });
});

// ============================================================================
describe('Pagos de trabajadores: pago por día además de regular y por horas', () => {
  it('registra un pago por día con los días que cubre y queda en el historial', async () => {
    const uid = await idUsuario('limpieza_test');
    const r = await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'dia', monto_pagado: 45, dias_trabajados: 2, notas: 'Cubrió sábado y domingo' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const h = (await admin.get(`/pagos-trabajadores/historial/${uid}`)).datos.find((p) => p.id === r.datos.id);
    assert.equal(h.tipo, 'dia');
    assert.equal(Number(h.dias_trabajados), 2);
    assert.equal(Number(h.monto_pagado), 45);
  });

  it('sin indicar días asume 1; por horas y regular no guardan días', async () => {
    const uid = await idUsuario('limpieza_test');
    const dia = await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'dia', monto_pagado: 30 });
    assert.equal(Number((await consulta('SELECT dias_trabajados d FROM pagos_trabajadores_registro WHERE id = ?', [dia.datos.id]))[0].d), 1);
    const horas = await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'horas', monto_pagado: 20, horas_trabajadas: 4, dias_trabajados: 9 });
    assert.equal((await consulta('SELECT dias_trabajados d FROM pagos_trabajadores_registro WHERE id = ?', [horas.datos.id]))[0].d, null);
  });

  it('valida el tipo y los montos, y es solo para el administrador', async () => {
    const uid = await idUsuario('limpieza_test');
    assert.equal((await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'semana', monto_pagado: 10 })).status, 400);
    assert.equal((await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'dia', monto_pagado: 0 })).status, 400);
    assert.equal((await admin.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'dia', monto_pagado: 10, dias_trabajados: 0 })).status, 400);
    assert.equal((await recepcion.post('/pagos-trabajadores/registrar', { usuario_id: uid, tipo: 'dia', monto_pagado: 10 })).status, 403);
  });
});

// ============================================================================
describe('Checklist de limpieza: las actividades las pone el admin y el personal las marca', () => {
  let itemId;
  const etiqueta = `Revisar los extintores ${unico()}`;

  it('el admin agrega una actividad y la trabajadora de limpieza la ve', async () => {
    const r = await admin.post('/checklist-items/limpieza', { etiqueta });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const lista = (await limpieza.get('/limpieza-checklist/hoy')).datos;
    const item = lista.items.find((i) => i.etiqueta === etiqueta);
    assert.ok(item, 'la actividad aparece en su pantalla');
    assert.equal(item.completado, false);
    itemId = item.item_id;
  });

  it('la trabajadora la marca y queda quién y a qué hora; recepción la ve pero no la marca', async () => {
    assert.equal((await recepcion.post('/limpieza-checklist/marcar', { item_id: itemId, completado: true })).status, 403);
    assert.equal((await limpieza.post('/limpieza-checklist/marcar', { item_id: itemId, completado: true })).status, 200);
    const visto = (await recepcion.get('/limpieza-checklist/hoy')).datos.items.find((i) => i.item_id === itemId);
    assert.equal(visto.completado, true);
    assert.ok(visto.completado_por_nombre && visto.completado_en);
  });

  it('se puede desmarcar y la productividad de hoy viene incluida', async () => {
    assert.equal((await limpieza.post('/limpieza-checklist/marcar', { item_id: itemId, completado: false })).status, 200);
    const r = (await admin.get('/limpieza-checklist/hoy')).datos;
    assert.equal(r.items.find((i) => i.item_id === itemId).completado, false);
    assert.ok(Number.isInteger(r.productividad.habitaciones_limpiadas));
    assert.ok(Array.isArray(r.productividad.por_persona));
  });

  it('validaciones y permisos: no se marca lo inexistente ni lo quitado; la lavandería no entra', async () => {
    assert.equal((await limpieza.post('/limpieza-checklist/marcar', { item_id: 99999999, completado: true })).status, 404);
    assert.equal((await limpieza.post('/limpieza-checklist/marcar', { completado: true })).status, 400);
    assert.equal((await limpieza.post('/checklist-items/limpieza', { etiqueta: 'No puede crear' })).status, 403);
    assert.equal((await lavanderia.get('/limpieza-checklist/hoy')).status, 403);
    assert.equal((await admin.post('/checklist-items/limpieza', { etiqueta: 'ab' })).status, 400, 'texto demasiado corto');
    assert.equal((await admin.delete(`/checklist-items/limpieza/${itemId}`)).status, 200);
    assert.equal((await limpieza.get('/limpieza-checklist/hoy')).datos.items.some((i) => i.item_id === itemId), false, 'una actividad quitada ya no aparece');
  });
});

// ============================================================================
describe('Checklist de recepción: solo el turno en curso, y lo guardado se bloquea', () => {
  const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  let turnos;
  let actual;
  let otro;
  before(async () => {
    turnos = (await admin.get('/recepcion/checklist/hoy')).datos;
    const ahora = aMin(lima().hora);
    actual = turnos.find((t) => {
      const i = aMin(t.hora_inicio);
      const f = aMin(t.hora_fin);
      return i <= f ? ahora >= i && ahora < f : ahora >= i || ahora < f;
    });
    otro = turnos.find((t) => t.turno_id !== actual?.turno_id);
  });
  const normal = () => actual.items.find((i) => i.clave !== 'inventario_papel_jabon_toalla');
  const inventario = () => actual.items.find((i) => i.clave === 'inventario_papel_jabon_toalla');

  it('el personal marca una tarea de su turno y ya no puede desmarcarla; el admin sí', async (t) => {
    if (!actual) return t.skip('no hay turno de recepción en curso a esta hora');
    const it = normal();
    await consulta('DELETE FROM recepcion_checklist_diario WHERE turno_id = ? AND item_id = ?', [actual.turno_id, it.item_id]);
    assert.equal((await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: true })).status, 200);
    const intento = await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: false });
    assert.equal(intento.status, 400);
    assert.match(intento.datos.error, /ya quedó guardada/i);
    assert.equal((await admin.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: false })).status, 200);
  });

  it('el inventario de papel, jabón y toalla exige las cantidades', async (t) => {
    if (!actual || !inventario()) return t.skip('sin turno en curso o sin ese ítem');
    const it = inventario();
    await consulta('DELETE FROM recepcion_checklist_diario WHERE turno_id = ? AND item_id = ?', [actual.turno_id, it.item_id]);
    assert.equal((await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: true })).status, 400);
    assert.equal((await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: true, notas: '  ' })).status, 400);
    const ok = await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: true, notas: 'Papel higiénico: 12 rollos · Jabón: 8 unidades · Toallas: 20 unidades' });
    assert.equal(ok.status, 200);
    const guardado = (await recepcion.get('/recepcion/checklist/hoy')).datos.find((x) => x.turno_id === actual.turno_id).items.find((i) => i.item_id === it.item_id);
    assert.match(guardado.notas, /Papel higiénico: 12/);
    assert.equal((await recepcion.post('/recepcion/checklist/marcar', { turno_id: actual.turno_id, item_id: it.item_id, completado: true, notas: 'Otra cantidad' })).status, 400, 'no se vuelve a editar');
  });

  it('un turno que NO está en curso no se marca (el admin sí puede)', async (t) => {
    if (!actual || !otro) return t.skip('no hay otro turno distinto al actual');
    const it = otro.items[0];
    await consulta('DELETE FROM recepcion_checklist_diario WHERE turno_id = ? AND item_id = ?', [otro.turno_id, it.item_id]);
    const r = await recepcion.post('/recepcion/checklist/marcar', { turno_id: otro.turno_id, item_id: it.item_id, completado: true });
    assert.equal(r.status, 400);
    assert.match(r.datos.error, /no está en curso/i);
    assert.equal((await admin.post('/recepcion/checklist/marcar', { turno_id: otro.turno_id, item_id: it.item_id, completado: true })).status, 200);
  });

  it('limpieza y lavandería no marcan el checklist de recepción', async () => {
    const t0 = turnos[0];
    const it = t0.items[0];
    assert.equal((await limpieza.post('/recepcion/checklist/marcar', { turno_id: t0.turno_id, item_id: it.item_id, completado: true })).status, 403);
    assert.equal((await lavanderia.post('/recepcion/checklist/marcar', { turno_id: t0.turno_id, item_id: it.item_id, completado: true })).status, 403);
  });
});

// ============================================================================
describe('Reportes: recepción solo ve HOY; reporte de personal cuenta a quien trabajó', () => {
  it('recepción no puede pedir otros días: el servidor lo limita a hoy', async () => {
    const hoyAdmin = await admin.get(`/reportes/ingresos?desde=${hoy()}&hasta=${hoy()}`);
    const conRango = await recepcion.get('/reportes/ingresos?desde=2000-01-01&hasta=2100-12-31');
    const sinRango = await recepcion.get('/reportes/ingresos');
    assert.equal(conRango.status, 200);
    assert.deepEqual(conRango.datos, hoyAdmin.datos);
    assert.deepEqual(sinRango.datos, hoyAdmin.datos);
    const adminTodo = await admin.get('/reportes/ingresos?desde=2000-01-01&hasta=2100-12-31');
    assert.equal(adminTodo.status, 200);
  });

  it('la ocupación y los turnos también quedan limitados a hoy para recepción', async () => {
    const o = await recepcion.get('/reportes/ocupacion?desde=2000-01-01&hasta=2100-12-31');
    assert.equal(o.status, 200);
    assert.ok(o.datos.every((d) => String(d.fecha).slice(0, 10) === hoy()), 'solo filas de hoy');
    const t = await recepcion.get('/reportes/turnos?desde=2000-01-01&hasta=2100-12-31');
    assert.equal(t.status, 200);
    assert.ok(t.datos.every((x) => !/�/.test(x.nombre)), 'sin caracteres dañados en los nombres de turno');
    assert.ok(t.datos.length > 0);
    assert.equal((await limpieza.get('/reportes/ingresos')).status, 403);
    assert.equal((await recepcion.get('/reportes/clientes-top')).status, 403, 'el top histórico de clientes es solo del admin');
    assert.equal((await admin.get('/reportes/clientes-top')).status, 200);
  });

  it('el reporte de personal incluye a quien limpió sin tener turno asignado (ej. el admin)', async () => {
    const adminId = await idUsuario('admin_test');
    const [{ id: habId }] = await consulta('SELECT id FROM habitaciones WHERE activo = 1 LIMIT 1');
    await consulta(
      "INSERT INTO limpieza_registros (habitacion_id, empleado_limpieza_id, estado, fecha_inicio_limpieza, fecha_fin_limpieza) VALUES (?, ?, 'validada_por_recepcion', NOW(), NOW())",
      [habId, adminId]
    );
    const r = await admin.get(`/reportes-personal/detalle?fecha=${hoy()}`);
    assert.equal(r.status, 200);
    const fila = r.datos.find((x) => x.usuario_id === adminId && x.area === 'limpieza');
    assert.ok(fila, 'el admin aparece como personal de limpieza que trabajó hoy');
    assert.equal(fila.sin_sesion, true);
    assert.ok(fila.habitaciones_limpiadas >= 1);
    assert.equal(fila.hora_login, null);
    assert.equal((await recepcion.get(`/reportes-personal/detalle?fecha=${hoy()}`)).status, 403);
    assert.equal((await admin.get('/reportes-personal/detalle?fecha=hoy')).status, 400);
  });
});

// ============================================================================
describe('Avisos de recepción (sin lo de administración)', () => {
  it('recepción y admin los ven; limpieza y lavandería no', async () => {
    const r = await recepcion.get('/notificaciones/recepcion');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.datos));
    assert.equal((await admin.get('/notificaciones/recepcion')).status, 200);
    assert.equal((await limpieza.get('/notificaciones/recepcion')).status, 403);
    assert.equal((await lavanderia.get('/notificaciones/recepcion')).status, 403);
  });

  it('lo de administración (pagos, cuotas, alertas del sistema) sigue siendo solo del admin', async () => {
    assert.equal((await recepcion.get('/notificaciones')).status, 403);
    const avisos = (await recepcion.get('/notificaciones/recepcion')).datos;
    for (const a of avisos) {
      assert.ok(['stock', 'limpieza', 'salida', 'checklist'].includes(a.tipo), `tipo permitido: ${a.tipo}`);
      assert.ok(a.titulo && a.mensaje && a.link.startsWith('/'));
    }
  });

  it('avisa productos agotados de la tiendita y cafetería', async () => {
    const [p] = await consulta('SELECT id, stock, stock_minimo FROM productos WHERE activo = 1 LIMIT 1');
    await consulta('UPDATE productos SET stock = 0, stock_minimo = 5 WHERE id = ?', [p.id]);
    try {
      const a = (await recepcion.get('/notificaciones/recepcion')).datos.find((x) => x.id === 'stock-agotado');
      assert.ok(a, 'aparece el aviso de agotados');
      assert.equal(a.prioridad, 'critica');
      assert.equal(a.link, '/productos');
    } finally {
      await consulta('UPDATE productos SET stock = ?, stock_minimo = ? WHERE id = ?', [p.stock, p.stock_minimo, p.id]);
    }
  });

  it('avisa huéspedes pasados de hora y habitaciones por validar', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -300, salidaMin: -30 });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const sucia = await habitacionLibre();
    await consulta("UPDATE habitaciones SET estado_limpieza = 'limpieza_pendiente_validacion' WHERE id = ?", [sucia.id]);
    const avisos = (await recepcion.get('/notificaciones/recepcion')).datos;
    assert.ok(avisos.find((x) => x.id === 'pasadas-de-hora' && x.prioridad === 'critica'));
    const v = avisos.find((x) => x.id === 'por-validar');
    assert.ok(v && v.link === '/limpieza');
    await consulta("UPDATE habitaciones SET estado_limpieza = 'limpia' WHERE id = ?", [sucia.id]);
  });
});

// ============================================================================
describe('Lavandería: lo que anota llega al administrador', () => {
  const dia = () => hoy();
  const registro = (notas) => lavanderia.post('/lavanderia/registro', { fecha: dia(), sabanas_recibidas_nochero: 12, tendido_completado: true, hora_tendido: '10:30', agua_verificada: true, notas });
  const avisoDia = async () => (await consulta("SELECT mensaje, resuelta FROM notificaciones_sistema WHERE entidad_tabla = 'lavanderia_aviso' AND entidad_id = ?", [Number(dia().replace(/-/g, ''))]))[0];

  it('una nota ("Falta detergente") crea el aviso para el admin', async () => {
    assert.equal((await registro('Falta detergente, Se dañó una secadora')).status, 201);
    const a = await avisoDia();
    assert.equal(a.mensaje, 'Falta detergente, Se dañó una secadora');
    assert.equal(Number(a.resuelta), 0);
    const lista = (await admin.get('/notificaciones')).datos;
    assert.ok(lista.some((n) => n.titulo === 'Aviso de Lavandería' && /detergente/.test(n.mensaje)));
  });

  it('cambiar la nota actualiza el aviso y lo reactiva; borrarla lo resuelve', async () => {
    await registro('Falta detergente, Se dañó una secadora');
    await consulta("UPDATE notificaciones_sistema SET resuelta = 1 WHERE entidad_tabla = 'lavanderia_aviso' AND entidad_id = ?", [Number(dia().replace(/-/g, ''))]);
    await registro('Falta cloro');
    assert.equal(Number((await avisoDia()).resuelta), 0, 'una nota nueva reactiva el aviso');
    await registro(null);
    assert.equal(Number((await avisoDia()).resuelta), 1, 'sin nota, el aviso se resuelve');
  });

  it('15 minutos para corregir; después lo contado y marcado se bloquea, los comentarios siguen libres y el admin sí corrige', async () => {
    const fecha = lima(24 * 60 * 3).fecha; // un día propio de esta prueba
    const cuerpo = (extra = {}) => ({ fecha, sabanas_recibidas_nochero: 19, tendido_completado: true, hora_tendido: '10:30', agua_verificada: true, notas: null, ...extra });
    const leer = async () => (await lavanderia.get(`/lavanderia/registro/${fecha}`)).datos;

    const primero = await lavanderia.post('/lavanderia/registro', cuerpo());
    assert.equal(primero.status, 201);
    assert.equal(primero.datos.bloqueado, false);
    const guardado = await leer();
    assert.equal(guardado.sabanas_recibidas_nochero, 19);
    assert.ok(guardado.registrado_por_nombre, 'queda quién lo guardó');

    // Dentro de los minutos de gracia se puede corregir un error de dedo
    const gracia = await lavanderia.post('/lavanderia/registro', cuerpo({ sabanas_recibidas_nochero: 18 }));
    assert.equal(gracia.status, 201);
    assert.equal(gracia.datos.bloqueado, false);
    assert.equal((await leer()).sabanas_recibidas_nochero, 18);
    const estado = await leer();
    assert.equal(estado.minutos_correccion, 15);
    assert.ok(estado.minutos_desde_guardado >= 0 && estado.minutos_desde_guardado < 15);

    // Pasado el tiempo: no cambia lo contado ni lo marcado, pero el comentario sí se guarda
    await consulta('UPDATE lavanderia_registro_diario SET creado_en = DATE_SUB(NOW(), INTERVAL 20 MINUTE) WHERE fecha = ?', [fecha]);
    const segundo = await lavanderia.post('/lavanderia/registro', cuerpo({ sabanas_recibidas_nochero: 12, tendido_completado: false, agua_verificada: false, notas: 'Me equivoqué: eran 12 sábanas' }));
    assert.equal(segundo.status, 200);
    assert.equal(segundo.datos.bloqueado, true);
    const despues = await leer();
    assert.equal(despues.sabanas_recibidas_nochero, 18, 'lo contado no cambia');
    assert.equal(Number(despues.tendido_completado), 1);
    assert.equal(Number(despues.agua_verificada), 1);
    assert.equal(despues.notas, 'Me equivoqué: eran 12 sábanas', 'el comentario sí se guarda');

    // El administrador sí puede corregirlo
    const admin2 = await admin.post('/lavanderia/registro', cuerpo({ sabanas_recibidas_nochero: 12, notas: 'Corregido por administración' }));
    assert.equal(admin2.status, 201);
    assert.equal((await leer()).sabanas_recibidas_nochero, 12);
    await consulta('DELETE FROM lavanderia_registro_diario WHERE fecha = ?', [fecha]);
  });

  it('el administrador cambia los minutos para corregir; con 0 se bloquea al instante', async () => {
    assert.equal((await admin.get('/lavanderia/config-correccion')).datos.minutos, 15);
    assert.equal((await lavanderia.get('/lavanderia/config-correccion')).status, 200);
    assert.equal((await lavanderia.put('/lavanderia/config-correccion', { minutos: 60 })).status, 403);
    assert.equal((await recepcion.get('/lavanderia/config-correccion')).status, 403);
    for (const malo of [-1, 241, 1.5, 'diez']) assert.equal((await admin.put('/lavanderia/config-correccion', { minutos: malo })).status, 400, String(malo));

    const fecha = lima(24 * 60 * 5).fecha;
    const cuerpo = (n) => ({ fecha, sabanas_recibidas_nochero: n, tendido_completado: true, hora_tendido: '10:00', agua_verificada: true });
    assert.equal((await admin.put('/lavanderia/config-correccion', { minutos: 0 })).status, 200);
    try {
      assert.equal((await lavanderia.post('/lavanderia/registro', cuerpo(10))).status, 201);
      const r = await lavanderia.post('/lavanderia/registro', cuerpo(11));
      assert.equal(r.datos.bloqueado, true, 'con 0 minutos ya no se puede corregir');
      assert.equal((await lavanderia.get(`/lavanderia/registro/${fecha}`)).datos.sabanas_recibidas_nochero, 10);
    } finally {
      await admin.put('/lavanderia/config-correccion', { minutos: 15 });
      await consulta('DELETE FROM lavanderia_registro_diario WHERE fecha = ?', [fecha]);
    }
    assert.equal((await admin.get('/lavanderia/config-correccion')).datos.minutos, 15);
  });

  it('el registro del día se puede guardar varias veces sin duplicarse', async () => {
    await registro('Todo en orden');
    await registro('Todo en orden');
    const n = (await consulta('SELECT COUNT(*) n FROM lavanderia_registro_diario WHERE fecha = ?', [dia()]))[0].n;
    assert.equal(Number(n), 1);
    const leido = (await lavanderia.get(`/lavanderia/registro/${dia()}`)).datos;
    assert.equal(leido.notas, 'Todo en orden');
    assert.equal((await recepcion.post('/lavanderia/registro', { fecha: dia() })).status, 403);
  });
});

// ============================================================================
describe('Cobros: la alerta del tope también la ve el administrador', () => {
  it('el resumen del día indica si el límite se aplica a quien lo consulta', async () => {
    const a = (await admin.get('/cobros/resumen/hoy/mio')).datos;
    const r = (await recepcion.get('/cobros/resumen/hoy/mio')).datos;
    assert.equal(a.aplica_tope, false);
    assert.equal(r.aplica_tope, true);
  });
});
