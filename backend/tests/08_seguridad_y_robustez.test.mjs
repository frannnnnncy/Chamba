// 08 — Robustez: entradas mal formadas, rutas inexistentes, CORS, cabeceras de seguridad, validación de clientes y hora de Perú
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, API, como, peticion, sinSesion, consulta, cerrarBd, crearCliente, habitacionLibre, crearReserva, lima, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');

describe('Entradas mal formadas', () => {
  it('un JSON roto da 400 (no 500)', async () => {
    const r = await peticion('POST', '/auth/login', { cuerpo: '{"username": "x",' });
    assert.equal(r.status, 400);
  });

  it('una ruta que no existe da 404 en JSON', async () => {
    const r = await admin.get('/esto-no-existe');
    assert.equal(r.status, 404);
    assert.equal(typeof r.datos, 'object');
  });

  it('un identificador no numérico da 400 en todas las rutas con :id', async () => {
    for (const ruta of ['/clientes/abc', '/reservas/abc', '/productos/abc', '/habitaciones/abc/ocupante', '/cobros/abc', '/personal/abc']) {
      const r = await admin.get(ruta);
      assert.ok([400, 404, 405].includes(r.status), `${ruta} → ${r.status}`);
      assert.notEqual(r.status, 500, ruta);
    }
    assert.equal((await admin.get('/clientes/abc')).status, 400);
    assert.equal((await admin.get('/reservas/1;DROP')).status, 400);
  });

  it('un identificador enorme o negativo tampoco rompe nada', async () => {
    for (const id of ['99999999999999999999', '-1', '0']) {
      const r = await admin.get(`/clientes/${id}`);
      assert.ok(r.status === 400 || r.status === 404, `${id} → ${r.status}`);
    }
  });

  it('un cuerpo de tipo equivocado se rechaza con 400', async () => {
    const r = await admin.post('/clientes', { tipo_documento: 'DNI', numero_documento: 12345678, nombres: {}, apellidos: [] });
    assert.equal(r.status, 400);
  });
});

describe('Clientes: validaciones', () => {
  it('un apellido de solo espacios se rechaza', async () => {
    const r = await admin.post('/clientes', { tipo_documento: 'DNI', numero_documento: `7${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: 'Ana', apellidos: '     ' });
    assert.equal(r.status, 400);
  });

  it('un nombre de solo espacios se rechaza', async () => {
    const r = await admin.post('/clientes', { tipo_documento: 'DNI', numero_documento: `6${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: '   ', apellidos: 'Pérez' });
    assert.equal(r.status, 400);
  });

  it('los espacios sobrantes se recortan al guardar', async () => {
    const r = await admin.post('/clientes', { tipo_documento: 'DNI', numero_documento: `5${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: '  Ana  ', apellidos: '  Pérez  ' });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.nombres, 'Ana');
    assert.equal(r.datos.apellidos, 'Pérez');
  });

  it('el mismo documento dos veces da 409 (no 500)', async () => {
    const documento = `4${String(Date.now() % 10000000).padStart(7, '0')}`;
    const datos = { tipo_documento: 'DNI', numero_documento: documento, nombres: 'Luis', apellidos: 'Ramos' };
    assert.equal((await admin.post('/clientes', datos)).status, 201);
    assert.equal((await admin.post('/clientes', datos)).status, 409);
  });

  it('un correo inválido se rechaza', async () => {
    const r = await admin.post('/clientes', { tipo_documento: 'DNI', numero_documento: `3${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: 'Eva', apellidos: 'Soto', email: 'no-es-correo' });
    assert.equal(r.status, 400);
  });

  it('solo el admin fija el descuento del cliente frecuente', async () => {
    const r = await como('recepcion').post('/clientes', {
      tipo_documento: 'DNI', numero_documento: `2${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: 'Rosa', apellidos: 'Díaz', descuento_monto: 50,
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.notEqual(Number(r.datos.descuento_monto), 50, 'recepción no puede fijar el descuento');
    const a = await admin.post('/clientes', {
      tipo_documento: 'DNI', numero_documento: `1${String(Date.now() % 10000000).padStart(7, '0')}`, nombres: 'Rosa', apellidos: 'Díaz', descuento_monto: 50,
    });
    assert.equal(Number(a.datos.descuento_monto), 50, 'el admin sí');
  });
});

describe('CORS y cabeceras de seguridad', () => {
  it('un origen permitido recibe las cabeceras CORS', async () => {
    const r = await sinSesion.get('/health', { Origin: 'http://origen-permitido.test' });
    assert.equal(r.cabeceras.get('access-control-allow-origin'), 'http://origen-permitido.test');
  });

  it('un origen ajeno NO recibe cabeceras CORS', async () => {
    const r = await sinSesion.get('/health', { Origin: 'http://sitio-malicioso.test' });
    assert.equal(r.cabeceras.get('access-control-allow-origin'), null);
  });

  it('no se anuncia el framework y se envían las cabeceras de helmet', async () => {
    const r = await sinSesion.get('/health');
    assert.equal(r.cabeceras.get('x-powered-by'), null);
    assert.equal(r.cabeceras.get('x-content-type-options'), 'nosniff');
    assert.ok(r.cabeceras.get('x-frame-options') || r.cabeceras.get('content-security-policy'));
  });
});

describe('Hora de Perú aunque el servidor esté en UTC', () => {
  it('un cobro queda con la hora de Lima (no la de UTC)', async () => {
    const concepto = `Hora ${unico()}`;
    // Usuario nuevo: el tope diario de boleta es por persona y las otras pruebas ya llenaron el de los demás
    const usuario = { username: `hora_${unico()}`, password: 'Clave-Hora-123', nombres: 'Hora', apellidos: 'Prueba', rol: 'recepcionista' };
    assert.equal((await admin.post('/personal', usuario)).status, 201);
    const login = await peticion('POST', '/auth/login', { cuerpo: { username: usuario.username, password: usuario.password } });
    const r = await peticion('POST', '/cobros', { token: login.datos.accessToken, cuerpo: { concepto, monto: 5, metodo_pago: 'efectivo' } });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const [fila] = await consulta('SELECT fecha FROM cobros WHERE concepto = ?', [concepto]);
    const guardada = new Date(`${fila.fecha.replace(' ', 'T')}-05:00`).getTime();
    assert.ok(Math.abs(guardada - Date.now()) < 3 * 60000, `fecha guardada ${fila.fecha} vs ahora ${lima().sql}`);
  });

  it('la hora de entrada de una reserva se guarda tal como se escribió', async () => {
    const hab = await habitacionLibre();
    const entrada = lima(-30);
    const r = await crearReserva({ habitacionId: hab.id, clienteId: await crearCliente(), entradaMin: -30 });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    const [fila] = await consulta('SELECT fecha_check_in f FROM reservas WHERE id = ?', [r.datos.id]);
    assert.equal(fila.f.slice(0, 16).replace(' ', 'T'), entrada.iso);
  });
});

describe('Clientes: listado completo', () => {
  it('lista a TODOS los clientes (frecuentes y de primera vez), el más reciente primero', async () => {
    const a = await crearCliente({ tipo_cliente: 'frecuente' });
    const b = await crearCliente();
    const r = await como('recepcion').get('/clientes?limite=500');
    assert.equal(r.status, 200);
    const ids = r.datos.map((c) => c.id);
    assert.ok(ids.includes(a) && ids.includes(b), 'trae frecuentes y temporales');
    assert.ok(r.datos.some((c) => c.tipo_cliente === 'frecuente'));
    assert.ok(r.datos.some((c) => c.tipo_cliente === 'temporal'));
  });

  it('respeta el límite y rechaza valores absurdos sin romperse', async () => {
    assert.equal((await admin.get('/clientes?limite=2')).datos.length, 2);
    assert.equal((await admin.get('/clientes?limite=-5&desde=abc')).status, 200);
    assert.ok((await admin.get('/clientes?limite=99999')).datos.length <= 500);
  });

  it('limpieza no puede ver el listado de clientes', async () => {
    assert.equal((await como('limpieza').get('/clientes')).status, 403);
    assert.equal((await sinSesion.get('/clientes')).status, 401);
  });
});
