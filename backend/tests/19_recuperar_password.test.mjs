// 19 — Recuperar contraseña sin correo: la persona la pide (usuario + DNI), el admin genera una clave temporal
// y la persona la cambia al entrar.
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, cerrarBd, peticion, consulta, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const recepcion = como('recepcion');

const dniAleatorio = () => String(10000000 + Math.floor(Math.random() * 89999999));
const pedir = (username, dni) => peticion('POST', '/auth/olvide-password', { cuerpo: { username, dni } });

describe('Recuperar contraseña', () => {
  const datos = { username: `olv_${unico()}`, password: 'Clave-Inicial-1', nombres: 'Rosa', apellidos: 'Quispe', rol: 'limpieza', turno: 'mañana', dni: dniAleatorio() };
  let id;

  it('se crea la persona con su DNI', async () => {
    const r = await admin.post('/personal', datos);
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    id = r.datos.id;
  });

  it('con el DNI equivocado o un usuario que no existe lo dice claro y NO avisa al administrador', async () => {
    const mal = await pedir(datos.username, '11111111');
    const nadie = await pedir(`no_existe_${unico()}`, datos.dni);
    assert.equal(mal.status, 404);
    assert.equal(nadie.status, 404);
    assert.match(nadie.datos.error, /No se envió ninguna solicitud/);
    assert.deepEqual(mal.datos, nadie.datos); // el mensaje es el mismo: no delata si el usuario existe o si solo falló el DNI
    const lista = await admin.get('/personal/solicitudes-password');
    assert.ok(!lista.datos.some((s) => s.usuario_id === id));
  });

  it('con usuario y DNI correctos llega la solicitud al administrador (una sola, aunque insista)', async () => {
    assert.equal((await pedir(datos.username, datos.dni)).status, 200);
    assert.equal((await pedir(datos.username, ` ${datos.dni}.`)).status, 200); // espacios o puntos no importan
    const lista = await admin.get('/personal/solicitudes-password');
    assert.equal(lista.datos.filter((s) => s.usuario_id === id).length, 1);
    const avisos = await consulta("SELECT resuelta FROM notificaciones_sistema WHERE entidad_tabla = 'solicitud_password' AND entidad_id = ?", [id]);
    assert.equal(avisos[0].resuelta, 0);
  });

  it('solo el administrador ve las solicitudes y restablece claves', async () => {
    assert.equal((await recepcion.get('/personal/solicitudes-password')).status, 403);
    assert.equal((await recepcion.post(`/personal/${id}/restablecer-password`, {})).status, 403);
  });

  let temporal;
  it('el admin genera una clave temporal: la persona entra y el sistema le exige cambiarla', async () => {
    const r = await admin.post(`/personal/${id}/restablecer-password`, {});
    assert.equal(r.status, 200);
    temporal = r.datos.password_temporal;
    assert.ok(temporal && temporal.length >= 8);
    // la clave vieja ya no sirve y la temporal sí
    assert.equal((await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } })).status, 401);
    const login = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: temporal } });
    assert.equal(login.status, 200);
    assert.equal(login.datos.user.debe_cambiar_password, true);
    // la solicitud queda atendida y el aviso resuelto
    const lista = await admin.get('/personal/solicitudes-password');
    assert.ok(!lista.datos.some((s) => s.usuario_id === id));
    const avisos = await consulta("SELECT resuelta FROM notificaciones_sistema WHERE entidad_tabla = 'solicitud_password' AND entidad_id = ?", [id]);
    assert.equal(avisos[0].resuelta, 1);
  });

  it('al cambiarla: rechaza claves débiles, la actual equivocada y la repetida; con una buena queda libre', async () => {
    const login = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: temporal } });
    const token = login.datos.accessToken;
    const cambiar = (actual, nueva) => peticion('POST', '/auth/cambiar-password', { cuerpo: { actual, nueva }, token });
    assert.equal((await cambiar(temporal, 'corta1')).status, 400);          // menos de 8
    assert.equal((await cambiar(temporal, 'sololetrasaqui')).status, 400);   // sin número
    assert.equal((await cambiar('otra-cosa-1', 'Nueva-Clave-77')).status, 400); // actual incorrecta
    assert.equal((await cambiar(temporal, temporal)).status, 400);           // igual a la actual
    const ok = await cambiar(temporal, 'Nueva-Clave-77');
    assert.equal(ok.status, 200, JSON.stringify(ok.datos));
    const de_nuevo = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: 'Nueva-Clave-77' } });
    assert.equal(de_nuevo.status, 200);
    assert.equal(de_nuevo.datos.user.debe_cambiar_password, false);
    assert.equal((await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: temporal } })).status, 401);
  });

  it('sin sesión no se puede cambiar una contraseña', async () => {
    const r = await peticion('POST', '/auth/cambiar-password', { cuerpo: { actual: 'x', nueva: 'Algo-Valido-1' } });
    assert.equal(r.status, 401);
  });

  it('el admin también puede descartar una solicitud', async () => {
    assert.equal((await pedir(datos.username, datos.dni)).status, 200);
    assert.ok((await admin.get('/personal/solicitudes-password')).datos.some((s) => s.usuario_id === id));
    assert.equal((await admin.post(`/personal/${id}/descartar-solicitud-password`, {})).status, 200);
    assert.ok(!(await admin.get('/personal/solicitudes-password')).datos.some((s) => s.usuario_id === id));
  });
});
