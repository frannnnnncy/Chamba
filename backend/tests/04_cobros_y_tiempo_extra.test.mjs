// 04 — Cobros, tope diario de boleta, anulaciones y cobro de tiempo extra
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, crearCliente, crearReserva, sinSesion, peticion, unico, redondear } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const recepcion = como('recepcion');

/** Una recepcionista nueva (su tope diario de S/ 250 empieza en cero) */
async function nuevaRecepcion() {
  const usuario = `recep_${unico()}`;
  await consulta('INSERT INTO usuarios (username, password_hash, nombres, apellidos, rol, activo) VALUES (?, ?, ?, ?, ?, 1)', [usuario, bcrypt.hashSync('Nueva-Test-123', 4), 'Nueva', 'Prueba', 'recepcionista']);
  const login = await sinSesion.post('/auth/login', { username: usuario, password: 'Nueva-Test-123' });
  const token = login.datos.accessToken;
  const id = Number((await consulta('SELECT id FROM usuarios WHERE username = ?', [usuario]))[0].id);
  return {
    id,
    get: (ruta) => peticion('GET', ruta, { token }),
    post: (ruta, cuerpo = {}) => peticion('POST', ruta, { token, cuerpo }),
  };
}

/** Un huésped que se pasó `pasadoMin` minutos de su hora de salida */
async function huespedPasado(pasadoMin, tipoHab = 'tv_cable') {
  const hab = await habitacionLibre(tipoHab);
  const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -(pasadoMin + 24 * 60), salidaMin: -pasadoMin });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return { reservaId: r.datos.id, hab };
}
const minutosDesde = async (antes, reservaId) =>
  Number((await consulta('SELECT TIMESTAMPDIFF(MINUTE, ?, fecha_check_out) d FROM reservas WHERE id = ?', [antes, reservaId]))[0].d);
const checkOut = async (reservaId) => (await consulta('SELECT fecha_check_out f FROM reservas WHERE id = ?', [reservaId]))[0].f;

describe('Cobros directos', () => {
  it('registra un cobro con su código correlativo (disparador de la base)', async () => {
    const r = await recepcion.post('/cobros', { concepto: 'Prueba de cobro', monto: 12.5, metodo_pago: 'efectivo' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.match(r.datos.codigo, /^COB-\d{4}-\d+$/);
    assert.equal(Number(r.datos.monto), 12.5);
  });

  it('Yape, Plin y transferencia exigen el número de operación', async () => {
    const r = await recepcion.post('/cobros', { concepto: 'Sin número', monto: 10, metodo_pago: 'yape' });
    assert.equal(r.status, 400);
    const ok = await recepcion.post('/cobros', { concepto: 'Con número', monto: 10, metodo_pago: 'yape', numero_operacion: '123456' });
    assert.equal(ok.status, 201);
  });

  it('rechaza montos en cero o negativos', async () => {
    assert.equal((await recepcion.post('/cobros', { concepto: 'Cero', monto: 0, metodo_pago: 'efectivo' })).status, 400);
    assert.equal((await recepcion.post('/cobros', { concepto: 'Negativo', monto: -5, metodo_pago: 'efectivo' })).status, 400);
  });

  it('el resumen "mío" cuenta solo lo que cobró esa persona', async () => {
    const antes = (await recepcion.get('/cobros/resumen/hoy/mio')).datos;
    await recepcion.post('/cobros', { concepto: 'Para el resumen', monto: 7, metodo_pago: 'efectivo' });
    const despues = (await recepcion.get('/cobros/resumen/hoy/mio')).datos;
    assert.equal(redondear(despues.total_hoy - antes.total_hoy), 7);
    assert.equal(despues.num_cobros - antes.num_cobros, 1);
  });

  it('anular un cobro lo saca del ingreso del día; anularlo otra vez da error', async () => {
    const c = await admin.post('/cobros', { concepto: 'Para anular', monto: 20, metodo_pago: 'efectivo' });
    const antes = (await admin.get('/cobros/resumen/hoy')).datos.total.total_monto;
    assert.equal((await admin.post(`/cobros/${c.datos.id}/anular`, { motivo: 'Error de digitación' })).status, 200);
    const despues = (await admin.get('/cobros/resumen/hoy')).datos.total.total_monto;
    assert.equal(redondear(antes - despues), 20);
    assert.equal((await admin.post(`/cobros/${c.datos.id}/anular`, { motivo: 'Otra vez' })).status, 400);
  });

  it('anular exige un motivo', async () => {
    const c = await admin.post('/cobros', { concepto: 'Sin motivo', monto: 3, metodo_pago: 'efectivo' });
    assert.equal((await admin.post(`/cobros/${c.datos.id}/anular`, {})).status, 400);
  });
});

describe('Tope diario de boleta (S/ 250 por recepcionista)', () => {
  it('bloquea el cobro que haría pasar el tope y explica cuánto queda', async () => {
    const nueva = await nuevaRecepcion();
    const cobrar = (monto) => nueva.post('/cobros', { concepto: 'Tope', monto, metodo_pago: 'efectivo' });
    assert.equal((await cobrar(120)).status, 201);
    assert.equal((await cobrar(120)).status, 201);
    const pasado = await cobrar(20);
    assert.equal(pasado.status, 400);
    assert.match(pasado.datos.error, /tope diario/i);
    assert.match(pasado.datos.error, /10\.00/, 'dice cuánto queda disponible');
    assert.equal((await cobrar(10)).status, 201, 'lo que sí cabe se puede cobrar');
  });
});

describe('Tiempo extra: opciones y cálculo', () => {
  it('se pasó 100 minutos → 2 horas, se sugiere cobrar por horas', async () => {
    const { reservaId } = await huespedPasado(100);
    const o = (await admin.get(`/cobros-hora-extra/opciones?reserva_id=${reservaId}`)).datos;
    assert.equal(o.horas_pasadas, 2);
    assert.equal(o.recomendada, 'horas');
    assert.equal(o.tarifas_horas.length, 3);
    assert.equal(o.precio_dia_entero, 35);
  });

  it('se pasó más de un día → se sugiere cobrar los días: N días × precio de la habitación', async () => {
    const { reservaId } = await huespedPasado(5000); // 3 días y 11 horas
    const o = (await admin.get(`/cobros-hora-extra/opciones?reserva_id=${reservaId}`)).datos;
    assert.equal(o.dias_pasados, 4, 'un día incompleto cuenta como día entero');
    assert.equal(o.total_dias_sugerido, 140);
    assert.equal(o.recomendada, 'dia_entero');
  });

  it('una reserva que no existe → 404 y un id inválido → 400', async () => {
    assert.equal((await admin.get('/cobros-hora-extra/opciones?reserva_id=99999')).status, 404);
    assert.equal((await admin.get('/cobros-hora-extra/opciones?reserva_id=abc')).status, 400);
  });
});

describe('Tiempo extra: registrar el cobro', () => {
  let recepcion;
  before(async () => { recepcion = await nuevaRecepcion(); });

  it('por horas: usa la tarifa de la habitación, entra a "cobros" y corre la hora de salida', async () => {
    const { reservaId, hab } = await huespedPasado(100);
    const antes = await checkOut(reservaId);
    const r = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 2, cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.monto, 10, 'tv_cable: 2 horas = S/ 10');
    const [cobro] = await consulta("SELECT monto, tipo_cobro, habitacion_id FROM cobros WHERE reserva_id = ? AND tipo_cobro = 'servicio_extra'", [reservaId]);
    assert.equal(Number(cobro.monto), 10);
    assert.equal(cobro.habitacion_id, hab.id);
    assert.equal(await minutosDesde(antes, reservaId), 120);
    const [reg] = await consulta('SELECT modalidad, horas_extra, cobrado FROM cobros_hora_extra WHERE reserva_id = ?', [reservaId]);
    assert.deepEqual({ ...reg }, { modalidad: 'horas', horas_extra: 2, cobrado: 1 });
  });

  it('el monto lo define el servidor: no se puede cobrar menos mandando otro monto', async () => {
    const { reservaId } = await huespedPasado(100);
    const r = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 2, monto: 1, cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(r.datos.monto, 10);
  });

  it('por días: cobra N × precio, corre la salida N días y el aviso de "pasada de hora" se apaga', async () => {
    const { reservaId } = await huespedPasado(5000);
    const antes = await checkOut(reservaId);
    const r = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'dia_entero', cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.monto, 140);
    assert.equal(await minutosDesde(antes, reservaId), 4 * 1440);
    const lista = (await admin.get('/reservas/pasadas-de-hora')).datos;
    assert.equal(lista.some((x) => x.id === reservaId), false);
    const [reg] = await consulta('SELECT dias FROM cobros_hora_extra WHERE reserva_id = ?', [reservaId]);
    assert.equal(reg.dias, 4);
  });

  it('se puede elegir cuántos días cobrar', async () => {
    const { reservaId } = await huespedPasado(5000);
    const r = await admin.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'dia_entero', dias: 2, cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(r.datos.monto, 70);
  });

  it('monto manual: exige justificación y cobra exactamente lo escrito', async () => {
    const { reservaId } = await huespedPasado(100);
    const sin = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'manual', monto: 12, cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(sin.status, 400);
    const con = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'manual', monto: 12, cobrado: true, metodo_pago: 'efectivo', justificacion: 'Acordado con el cliente' });
    assert.equal(con.status, 201);
    assert.equal(con.datos.monto, 12);
  });

  it('perdonar el cobro: exige motivo, no genera cobro y aun así corre la salida', async () => {
    const { reservaId } = await huespedPasado(100);
    const antes = await checkOut(reservaId);
    const sin = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 2, cobrado: false });
    assert.equal(sin.status, 400);
    const con = await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 2, cobrado: false, justificacion: 'Salió a los 10 minutos' });
    assert.equal(con.status, 201);
    assert.equal(con.datos.cobro_id, null);
    assert.equal((await consulta("SELECT COUNT(*) n FROM cobros WHERE reserva_id = ? AND tipo_cobro = 'servicio_extra'", [reservaId]))[0].n, 0);
    assert.equal(await minutosDesde(antes, reservaId), 120);
  });

  it('validaciones: horas sin tarifa, Yape sin operación, reserva ya cerrada', async () => {
    const { reservaId } = await huespedPasado(100);
    assert.equal((await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 9, cobrado: true, metodo_pago: 'efectivo' })).status, 400);
    assert.equal((await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 1, cobrado: true, metodo_pago: 'yape' })).status, 400);
    await admin.post(`/reservas/${reservaId}/check-out`, {});
    assert.equal((await recepcion.post('/cobros-hora-extra', { reserva_id: reservaId, modalidad: 'horas', horas_extra: 1, cobrado: true, metodo_pago: 'efectivo' })).status, 400);
  });

  it('el tope diario aplica a recepción pero el admin puede cobrar varios días de una vez', async () => {
    const a = await huespedPasado(5000, 'doble_privada'); // 4 días × S/ 70 = S/ 280 (> S/ 250)
    const porRecepcion = await recepcion.post('/cobros-hora-extra', { reserva_id: a.reservaId, modalidad: 'dia_entero', cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(porRecepcion.status, 400);
    assert.match(porRecepcion.datos.error, /tope/i);
    const porAdmin = await admin.post('/cobros-hora-extra', { reserva_id: a.reservaId, modalidad: 'dia_entero', cobrado: true, metodo_pago: 'efectivo' });
    assert.equal(porAdmin.status, 201);
    assert.equal(porAdmin.datos.monto, 280);
  });
});

describe('Extensiones de estadía (modal de habitación ocupada)', () => {
  let recepcion;
  before(async () => { recepcion = await nuevaRecepcion(); });

  it('extender horas: cobra, suma las horas y corre la salida', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), tipo: 'por_horas', entradaMin: -60, salidaMin: 120 });
    const antes = await checkOut(r.datos.id);
    const e = await recepcion.post(`/reservas/${r.datos.id}/extension-horas`, { horas_extra: 2, monto: 10, metodo_pago: 'efectivo' });
    assert.equal(e.status, 201, JSON.stringify(e.datos));
    assert.equal(await minutosDesde(antes, r.datos.id), 120);
    assert.equal(Number((await consulta("SELECT monto FROM cobros WHERE reserva_id = ? AND tipo_cobro = 'servicio_extra'", [r.datos.id]))[0].monto), 10);
  });

  it('extender noches: corre la salida y suma las noches', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const antes = await checkOut(r.datos.id);
    const e = await recepcion.post(`/reservas/${r.datos.id}/extension-noches`, { noches_extra: 2, monto: 70, metodo_pago: 'efectivo' });
    assert.equal(e.status, 201);
    assert.equal(await minutosDesde(antes, r.datos.id), 2 * 1440);
    assert.equal((await consulta('SELECT noches n FROM reservas WHERE id = ?', [r.datos.id]))[0].n, 3);
  });

  it('convertir una estadía por horas en noche completa', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), tipo: 'por_horas', entradaMin: -60, salidaMin: 120 });
    const e = await recepcion.post(`/reservas/${r.datos.id}/convertir-a-noche`, { monto: 30, metodo_pago: 'efectivo' });
    assert.equal(e.status, 201);
    const [f] = await consulta('SELECT tipo_estancia t, noches n FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(f.t, 'por_noche');
    assert.equal(f.n, 1);
  });

  it('una extensión con monto cero o con Yape sin operación se rechaza', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    assert.equal((await recepcion.post(`/reservas/${r.datos.id}/extension-noches`, { noches_extra: 1, monto: 0, metodo_pago: 'efectivo' })).status, 400);
    assert.equal((await recepcion.post(`/reservas/${r.datos.id}/extension-noches`, { noches_extra: 1, monto: 35, metodo_pago: 'yape' })).status, 400);
  });
});

describe('Tope diario de cobros: bloquea a recepción, avisa al admin', () => {
  const alertaTope = async (usuarioId) =>
    (await consulta("SELECT * FROM notificaciones_sistema WHERE entidad_tabla = 'tope_cobros' AND entidad_id = ?", [usuarioId]))[0];

  it('el admin cobra sin límite pero VE la alerta al acercarse a S/ 250', async () => {
    const admin = como('admin');
    let vioAlerta = false;
    for (let i = 0; i < 3; i++) {
      const r = await admin.post('/cobros', { concepto: 'Cobro grande del admin', monto: 200, metodo_pago: 'efectivo' });
      assert.equal(r.status, 201, JSON.stringify(r.datos));
      assert.equal(r.datos.aplica_tope, false, 'al admin no se le bloquea');
      if (r.datos.acumulado_dia >= 225) {
        assert.equal(r.datos.alerta_tope, true, 'el admin recibe la alerta aunque no se bloquee');
        vioAlerta = true;
      }
    }
    assert.ok(vioAlerta);
    const resumen = await admin.get('/cobros/resumen/hoy/mio');
    assert.equal(resumen.datos.alerta, true);
    assert.equal(resumen.datos.aplica_tope, false);
  });

  it('la recepcionista que llega al 90% recibe la alerta y el admin queda notificado', async () => {
    const nueva = await nuevaRecepcion();
    const primero = await nueva.post('/cobros', { concepto: 'Recepción', monto: 100, metodo_pago: 'efectivo' });
    assert.equal(primero.status, 201);
    assert.equal(primero.datos.alerta_tope, false);
    assert.equal(primero.datos.aplica_tope, true);
    assert.equal(await alertaTope(nueva.id), undefined, 'todavía lejos del tope: no hay aviso');

    const segundo = await nueva.post('/cobros', { concepto: 'Recepción', monto: 130, metodo_pago: 'efectivo' }); // 230 ≥ 225
    assert.equal(segundo.status, 201);
    assert.equal(segundo.datos.alerta_tope, true);
    const aviso = await alertaTope(nueva.id);
    assert.ok(aviso, 'se creó la notificación para el admin');
    assert.equal(aviso.prioridad, 'advertencia');
    assert.match(aviso.mensaje, /230.00/);

    const lista = await como('admin').get('/notificaciones');
    assert.ok(lista.datos.some((n) => n.id === aviso.id), 'el admin la ve en su centro de notificaciones');
  });

  it('el cobro que pasa el tope se bloquea y queda un aviso crítico para el admin', async () => {
    const nueva = await nuevaRecepcion();
    assert.equal((await nueva.post('/cobros', { concepto: 'Recepción', monto: 240, metodo_pago: 'efectivo' })).status, 201);
    const pasada = await nueva.post('/cobros', { concepto: 'Recepción', monto: 30, metodo_pago: 'efectivo' });
    assert.equal(pasada.status, 400);
    assert.match(pasada.datos.error, /tope diario/);
    const aviso = await alertaTope(nueva.id);
    assert.equal(aviso.prioridad, 'critica');
    assert.match(aviso.titulo, /se bloque/i);
    assert.match(aviso.mensaje, /30.00/);
  });
});
