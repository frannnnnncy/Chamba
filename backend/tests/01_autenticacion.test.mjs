// 01 — Autenticación, sesión renovable y permisos por rol
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, sinSesion, peticion, USUARIOS, consulta, unico, cerrarBd } from './helpers.mjs';

after(cerrarBd);

describe('Inicio de sesión', () => {
  it('admin entra y recibe token de acceso, token de renovación y su rol', async () => {
    const r = await sinSesion.post('/auth/login', { username: USUARIOS.admin.username, password: USUARIOS.admin.password });
    assert.equal(r.status, 200);
    assert.ok(r.datos.accessToken && r.datos.refreshToken);
    assert.equal(r.datos.user.rol, 'admin');
    assert.equal(r.datos.user.password_hash, undefined, 'nunca debe devolver el hash de la contraseña');
  });

  it('contraseña incorrecta → 401', async () => {
    const r = await sinSesion.post('/auth/login', { username: USUARIOS.admin.username, password: 'incorrecta' });
    assert.equal(r.status, 401);
  });

  it('usuario inexistente → 401 (mismo mensaje: no revela qué usuarios existen)', async () => {
    const a = await sinSesion.post('/auth/login', { username: 'no_existe', password: 'x' });
    const b = await sinSesion.post('/auth/login', { username: USUARIOS.admin.username, password: 'x' });
    assert.equal(a.status, 401);
    assert.equal(a.datos.error, b.datos.error);
  });

  it('un usuario desactivado no puede entrar', async () => {
    await consulta("UPDATE usuarios SET activo = 0 WHERE username = ?", [USUARIOS.lavanderia.username]);
    const r = await sinSesion.post('/auth/login', { username: USUARIOS.lavanderia.username, password: USUARIOS.lavanderia.password });
    await consulta("UPDATE usuarios SET activo = 1 WHERE username = ?", [USUARIOS.lavanderia.username]);
    assert.equal(r.status, 401);
  });

  it('/auth/me devuelve al usuario de la sesión', async () => {
    const r = await como('recepcion').get('/auth/me');
    assert.equal(r.status, 200);
    assert.equal(JSON.stringify(r.datos).includes(USUARIOS.recepcion.username), true);
  });
});

describe('Sesión renovable', () => {
  it('con el token de renovación se obtiene una sesión nueva', async () => {
    const login = await sinSesion.post('/auth/login', { username: USUARIOS.recepcion.username, password: USUARIOS.recepcion.password });
    const r = await sinSesion.post('/auth/refresh', { refreshToken: login.datos.refreshToken });
    assert.equal(r.status, 200);
    assert.ok(r.datos.accessToken);
    const me = await peticion('GET', '/auth/me', { token: r.datos.accessToken });
    assert.equal(me.status, 200);
  });

  it('un token de renovación inventado → 401', async () => {
    const r = await sinSesion.post('/auth/refresh', { refreshToken: 'inventado' });
    assert.equal(r.status, 401);
  });

  it('un token de acceso no sirve como token de renovación', async () => {
    const login = await sinSesion.post('/auth/login', { username: USUARIOS.recepcion.username, password: USUARIOS.recepcion.password });
    const r = await sinSesion.post('/auth/refresh', { refreshToken: login.datos.accessToken });
    assert.equal(r.status, 401);
  });
});

describe('Protección de rutas', () => {
  it('sin token → 401', async () => {
    assert.equal((await sinSesion.get('/habitaciones')).status, 401);
  });

  it('con un token falso → 401', async () => {
    const r = await peticion('GET', '/habitaciones', { token: 'token.falso.aqui' });
    assert.equal(r.status, 401);
  });
});

describe('Permisos por rol (la API los exige, no solo la pantalla)', () => {
  const casos = [
    ['recepcion', 'get', '/presupuesto/categorias', 'recepción no ve el presupuesto'],
    ['limpieza', 'get', '/presupuesto/categorias', 'limpieza no ve el presupuesto'],
    ['recepcion', 'get', '/compras-insumos/pagos', 'recepción no ve pagos recurrentes'],
    ['limpieza', 'get', '/almacen/stock', 'limpieza no ve el almacén'],
    ['limpieza', 'get', '/caja/resumen', 'limpieza no ve la caja'],
    ['recepcion', 'get', '/caja/resumen', 'recepción no ve la caja'],
    ['recepcion', 'get', '/personal/turnos', 'recepción no gestiona personal'],
    ['recepcion', 'get', '/comunicados', 'recepción no administra comunicados'],
    ['limpieza', 'post', '/cobros', 'limpieza no cobra'],
    ['recepcion', 'post', '/lavanderia-checklist/marcar', 'recepción no edita la lavandería'],
    ['limpieza', 'post', '/recepcion/checklist/marcar', 'limpieza no marca el checklist de recepción'],
    ['limpieza', 'post', '/cobros-hora-extra', 'limpieza no cobra tiempo extra'],
  ];
  for (const [rol, metodo, ruta, descripcion] of casos) {
    it(`${descripcion} (${rol} ${metodo.toUpperCase()} ${ruta} → 403)`, async () => {
      const r = await como(rol)[metodo](ruta, metodo === 'post' ? {} : undefined);
      assert.equal(r.status, 403);
    });
  }

  it('admin sí accede a lo restringido', async () => {
    for (const ruta of ['/presupuesto/categorias', '/compras-insumos/pagos', '/almacen/stock', '/caja/resumen']) {
      assert.equal((await como('admin').get(ruta)).status, 200, ruta);
    }
  });

  it('recepción y lavandería sí pueden LEER el checklist de lavandería', async () => {
    assert.equal((await como('recepcion').get('/lavanderia-checklist/hoy')).status, 200);
    assert.equal((await como('lavanderia').get('/lavanderia-checklist/hoy')).status, 200);
  });
});

describe('Freno a adivinar contraseñas', () => {
  it('10 intentos fallidos bloquean (429) solo a ese usuario; los demás siguen entrando', async () => {
    const victima = `bloqueo_${unico()}`;
    let ultimo;
    for (let i = 0; i < 12; i++) ultimo = await sinSesion.post('/auth/login', { username: victima, password: 'mala' });
    assert.equal(ultimo.status, 429);
    const otro = await sinSesion.post('/auth/login', { username: USUARIOS.admin.username, password: USUARIOS.admin.password });
    assert.equal(otro.status, 200, 'otro usuario de la misma red no debe quedar bloqueado');
  });

  it('los ingresos correctos no cuentan para el bloqueo', async () => {
    for (let i = 0; i < 15; i++) {
      const r = await sinSesion.post('/auth/login', { username: USUARIOS.recepcion.username, password: USUARIOS.recepcion.password });
      assert.equal(r.status, 200);
    }
  });
});
