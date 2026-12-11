// 20 — Si el ADMINISTRADOR olvida su contraseña: recibe un código de 6 dígitos en su correo de respaldo.
// (En las pruebas el correo es simulado: no se envía a ninguna parte; el código se fija directo en la base.)
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { como, cerrarBd, peticion, consulta, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');
const dniAleatorio = () => String(10000000 + Math.floor(Math.random() * 89999999));
const pedir = (username, dni) => peticion('POST', '/auth/olvide-password', { cuerpo: { username, dni } });
const conCodigo = (username, codigo, nueva) => peticion('POST', '/auth/restablecer-con-codigo', { cuerpo: { username, codigo, nueva } });
const entrar = (username, password) => peticion('POST', '/auth/login', { cuerpo: { username, password } });

async function nuevoAdmin() {
  const datos = { username: `adm_${unico()}`, password: 'Clave-Admin-Vieja1', nombres: 'Ana', apellidos: 'Dueña', rol: 'admin', dni: dniAleatorio() };
  const r = await admin.post('/personal', datos);
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return { ...datos, id: r.datos.id };
}
const fijarCodigo = async (id, codigo = '123456') =>
  consulta('UPDATE codigos_recuperacion SET codigo_hash = ? WHERE usuario_id = ? AND usado = 0', [bcrypt.hashSync(codigo, 4), id]);

describe('Administrador olvida su contraseña', () => {
  it('pide el código con usuario y DNI: llega al correo de respaldo (oculto en pantalla) y su clave NO cambia', async () => {
    const a = await nuevoAdmin();
    const r = await pedir(a.username, a.dni);
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.via, 'correo');
    assert.match(r.datos.mensaje, /r\*+o@prueba\.invalid/);   // no muestra la dirección completa
    assert.doesNotMatch(r.datos.mensaje, /respaldo@/);
    assert.equal((await entrar(a.username, a.password)).status, 200); // nadie le bloquea la clave por pedir el código
    const filas = await consulta('SELECT usado FROM codigos_recuperacion WHERE usuario_id = ?', [a.id]);
    assert.equal(filas.length, 1);
  });

  it('con el DNI equivocado no se envía nada', async () => {
    const a = await nuevoAdmin();
    const r = await pedir(a.username, '11111111');
    assert.equal(r.status, 404);
    assert.equal((await consulta('SELECT id FROM codigos_recuperacion WHERE usuario_id = ?', [a.id])).length, 0);
  });

  it('con el código correcto crea la contraseña nueva; el código sirve una sola vez', async () => {
    const a = await nuevoAdmin();
    await pedir(a.username, a.dni);
    await fijarCodigo(a.id);
    assert.equal((await conCodigo(a.username, '123456', 'corta1')).status, 400);   // contraseña débil
    const ok = await conCodigo(a.username, '123456', 'Admin-Nueva-2026');
    assert.equal(ok.status, 200, JSON.stringify(ok.datos));
    assert.equal((await entrar(a.username, a.password)).status, 401);
    assert.equal((await entrar(a.username, 'Admin-Nueva-2026')).status, 200);
    assert.equal((await conCodigo(a.username, '123456', 'Otra-Clave-2027')).status, 400); // ya usado
  });

  it('un código equivocado no sirve y a los 5 intentos se bloquea aunque después acierte', async () => {
    const a = await nuevoAdmin();
    await pedir(a.username, a.dni);
    await fijarCodigo(a.id);
    for (let i = 0; i < 5; i++) assert.equal((await conCodigo(a.username, '000000', 'Admin-Nueva-2026')).status, 400);
    assert.equal((await conCodigo(a.username, '123456', 'Admin-Nueva-2026')).status, 400);
    assert.equal((await entrar(a.username, a.password)).status, 200); // su clave sigue intacta
  });

  it('un código vencido no sirve', async () => {
    const a = await nuevoAdmin();
    await pedir(a.username, a.dni);
    await fijarCodigo(a.id);
    await consulta('UPDATE codigos_recuperacion SET expira_en = NOW() - INTERVAL 1 MINUTE WHERE usuario_id = ?', [a.id]);
    assert.equal((await conCodigo(a.username, '123456', 'Admin-Nueva-2026')).status, 400);
  });

  it('pedir otro código anula el anterior', async () => {
    const a = await nuevoAdmin();
    await pedir(a.username, a.dni);
    await fijarCodigo(a.id, '111111');
    await pedir(a.username, a.dni);
    const vigentes = await consulta('SELECT id FROM codigos_recuperacion WHERE usuario_id = ? AND usado = 0', [a.id]);
    assert.equal(vigentes.length, 1);
    await fijarCodigo(a.id, '222222');
    assert.equal((await conCodigo(a.username, '111111', 'Admin-Nueva-2026')).status, 400);
    assert.equal((await conCodigo(a.username, '222222', 'Admin-Nueva-2026')).status, 200);
  });

  it('esta vía es solo del administrador: personal que no es admin no puede usarla', async () => {
    const datos = { username: `rec_${unico()}`, password: 'Clave-Recep-Vieja1', nombres: 'Luz', apellidos: 'Pérez', rol: 'recepcionista', turno: 'mañana', dni: dniAleatorio() };
    const r = await admin.post('/personal', datos);
    assert.equal(r.status, 201);
    await consulta('INSERT INTO codigos_recuperacion (usuario_id, codigo_hash, expira_en) VALUES (?, ?, NOW() + INTERVAL 10 MINUTE)', [r.datos.id, bcrypt.hashSync('123456', 4)]);
    assert.equal((await conCodigo(datos.username, '123456', 'Recep-Nueva-2026')).status, 400);
    assert.equal((await entrar(datos.username, datos.password)).status, 200);
  });
});
