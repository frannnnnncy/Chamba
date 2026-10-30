// 05 — Caja y Reportes: los totales cuadran y el dinero no se cuenta dos veces
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, crearCliente, crearReserva, redondear, lima } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');

const resumen = async (query = '') => (await admin.get(`/caja/resumen${query}`)).datos;
const totalCaja = async () => redondear((await resumen()).total_general);
const sumaMovimientos = async () => redondear((await admin.get('/caja/movimientos')).datos.reduce((s, m) => s + Number(m.monto), 0));
const totalReportes = async () => redondear((await admin.get('/reportes/ingresos')).datos.total_general);

async function productoVendible() {
  const [p] = await consulta("SELECT id, precio FROM productos WHERE activo = 1 AND stock > 20 ORDER BY id LIMIT 1");
  return { id: p.id, precio: Number(p.precio) };
}

describe('Un pago de reserva se cuenta UNA sola vez', () => {
  it('reservar con S/ 40 pagados suma exactamente S/ 40 a la caja (no 80)', async () => {
    const antes = await totalCaja();
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 40, pagado: 40 });
    assert.equal(r.status, 201);
    assert.equal(redondear((await totalCaja()) - antes), 40);
  });

  it('el check-in rápido también suma una sola vez', async () => {
    const antes = await totalCaja();
    const hab = await habitacionLibre();
    const r = await admin.post('/reservas/recepcion-express', {
      habitacion_id: hab.id, cliente_libre: { comentario: 'Prueba de caja' }, tipo_estancia: 'por_noche', noches: 1, precio_total: 55, metodo_pago: 'efectivo',
    });
    assert.equal(r.status, 201);
    assert.equal(redondear((await totalCaja()) - antes), 55);
  });

  it('cobrar el saldo pendiente suma solo ese saldo', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 60, pagado: 20 });
    const antes = await totalCaja();
    const saldo = await admin.post(`/reservas/${r.datos.id}/cobrar-saldo`, { monto: 40, metodo_pago: 'efectivo' });
    assert.equal(saldo.status, 200, JSON.stringify(saldo.datos));
    assert.equal(redondear((await totalCaja()) - antes), 40);
  });

  it('una reserva ANTIGUA que pagó sin generar cobro también cuenta (no se pierde)', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 30 });
    const antes = await totalCaja();
    await consulta("UPDATE reservas SET monto_pagado = 30, estado_pago = 'pagado', metodo_pago = 'efectivo' WHERE id = ?", [r.datos.id]);
    assert.equal(redondear((await totalCaja()) - antes), 30);
  });

  it('anular el cobro de un pago de reserva lo quita de la caja y NO reaparece por la reserva', async () => {
    const hab = await habitacionLibre();
    const antes = await totalCaja();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 25, pagado: 25 });
    assert.equal(redondear((await totalCaja()) - antes), 25);
    const [cobro] = await consulta("SELECT id FROM cobros WHERE reserva_id = ?", [r.datos.id]);
    assert.equal((await admin.post(`/cobros/${cobro.id}/anular`, { motivo: 'Cobro duplicado por error' })).status, 200);
    assert.equal(redondear((await totalCaja()) - antes), 0);
  });

  it('una reserva cancelada sin cobro no suma dinero', async () => {
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 70, entradaMin: 5 * 1440, salidaMin: 6 * 1440 });
    await consulta("UPDATE reservas SET monto_pagado = 70, metodo_pago = 'efectivo' WHERE id = ?", [r.datos.id]);
    const conPago = await totalCaja();
    await admin.post(`/reservas/${r.datos.id}/cancelar`, { motivo: 'Cancelada' });
    assert.equal(redondear(conPago - (await totalCaja())), 70, 'al cancelarse, su pago histórico deja de contarse');
  });
});

describe('Ventas de tienda en la caja', () => {
  it('una venta cobrada suma su subtotal', async () => {
    const p = await productoVendible();
    const antes = await totalCaja();
    const v = await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 2, metodo_pago: 'efectivo' });
    assert.equal(v.status, 201, JSON.stringify(v.datos));
    assert.equal(redondear((await totalCaja()) - antes), redondear(p.precio * 2));
  });

  it('una venta cargada a la habitación (pendiente) NO cuenta hasta que se cobra', async () => {
    const p = await productoVendible();
    const hab = await habitacionLibre();
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    assert.equal(r.status, 201);
    const antes = await totalCaja();
    const v = await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: 'pendiente', habitacion_id: hab.id });
    assert.equal(v.status, 201, JSON.stringify(v.datos));
    assert.equal((await totalCaja()), antes, 'pendiente no entra a la caja');

    const cuenta = await admin.get(`/productos/ventas/pendientes/${hab.id}`);
    assert.equal(redondear(cuenta.datos.total), redondear(p.precio * 3));

    const liq = await admin.post(`/productos/ventas/pendientes/${hab.id}/liquidar`, { metodo_pago: 'efectivo' });
    assert.equal(liq.status, 200, JSON.stringify(liq.datos));
    assert.equal(redondear((await totalCaja()) - antes), redondear(p.precio * 3));
  });

  it('el ingreso de tienda del panel cuenta solo lo cobrado', async () => {
    const p = await productoVendible();
    const hab = await habitacionLibre();
    await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente() });
    const antes = (await admin.get('/productos/ventas/resumen/hoy')).datos.total_monto;
    await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' });
    await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: hab.id });
    const despues = (await admin.get('/productos/ventas/resumen/hoy')).datos.total_monto;
    assert.equal(redondear(despues - antes), p.precio);
  });
});

describe('Los tres reportes dicen lo mismo', () => {
  before(async () => {
    // algo de movimiento de cada tipo, para que la comparación signifique algo
    const hab = await habitacionLibre();
    await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), precio: 45, pagado: 45 });
    await admin.post('/cobros', { concepto: 'Cobro suelto', monto: 15, metodo_pago: 'efectivo' });
    const p = await productoVendible();
    await admin.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'yape', numero_operacion: '998877' });
  });

  it('Caja (resumen) = suma de los movimientos de Caja', async () => {
    assert.equal(await totalCaja(), await sumaMovimientos());
  });

  it('Caja = Reportes de ingresos', async () => {
    assert.equal(await totalCaja(), await totalReportes());
  });

  it('Reportes por turno + ventas = Caja', async () => {
    const turnos = (await admin.get('/reportes/turnos')).datos;
    const sumaTurnos = redondear(turnos.reduce((s, t) => s + Number(t.total), 0));
    const ventas = redondear((await resumen()).por_tipo.ventas);
    assert.equal(redondear(sumaTurnos + ventas), await totalCaja());
  });

  it('el desglose por método de pago suma el total', async () => {
    const r = await resumen();
    assert.equal(redondear(r.por_metodo.reduce((s, m) => s + m.total, 0)), redondear(r.total_general));
  });

  it('filtrar por fecha: hoy contiene todo lo de las pruebas y mañana está vacío', async () => {
    const hoy = lima().fecha;
    const manana = lima(24 * 60).fecha;
    assert.equal(redondear((await resumen(`?desde=${hoy}&hasta=${hoy}`)).total_general), await totalCaja());
    assert.equal(redondear((await resumen(`?desde=${manana}`)).total_general), 0);
    const rep = (await admin.get(`/reportes/ingresos?desde=${manana}`)).datos;
    assert.equal(redondear(rep.total_general), 0);
  });

  it('solo el admin ve la caja y los reportes de dinero', async () => {
    assert.equal((await como('recepcion').get('/caja/resumen')).status, 403);
    assert.equal((await como('limpieza').get('/caja/movimientos')).status, 403);
  });
});
