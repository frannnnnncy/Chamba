// 17 — El administrador puede dar de alta personal de LAVANDERÍA (antes el servidor solo aceptaba admin, recepción y limpieza).
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, cerrarBd, peticion, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');

describe('Personal de lavandería', () => {
  const nuevo = (extra = {}) => ({
    username: `lav_${unico()}`, password: 'Clave-Lavanderia-1', nombres: 'Rosa', apellidos: 'Mamani', rol: 'lavanderia', turno: 'mañana', ...extra,
  });

  it('el admin crea a alguien de lavandería y esa persona inicia sesión y ve su pantalla', async () => {
    const datos = nuevo();
    const r = await admin.post('/personal', datos);
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.rol, 'lavanderia');
    assert.equal(r.datos.password_hash, undefined);
    const login = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } });
    assert.equal(login.status, 200);
    const token = login.datos.accessToken;
    // Entra a lo suyo (Lavandería) y no a lo de otras áreas
    assert.equal((await peticion('GET', '/lavanderia-checklist/hoy', { token })).status, 200);
    assert.equal((await peticion('GET', '/lavanderia/config-correccion', { token })).status, 200);
    assert.equal((await peticion('GET', '/almacen/stock', { token })).status, 403);
    assert.equal((await peticion('GET', '/personal', { token })).status, 403);
  });

  it('se puede filtrar el personal por el rol lavandería', async () => {
    const datos = nuevo();
    await admin.post('/personal', datos);
    const lista = await admin.get('/personal?rol=lavanderia');
    assert.equal(lista.status, 200);
    assert.ok(lista.datos.length > 0);
    assert.ok(lista.datos.every((u) => u.rol === 'lavanderia'));
    assert.ok(lista.datos.some((u) => u.username === datos.username));
  });

  it('un rol inventado se sigue rechazando y recepción no crea personal', async () => {
    assert.equal((await admin.post('/personal', nuevo({ rol: 'gerente' }))).status, 400);
    assert.equal((await recepcion.post('/personal', nuevo())).status, 403);
  });
});
