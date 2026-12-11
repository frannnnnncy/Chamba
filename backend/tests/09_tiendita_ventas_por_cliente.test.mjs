// 09 — Tiendita: ventas a los tres tipos de cliente
//   · HOSPEDADO  → cargo a la cuenta de la habitación (pendiente) o pago directo
//   · FRECUENTE  → venta directa vinculada al cliente (sin estar hospedado)
//   · LIBRE      → venta directa sin cliente
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, crearCliente, crearReserva, redondear, unico } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const recepcion = como('recepcion');

const crearProducto = async (extra = {}) => {
  const r = await admin.post('/productos', { nombre: `Tiendita ${unico()}`, precio: 4, stock: 50, stock_minimo: 0, ...extra });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return { id: r.datos.id, precio: Number(r.datos.precio) };
};
const stockDe = async (id) => (await consulta('SELECT stock s FROM productos WHERE id = ?', [id]))[0].s;
const venta = (id) => consulta('SELECT * FROM ventas_productos WHERE id = ?', [id]).then((f) => f[0]);
const totalHoy = async () => redondear((await admin.get('/productos/ventas/resumen/hoy')).datos.total_monto);

async function huesped() {
  const hab = await habitacionLibre();
  const clienteId = await crearCliente();
  const r = await crearReserva({ habitacionId: hab.id, clienteId });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return { hab, clienteId, reservaId: r.datos.id };
}

async function frecuente() {
  const id = await crearCliente({ tipo_cliente: 'frecuente' });
  return id;
}

describe('Cliente LIBRE (venta directa sin cliente)', () => {
  for (const metodo of ['efectivo', 'tarjeta']) {
    it(`paga con ${metodo}: queda cobrada, descuenta stock y suma al día`, async () => {
      const p = await crearProducto();
      const antes = await totalHoy();
      const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: metodo });
      assert.equal(r.status, 201, JSON.stringify(r.datos));
      assert.equal(r.datos.subtotal, p.precio * 3);
      const v = await venta(r.datos.id);
      assert.equal(v.pagado, 1);
      assert.equal(v.cliente_id, null);
      assert.equal(v.reserva_id, null);
      assert.equal(await stockDe(p.id), 47);
      assert.equal(redondear((await totalHoy()) - antes), p.precio * 3);
    });
  }

  for (const metodo of ['yape', 'plin', 'transferencia']) {
    it(`${metodo}: exige número de operación y lo guarda`, async () => {
      const p = await crearProducto();
      assert.equal((await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: metodo })).status, 400);
      const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: metodo, numero_operacion: 'OP-778899' });
      assert.equal(r.status, 201, JSON.stringify(r.datos));
      assert.equal((await venta(r.datos.id)).numero_operacion, 'OP-778899');
    });
  }

  it('NO se puede "cargar a cuenta" sin indicar habitación', async () => {
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente' });
    assert.equal(r.status, 400);
    assert.equal(await stockDe(p.id), 50, 'no se descontó stock');
  });

  it('no deja vender más del stock ni cantidades inválidas', async () => {
    const p = await crearProducto({ stock: 2 });
    assert.equal((await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: 'efectivo' })).status, 400);
    for (const cantidad of [0, -1, 1.5, '2']) {
      assert.equal((await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad, metodo_pago: 'efectivo' })).status, 400, `cantidad ${cantidad}`);
    }
    assert.equal(await stockDe(p.id), 2);
  });

  it('un producto que no existe da 404', async () => {
    assert.equal((await recepcion.post('/productos/ventas', { producto_id: 99999999, cantidad: 1, metodo_pago: 'efectivo' })).status, 404);
  });

  it('el precio de la venta es el del catálogo, no uno enviado por el cliente', async () => {
    const p = await crearProducto({ precio: 10 });
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', precio_unitario: 0.01 });
    assert.equal(r.status, 201);
    assert.equal(Number((await venta(r.datos.id)).precio_unitario), 10);
  });

  it('limpieza no puede vender y sin sesión tampoco', async () => {
    const p = await crearProducto();
    assert.equal((await como('limpieza').post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' })).status, 403);
    assert.equal((await como('lavanderia').post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' })).status, 403);
    assert.equal((await como(null).post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' })).status, 401);
  });
});

describe('Cliente FRECUENTE (venta directa vinculada, sin estar hospedado)', () => {
  it('queda ligada al cliente y cobrada', async () => {
    const clienteId = await frecuente();
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 2, metodo_pago: 'efectivo', cliente_id: clienteId });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const v = await venta(r.datos.id);
    assert.equal(v.cliente_id, clienteId);
    assert.equal(v.pagado, 1);
    assert.equal(v.reserva_id, null);
  });

  it('el cliente frecuente paga el mismo precio de catálogo (el descuento de S/ 5 es solo de la estancia)', async () => {
    const clienteId = await frecuente();
    const p = await crearProducto({ precio: 8 });
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', cliente_id: clienteId });
    assert.equal(r.datos.subtotal, 8);
  });

  it('puede pagar con Yape guardando su operación', async () => {
    const clienteId = await frecuente();
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'yape', numero_operacion: 'YP-1', cliente_id: clienteId });
    assert.equal(r.status, 201);
  });

  it('un cliente que no existe se rechaza con error claro (no 500)', async () => {
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', cliente_id: 99999999 });
    assert.ok(r.status === 400 || r.status === 404, `status ${r.status}: ${JSON.stringify(r.datos)}`);
    assert.equal(await stockDe(p.id), 50, 'no se descontó stock de una venta fallida');
  });

  it('varias compras del mismo cliente se acumulan en el historial de ventas del día', async () => {
    const clienteId = await frecuente();
    const p = await crearProducto();
    const antes = await totalHoy();
    for (let i = 0; i < 3; i++) {
      assert.equal((await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', cliente_id: clienteId })).status, 201);
    }
    assert.equal(redondear((await totalHoy()) - antes), p.precio * 3);
    const [{ n }] = await consulta('SELECT COUNT(*) n FROM ventas_productos WHERE cliente_id = ?', [clienteId]);
    assert.equal(n, 3);
  });
});

describe('Cliente HOSPEDADO ahora', () => {
  it('cargo a la cuenta por habitación: queda pendiente y NO suma a la caja', async () => {
    const h = await huesped();
    const p = await crearProducto();
    const antes = await totalHoy();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 2, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const v = await venta(r.datos.id);
    assert.equal(v.pagado, 0);
    assert.equal(v.reserva_id, h.reservaId, 'se liga a la reserva activa de esa habitación');
    assert.equal(await totalHoy(), antes, 'una venta pendiente no es dinero cobrado');
    assert.equal(await stockDe(p.id), 48);
  });

  it('cargo a la cuenta indicando la reserva (como lo hace la pantalla)', async () => {
    const h = await huesped();
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', reserva_id: h.reservaId });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const cuenta = await recepcion.get(`/productos/ventas/pendientes/${h.hab.id}`);
    assert.equal(redondear(cuenta.datos.total), p.precio);
  });

  it('la cuenta de la habitación suma todo lo consumido', async () => {
    const h = await huesped();
    const a = await crearProducto({ precio: 3 });
    const b = await crearProducto({ precio: 7.5 });
    await recepcion.post('/productos/ventas', { producto_id: a.id, cantidad: 2, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    await recepcion.post('/productos/ventas', { producto_id: b.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    const cuenta = await recepcion.get(`/productos/ventas/pendientes/${h.hab.id}`);
    assert.equal(cuenta.datos.items.length, 2);
    assert.equal(redondear(cuenta.datos.total), 13.5);
  });

  it('liquidar la cuenta la cobra de una vez y entra a la caja del día', async () => {
    const h = await huesped();
    const p = await crearProducto({ precio: 5 });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 4, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    const antes = await totalHoy();
    const liq = await recepcion.post(`/productos/ventas/pendientes/${h.hab.id}/liquidar`, { metodo_pago: 'efectivo' });
    assert.equal(liq.status, 200, JSON.stringify(liq.datos));
    assert.equal(liq.datos.ventas_liquidadas, 1);
    assert.equal(redondear((await totalHoy()) - antes), 20);
    assert.equal((await recepcion.get(`/productos/ventas/pendientes/${h.hab.id}`)).datos.items.length, 0);
    assert.equal((await recepcion.post(`/productos/ventas/pendientes/${h.hab.id}/liquidar`, { metodo_pago: 'efectivo' })).datos.ventas_liquidadas, 0, 'no se cobra dos veces');
  });

  it('liquidar con Yape exige el número de operación', async () => {
    const h = await huesped();
    const p = await crearProducto();
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    const r = await recepcion.post(`/productos/ventas/pendientes/${h.hab.id}/liquidar`, { metodo_pago: 'yape' });
    assert.equal(r.status, 400, 'liquidar con Yape sin operación debe rechazarse');
  });

  it('el hospedado también puede pagar al contado vinculando su cliente', async () => {
    const h = await huesped();
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', cliente_id: h.clienteId });
    assert.equal(r.status, 201);
    assert.equal((await venta(r.datos.id)).pagado, 1);
  });

  it('cargar a una habitación SIN huésped se rechaza (si no, la venta queda perdida)', async () => {
    const hab = await habitacionLibre();
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: hab.id });
    assert.equal(r.status, 400, `se aceptó una venta pendiente sin reserva: ${JSON.stringify(r.datos)}`);
    assert.equal(await stockDe(p.id), 50);
  });

  it('cargar a una reserva que no existe se rechaza con error claro (no 500)', async () => {
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', reserva_id: 99999999 });
    assert.ok(r.status === 400 || r.status === 404, `status ${r.status}: ${JSON.stringify(r.datos)}`);
    assert.equal(await stockDe(p.id), 50);
  });

  it('cargar a una reserva ya cerrada (check-out) se rechaza', async () => {
    const h = await huesped();
    await consulta("UPDATE reservas SET estado = 'check_out' WHERE id = ?", [h.reservaId]);
    const p = await crearProducto();
    const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', reserva_id: h.reservaId });
    assert.equal(r.status, 400, `se aceptó un cargo a una reserva cerrada: ${JSON.stringify(r.datos)}`);
  });

  it('el consumo del huésped no se mezcla con el de otra habitación', async () => {
    const h1 = await huesped();
    const h2 = await huesped();
    const p = await crearProducto({ precio: 6 });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: h1.hab.id });
    assert.equal((await recepcion.get(`/productos/ventas/pendientes/${h2.hab.id}`)).datos.items.length, 0);
    await recepcion.post(`/productos/ventas/pendientes/${h2.hab.id}/liquidar`, { metodo_pago: 'efectivo' });
    assert.equal(redondear((await recepcion.get(`/productos/ventas/pendientes/${h1.hab.id}`)).datos.total), 6, 'la cuenta de h1 sigue intacta');
  });

  // Regla acordada con el dueño: el consumo de tienda sin cobrar se cobra en el check-out
  describe('check-out con consumo de tienda sin cobrar', () => {
    async function conConsumo() {
      const h = await huesped();
      const p = await crearProducto({ precio: 9 });
      const r = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 2, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
      return { ...h, ventaId: r.datos.id, total: 18 };
    }
    const estadoReserva = async (id) => (await consulta('SELECT estado FROM reservas WHERE id = ?', [id]))[0].estado;

    it('sin indicar cómo paga, el check-out se detiene y avisa el monto (la reserva sigue activa)', async () => {
      const h = await conConsumo();
      const out = await recepcion.post(`/reservas/${h.reservaId}/check-out`, {});
      assert.equal(out.status, 409, JSON.stringify(out.datos));
      assert.equal(out.datos.details.codigo, 'CONSUMO_PENDIENTE');
      assert.equal(out.datos.details.consumo_pendiente, h.total);
      assert.equal(await estadoReserva(h.reservaId), 'activa');
      assert.equal((await venta(h.ventaId)).pagado, 0);
    });

    it('indicando el método, cobra el consumo y hace el check-out en un solo paso', async () => {
      const h = await conConsumo();
      const antes = await totalHoy();
      const out = await recepcion.post(`/reservas/${h.reservaId}/check-out`, { cobro_consumo: { metodo_pago: 'efectivo' } });
      assert.equal(out.status, 200, JSON.stringify(out.datos));
      assert.equal(out.datos.consumo_cobrado, h.total);
      assert.equal(await estadoReserva(h.reservaId), 'check_out');
      const v = await venta(h.ventaId);
      assert.equal(v.pagado, 1);
      assert.equal(v.metodo_pago, 'efectivo');
      assert.equal(redondear((await totalHoy()) - antes), h.total, 'entra a la caja del día');
    });

    it('con Yape exige el número de operación y, si falta, no cierra la reserva', async () => {
      const h = await conConsumo();
      assert.equal((await recepcion.post(`/reservas/${h.reservaId}/check-out`, { cobro_consumo: { metodo_pago: 'yape' } })).status, 400);
      assert.equal(await estadoReserva(h.reservaId), 'activa');
      const ok = await recepcion.post(`/reservas/${h.reservaId}/check-out`, { cobro_consumo: { metodo_pago: 'yape', numero_operacion: 'YP-555' } });
      assert.equal(ok.status, 200, JSON.stringify(ok.datos));
      assert.equal((await venta(h.ventaId)).numero_operacion, 'YP-555');
    });

    it('si el consumo ya se cobró antes, el check-out no pide nada', async () => {
      const h = await conConsumo();
      await recepcion.post(`/productos/ventas/pendientes/${h.hab.id}/liquidar`, { metodo_pago: 'efectivo' });
      const out = await recepcion.post(`/reservas/${h.reservaId}/check-out`, {});
      assert.equal(out.status, 200, JSON.stringify(out.datos));
      assert.equal(out.datos.consumo_cobrado, 0);
    });

    it('una reserva sin consumo hace check-out como siempre', async () => {
      const h = await huesped();
      assert.equal((await recepcion.post(`/reservas/${h.reservaId}/check-out`, {})).status, 200);
    });

    it('un método de pago inventado se rechaza', async () => {
      const h = await conConsumo();
      assert.equal((await recepcion.post(`/reservas/${h.reservaId}/check-out`, { cobro_consumo: { metodo_pago: 'trueque' } })).status, 400);
      assert.equal(await estadoReserva(h.reservaId), 'activa');
    });
  });
});

describe('Consistencia entre tipos de cliente', () => {
  it('el historial de ventas muestra los tres tipos con su método y habitación', async () => {
    const h = await huesped();
    const c = await frecuente();
    const p = await crearProducto();
    const libre = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' });
    const frec = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo', cliente_id: c });
    const hosp = await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    const lista = (await recepcion.get('/productos/ventas/lista')).datos;
    const porId = (id) => lista.find((v) => v.id === id);
    assert.equal(porId(libre.datos.id).habitacion_numero, null);
    assert.equal(porId(frec.datos.id).metodo_pago, 'efectivo');
    assert.equal(porId(hosp.datos.id).metodo_pago, 'pendiente');
    assert.equal(String(porId(hosp.datos.id).habitacion_numero), String(h.hab.numero));
  });

  it('el stock queda exacto tras una mezcla de ventas de todos los tipos', async () => {
    const h = await huesped();
    const c = await frecuente();
    const p = await crearProducto({ stock: 20 });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 2, metodo_pago: 'efectivo' });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 3, metodo_pago: 'yape', numero_operacion: 'Z1', cliente_id: c });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 4, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    assert.equal(await stockDe(p.id), 11);
  });

  it('ventas simultáneas del último producto: solo una se concreta (no se vende de más)', async () => {
    const p = await crearProducto({ stock: 1 });
    const resultados = await Promise.all(
      Array.from({ length: 6 }, () => recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' }))
    );
    const ok = resultados.filter((r) => r.status === 201).length;
    assert.equal(ok, 1, `se vendieron ${ok} unidades de un producto con stock 1`);
    assert.equal(await stockDe(p.id), 0, 'el stock no puede quedar negativo');
  });

  it('una venta cobrada aparece en la Caja; una pendiente no', async () => {
    const h = await huesped();
    const p = await crearProducto({ precio: 11 });
    const antes = redondear((await admin.get('/caja/resumen')).datos.total_general);
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'efectivo' });
    await recepcion.post('/productos/ventas', { producto_id: p.id, cantidad: 1, metodo_pago: 'pendiente', habitacion_id: h.hab.id });
    assert.equal(redondear(redondear((await admin.get('/caja/resumen')).datos.total_general) - antes), 11);
  });
});
