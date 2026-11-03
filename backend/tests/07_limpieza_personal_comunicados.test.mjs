// 07 — Limpieza (tomar / completar / validar / rechazar), Personal (altas y claves) y Comunicados
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, peticion, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, lima, unico } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);
const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');

async function solicitud(notas = 'Prueba') {
  const hab = await habitacionLibre();
  const r = await recepcion.post('/limpieza/solicitud-cliente', { habitacion_id: hab.id, notas });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return { id: r.datos.registro_id, habitacionId: hab.id };
}

describe('Limpieza: ciclo completo', () => {
  it('una solicitud queda pendiente y se ve en la lista', async () => {
    const s = await solicitud('Pidió toallas');
    const lista = await limpieza.get('/limpieza/pendientes');
    assert.equal(lista.status, 200);
    assert.ok(lista.datos.some((x) => x.id === s.id));
  });

  it('la solicitud necesita una habitación que exista', async () => {
    assert.equal((await recepcion.post('/limpieza/solicitud-cliente', {})).status, 400);
    assert.equal((await recepcion.post('/limpieza/solicitud-cliente', { habitacion_id: 999999 })).status, 404);
  });

  it('limpieza no puede crear solicitudes de cliente', async () => {
    const hab = await habitacionLibre();
    assert.equal((await limpieza.post('/limpieza/solicitud-cliente', { habitacion_id: hab.id })).status, 403);
  });

  it('tomar → completar → validar', async () => {
    const s = await solicitud();
    const tomada = await limpieza.post(`/limpieza/${s.id}/tomar`, { turno: 'mañana' });
    assert.equal(tomada.status, 200, JSON.stringify(tomada.datos));
    assert.equal(tomada.datos.estado, 'en_progreso');

    const lista = await limpieza.post(`/limpieza/${s.id}/completar`, { notas: 'Todo en orden' });
    assert.equal(lista.status, 200, JSON.stringify(lista.datos));
    assert.equal(lista.datos.estado, 'completada_por_limpieza');

    const valida = await recepcion.post(`/limpieza/${s.id}/validar`, {});
    assert.equal(valida.status, 200, JSON.stringify(valida.datos));
    assert.notEqual(valida.datos.estado, 'completada_por_limpieza');
  });

  it('el turno por defecto es "mañana" y un turno inventado se rechaza', async () => {
    const s = await solicitud();
    assert.equal((await limpieza.post(`/limpieza/${s.id}/tomar`, { turno: 'madrugada' })).status, 400);
    assert.equal((await limpieza.post(`/limpieza/${s.id}/tomar`, {})).status, 200);
  });

  it('dos personas no pueden tomar la misma habitación', async () => {
    const s = await solicitud();
    assert.equal((await limpieza.post(`/limpieza/${s.id}/tomar`, {})).status, 200);
    assert.equal((await recepcion.post(`/limpieza/${s.id}/tomar`, {})).status, 409);
  });

  it('solo quien la tomó (o el admin) puede marcarla como limpia', async () => {
    const s = await solicitud();
    await limpieza.post(`/limpieza/${s.id}/tomar`, {});
    assert.equal((await recepcion.post(`/limpieza/${s.id}/completar`, {})).status, 403);
    assert.equal((await admin.post(`/limpieza/${s.id}/completar`, {})).status, 200);
  });

  it('no se puede completar ni validar fuera de orden', async () => {
    const s = await solicitud();
    assert.equal((await limpieza.post(`/limpieza/${s.id}/completar`, {})).status, 409, 'sin tomar');
    assert.equal((await recepcion.post(`/limpieza/${s.id}/validar`, {})).status, 409, 'sin completar');
  });

  it('limpieza no puede validar su propio trabajo', async () => {
    const s = await solicitud();
    await limpieza.post(`/limpieza/${s.id}/tomar`, {});
    await limpieza.post(`/limpieza/${s.id}/completar`, {});
    assert.equal((await limpieza.post(`/limpieza/${s.id}/validar`, {})).status, 403);
    assert.equal((await limpieza.post(`/limpieza/${s.id}/rechazar`, { motivo: 'Mal hecho' })).status, 403);
  });

  it('rechazar exige un motivo y devuelve la limpieza a pendiente', async () => {
    const s = await solicitud();
    await limpieza.post(`/limpieza/${s.id}/tomar`, {});
    await limpieza.post(`/limpieza/${s.id}/completar`, {});
    assert.equal((await recepcion.post(`/limpieza/${s.id}/rechazar`, { motivo: '' })).status, 400);
    const r = await recepcion.post(`/limpieza/${s.id}/rechazar`, { motivo: 'Falta cambiar sábanas' });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.notEqual(r.datos.estado, 'completada_por_limpieza');
  });

  it('un registro que no existe da 404', async () => {
    assert.equal((await limpieza.post('/limpieza/99999999/tomar', {})).status, 404);
  });
});

describe('Personal: altas, claves y bajas (solo admin)', () => {
  const nuevo = (extra = {}) => ({
    username: `emp_${unico()}`, password: 'Clave-Inicial-1', nombres: 'Marta', apellidos: 'Quispe', rol: 'limpieza', turno: 'mañana', ...extra,
  });

  it('recepción y limpieza no pueden ver ni crear personal', async () => {
    assert.equal((await recepcion.get('/personal')).status, 403);
    assert.equal((await limpieza.post('/personal', nuevo())).status, 403);
  });

  it('crea una persona de turno "mañana" que puede iniciar sesión', async () => {
    const datos = nuevo();
    const r = await admin.post('/personal', datos);
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.equal(r.datos.turno, 'mañana');
    assert.equal(r.datos.password_hash, undefined, 'nunca se devuelve el hash');
    const login = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } });
    assert.equal(login.status, 200);
    assert.equal(login.datos.usuario?.rol ?? login.datos.user?.rol, 'limpieza');
  });

  it('un nombre de usuario repetido da 409', async () => {
    const datos = nuevo();
    assert.equal((await admin.post('/personal', datos)).status, 201);
    assert.equal((await admin.post('/personal', datos)).status, 409);
  });

  it('rechaza clave corta, rol inventado y correo inválido', async () => {
    assert.equal((await admin.post('/personal', nuevo({ password: '123' }))).status, 400);
    assert.equal((await admin.post('/personal', nuevo({ rol: 'superjefe' }))).status, 400);
    assert.equal((await admin.post('/personal', nuevo({ email: 'no-es-correo' }))).status, 400);
  });

  it('cambiar la clave: la vieja deja de servir y la nueva funciona', async () => {
    const datos = nuevo();
    const id = (await admin.post('/personal', datos)).datos.id;
    const cambio = await admin.put(`/personal/${id}`, { nombres: 'Marta', apellidos: 'Quispe', rol: 'limpieza', password: 'Clave-Nueva-2' });
    assert.equal(cambio.status, 200, JSON.stringify(cambio.datos));
    assert.equal((await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } })).status, 401);
    assert.equal((await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: 'Clave-Nueva-2' } })).status, 200);
  });

  it('una persona desactivada no entra; al reactivarla, sí', async () => {
    const datos = nuevo();
    const id = (await admin.post('/personal', datos)).datos.id;
    assert.equal((await admin.post(`/personal/${id}/desactivar`, {})).status, 200);
    const bloqueado = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } });
    assert.ok([401, 403].includes(bloqueado.status), `login desactivado → ${bloqueado.status}`);
    assert.equal((await admin.post(`/personal/${id}/activar`, {})).status, 200);
    assert.equal((await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } })).status, 200);
  });

  it('el admin no puede desactivarse a sí mismo', async () => {
    const [yo] = await consulta("SELECT id FROM usuarios WHERE username = 'admin_test'");
    assert.equal((await admin.post(`/personal/${yo.id}/desactivar`, {})).status, 409);
  });
});

describe('Comunicados', () => {
  const comunicado = (extra = {}) => ({
    titulo: `Aviso ${unico()}`, mensaje: 'Reunión de personal', fecha_desde: lima(-5).sql, roles: ['limpieza'], ...extra,
  });
  const titulos = async (cliente) => (await cliente.get('/comunicados/activos')).datos.map((c) => c.titulo);

  it('solo el admin crea, lista y borra comunicados', async () => {
    assert.equal((await recepcion.post('/comunicados', comunicado())).status, 403);
    assert.equal((await limpieza.get('/comunicados')).status, 403);
    assert.equal((await recepcion.delete('/comunicados/1')).status, 403);
  });

  it('cada persona ve solo los de su rol', async () => {
    const c = comunicado({ roles: ['limpieza'] });
    assert.equal((await admin.post('/comunicados', c)).status, 201);
    assert.ok((await titulos(limpieza)).includes(c.titulo));
    assert.ok(!(await titulos(recepcion)).includes(c.titulo));
  });

  it('"todos" llega a todos los roles', async () => {
    const c = comunicado({ roles: ['todos'] });
    await admin.post('/comunicados', c);
    for (const rol of ['recepcion', 'limpieza', 'lavanderia', 'admin']) {
      assert.ok((await titulos(como(rol))).includes(c.titulo), rol);
    }
  });

  it('uno programado a futuro y uno vencido no se muestran todavía', async () => {
    const futuro = comunicado({ fecha_desde: lima(2 * 24 * 60).sql });
    const vencido = comunicado({ fecha_desde: lima(-3 * 24 * 60).sql, fecha_hasta: lima(-24 * 60).sql });
    await admin.post('/comunicados', futuro);
    await admin.post('/comunicados', vencido);
    const vistos = await titulos(limpieza);
    assert.ok(!vistos.includes(futuro.titulo));
    assert.ok(!vistos.includes(vencido.titulo));
  });

  it('cancelar un comunicado lo quita de los activos', async () => {
    const c = comunicado();
    const id = (await admin.post('/comunicados', c)).datos.id;
    assert.ok((await titulos(limpieza)).includes(c.titulo));
    assert.equal((await admin.delete(`/comunicados/${id}`)).status, 200);
    assert.ok(!(await titulos(limpieza)).includes(c.titulo));
  });

  it('rechaza título corto, sin destinatarios o rol inventado', async () => {
    assert.equal((await admin.post('/comunicados', comunicado({ titulo: 'ab' }))).status, 400);
    assert.equal((await admin.post('/comunicados', comunicado({ roles: [] }))).status, 400);
    assert.equal((await admin.post('/comunicados', comunicado({ roles: ['rey'] }))).status, 400);
  });
});
