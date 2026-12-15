// 22 — Agenda del administrador (fechas propias en el calendario), resumen diario por correo
// (pagos + fechas programadas, una sola vez al día) y mensajes claros al duplicar usuario/correo/DNI.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, unico, lima, peticion } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');
const TOKEN = 'clave-de-prueba-para-la-tarea-programada';
const hoy = () => lima().fecha;
const sumarDias = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
const cron = (token) => peticion('GET', '/cron/avisos', { cabeceras: token ? { 'X-Cron-Token': token } : {} });
const limpiar = async () => { await consulta('DELETE FROM agenda_eventos'); await consulta('DELETE FROM avisos_correo_log'); };

describe('Agenda: fechas propias en el calendario (solo administrador)', () => {
  before(limpiar);
  after(limpiar);

  it('crea una fecha, aparece en el calendario de su mes y se puede editar y marcar hecha', async () => {
    const fecha = sumarDias(hoy(), 3);
    const c = await admin.post('/calendario/agenda', { titulo: 'Llega el proveedor de bebidas', fecha, hora: '09:30', nota: 'Pedir factura', avisar_dias: 1 });
    assert.equal(c.status, 201, JSON.stringify(c.datos));
    const lista = await admin.get(`/calendario/eventos?mes=${fecha.slice(0, 7)}`);
    const e = lista.datos.find((x) => x.tipo === 'evento' && x.id === c.datos.id);
    assert.ok(e, 'sale en el calendario');
    assert.deepEqual([e.titulo, e.fecha, e.hora, e.nota, e.avisar_dias, Number(e.resuelto)], ['Llega el proveedor de bebidas', fecha, '09:30', 'Pedir factura', 1, 0]);

    assert.equal((await admin.put(`/calendario/agenda/${c.datos.id}`, { titulo: 'Proveedor de bebidas (confirmado)', hecho: true })).status, 200);
    const e2 = (await admin.get(`/calendario/eventos?mes=${fecha.slice(0, 7)}`)).datos.find((x) => x.id === c.datos.id && x.tipo === 'evento');
    assert.equal(e2.titulo, 'Proveedor de bebidas (confirmado)');
    assert.equal(Number(e2.resuelto), 1);

    assert.equal((await admin.delete(`/calendario/agenda/${c.datos.id}`)).status, 200);
    assert.equal((await admin.delete(`/calendario/agenda/${c.datos.id}`)).status, 404, 'ya no existe');
    assert.equal((await admin.put(`/calendario/agenda/${c.datos.id}`, { titulo: 'x' })).status, 404);
  });

  it('valida título, fecha, hora y días de aviso', async () => {
    const ok = { titulo: 'Reunión', fecha: sumarDias(hoy(), 1) };
    assert.equal((await admin.post('/calendario/agenda', { ...ok, titulo: '   ' })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, titulo: 'x'.repeat(121) })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, fecha: '2026-02-30' })).status, 400, 'el 30 de febrero no existe');
    assert.equal((await admin.post('/calendario/agenda', { ...ok, fecha: '15/12/2026' })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, hora: '25:00' })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, avisar_dias: -1 })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, avisar_dias: 99 })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, avisar_dias: 1.5 })).status, 400);
    assert.equal((await admin.post('/calendario/agenda', { ...ok, hora: null, nota: null, avisar_dias: null })).status, 201, 'hora, nota y aviso son opcionales');
  });

  it('solo el administrador la ve y la usa', async () => {
    const ok = { titulo: 'Reunión', fecha: hoy() };
    for (const rol of [recepcion, limpieza]) {
      assert.equal((await rol.post('/calendario/agenda', ok)).status, 403);
      assert.equal((await rol.get(`/calendario/eventos?mes=${hoy().slice(0, 7)}`)).status, 403);
      assert.equal((await rol.post('/calendario/avisos/enviar', {})).status, 403);
    }
    assert.equal((await como(null).post('/calendario/agenda', ok)).status, 401);
  });
});

describe('Resumen diario por correo (pagos + fechas del administrador)', () => {
  before(limpiar);
  after(async () => { await limpiar(); await consulta("DELETE FROM pagos_recurrentes_registro WHERE pago_id IN (SELECT id FROM pagos_recurrentes WHERE nombre LIKE 'ZZ-prueba %')"); await consulta("DELETE FROM pagos_recurrentes WHERE nombre LIKE 'ZZ-prueba %'"); });

  const resumen = async () => (await admin.post('/calendario/avisos/enviar', {})).datos;

  it('el estado dice a quién le llegan los avisos sin mostrar la dirección completa', async () => {
    const r = await admin.get('/calendario/avisos/estado');
    assert.equal(r.status, 200);
    assert.equal(r.datos.correo_configurado, true);
    assert.ok(r.datos.destinos.length >= 1);
    assert.ok(r.datos.destinos.every((d) => d.includes('*')), 'direcciones ocultas');
  });

  it('solo cuentan las fechas con aviso, que no estén hechas y dentro de su ventana', async () => {
    const base = await resumen();
    const mk = (extra) => admin.post('/calendario/agenda', { titulo: `Fecha ${unico()}`, ...extra });
    await mk({ fecha: hoy(), avisar_dias: 0 });                       // hoy: cuenta
    await mk({ fecha: sumarDias(hoy(), 2), avisar_dias: 3 });         // dentro de 2 días, avisa desde 3: cuenta
    await mk({ fecha: sumarDias(hoy(), 5), avisar_dias: 3 });         // todavía falta mucho: no
    await mk({ fecha: hoy(), avisar_dias: null });                    // sin aviso por correo: no
    await mk({ fecha: sumarDias(hoy(), -1), avisar_dias: 3 });        // ya pasó: no
    const hecha = await mk({ fecha: hoy(), avisar_dias: 0 });
    await admin.put(`/calendario/agenda/${hecha.datos.id}`, { hecho: true }); // hecha: no
    const r = await resumen();
    assert.equal(r.eventos - base.eventos, 2);
    assert.equal(r.enviado, true);
  });

  it('un pago pendiente que vence pronto entra; al pagarlo sale', async () => {
    const antes = (await resumen()).pagos;
    const dia = Number(hoy().slice(8, 10));
    const p = await admin.post('/compras-insumos/pagos', { nombre: `ZZ-prueba ${unico()}`, dia_del_mes: dia, monto_estimado: 50, dias_antelacion_alerta: 3 });
    assert.equal(p.status, 201, JSON.stringify(p.datos));
    assert.equal((await resumen()).pagos, antes + 1);
    assert.equal((await admin.post('/compras-insumos/pagos/registrar', { pago_id: p.datos.id, monto_pagado: 50 })).status, 201);
    assert.equal((await resumen()).pagos, antes, 'ya pagado este mes: no se avisa');
  });

  it('la tarea programada: exige la clave y manda el resumen UNA sola vez al día', async () => {
    await limpiar();
    await admin.post('/calendario/agenda', { titulo: `Proveedor ${unico()}`, fecha: hoy(), avisar_dias: 0 });
    assert.equal((await cron(null)).status, 401);
    assert.equal((await cron('clave-equivocada-pero-larga-1234')).status, 401);
    const uno = await cron(TOKEN);
    assert.equal(uno.status, 200, JSON.stringify(uno.datos));
    assert.equal(uno.datos.enviado, true);
    const dos = await cron(TOKEN);
    assert.equal(dos.datos.enviado, false);
    assert.equal(dos.datos.motivo, 'ya_enviado');
    assert.equal(Number((await consulta('SELECT COUNT(*) n FROM avisos_correo_log WHERE fecha = ?', [hoy()]))[0].n), 1);
    // La clave nunca viaja en la dirección: por la URL no se acepta
    assert.equal((await peticion('GET', `/cron/avisos?token=${TOKEN}`, {})).status, 401);
  });

  it('si no hay nada que avisar no se manda correo; el botón manda uno de prueba', async () => {
    await limpiar();
    await consulta("UPDATE pagos_recurrentes SET activo = 0 WHERE nombre LIKE 'ZZ-prueba %'");
    const base = await cron(TOKEN);
    if (base.datos.pagos === 0) {
      assert.equal(base.datos.enviado, false);
      assert.equal(base.datos.motivo, 'nada_que_avisar');
      assert.equal(Number((await consulta('SELECT COUNT(*) n FROM avisos_correo_log'))[0].n), 0, 'no gasta el día');
      assert.equal((await admin.post('/calendario/avisos/enviar', {})).datos.enviado, true, 'el botón de prueba siempre envía');
    }
  });
});

describe('Cuentas: mensajes claros cuando algo ya existe', () => {
  const nuevo = (extra = {}) => ({ username: `emp_${unico()}`, password: 'Clave-Inicial-1', nombres: 'Marta', apellidos: 'Quispe', rol: 'limpieza', turno: 'mañana', ...extra });

  it('dice si lo repetido es el usuario, el correo o el DNI', async () => {
    const correo = `dup_${unico()}@prueba.invalid`;
    const dni = String(Math.floor(10_000_000 + Math.random() * 89_999_999));
    const primero = nuevo({ email: correo, dni });
    assert.equal((await admin.post('/personal', primero)).status, 201);

    const porUsuario = await admin.post('/personal', { ...nuevo(), username: primero.username });
    assert.equal(porUsuario.status, 409);
    assert.match(porUsuario.datos.error, /usuario/i);

    const porCorreo = await admin.post('/personal', nuevo({ email: correo }));
    assert.equal(porCorreo.status, 409);
    assert.match(porCorreo.datos.error, /correo/i);
    assert.ok(!porCorreo.datos.error.includes(correo), 'no repite el correo');

    const porDni = await admin.post('/personal', nuevo({ dni }));
    assert.equal(porDni.status, 409);
    assert.match(porDni.datos.error, /DNI/);
  });
});
