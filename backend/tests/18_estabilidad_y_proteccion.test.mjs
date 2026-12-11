// 18 — Estabilidad y protección para el uso diario en la nube.
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, cerrarBd, iniciarSesion, API, BASE } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');

describe('Estado del servidor', () => {
  it('/api/health/ready confirma que la base de datos responde', async () => {
    const r = await fetch(`${API}/health/ready`);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.status, 'ok');
    assert.equal(j.db, 'ok');
  });

  it('el estado se puede consultar sin iniciar sesión (lo usa el monitor del hosting)', async () => {
    assert.equal((await fetch(`${API}/health`)).status, 200);
  });
});

describe('Datos siempre al día y livianos', () => {
  it('la API nunca se guarda en caché (se ve lo último, no una copia vieja)', async () => {
    const r = await fetch(`${API}/health`);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('las respuestas grandes viajan comprimidas', async () => {
    const accessToken = await iniciarSesion('admin');
    const r = await fetch(`${API}/habitaciones`, { headers: { authorization: `Bearer ${accessToken}`, 'accept-encoding': 'gzip' } });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-encoding'), 'gzip');
  });
});

describe('Protección contra abuso', () => {
  it('rechaza un envío gigante (más de 1 MB) sin tumbar el servidor', async () => {
    const enorme = JSON.stringify({ nombres: 'x'.repeat(1_200_000) });
    const r = await admin.post('/clientes', JSON.parse(enorme));
    assert.equal(r.status, 413);
    assert.equal((await fetch(`${API}/health`)).status, 200); // sigue vivo
  });

  it('un JSON roto da 400 y no un error del servidor', async () => {
    const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"username": ' });
    assert.equal(r.status, 400);
  });

  it('muchas consultas en paralelo se responden todas (sin colgarse ni perder datos)', async () => {
    const respuestas = await Promise.all(Array.from({ length: 150 }, () => admin.get('/habitaciones')));
    assert.ok(respuestas.every((r) => r.status === 200), 'alguna consulta falló bajo carga');
  });

  it('sigue sin dejar entrar a la API sin sesión', async () => {
    const r = await fetch(`${BASE}/api/clientes`);
    assert.equal(r.status, 401);
  });
});
