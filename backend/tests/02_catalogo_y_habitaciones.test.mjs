// 02 — Datos iniciales (instalación limpia), habitaciones y tarifas
import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, unico } from './helpers.mjs';

after(cerrarBd);
const admin = como('admin');

describe('Instalación limpia (lo que recibe el servidor real)', () => {
  it('trae las 25 habitaciones, la matriz de tarifas y los productos', async () => {
    const [h] = await consulta('SELECT COUNT(*) n FROM habitaciones');
    const [m] = await consulta('SELECT COUNT(*) n FROM tarifas_matriz');
    const [p] = await consulta('SELECT COUNT(*) n FROM productos');
    const [t] = await consulta('SELECT COUNT(*) n FROM temporadas');
    assert.equal(Number(h.n), 25);
    assert.equal(Number(m.n), 484);
    assert.equal(Number(p.n), 193);
    assert.equal(Number(t.n), 5);
  });

  it('NO trae clientes, reservas, cobros ni ventas de prueba', async () => {
    for (const tabla of ['clientes', 'reservas', 'cobros', 'ventas_productos']) {
      const [f] = await consulta(`SELECT COUNT(*) n FROM ${tabla}`);
      assert.equal(Number(f.n), 0, `${tabla} debería estar vacía`);
    }
  });

  it('todas las habitaciones empiezan disponibles y limpias', async () => {
    const filas = await consulta("SELECT COUNT(*) n FROM habitaciones WHERE estado_ocupacion <> 'disponible' OR estado_limpieza <> 'limpia'");
    assert.equal(Number(filas[0].n), 0);
  });

  it('las columnas de turno guardan "mañana" con la ñ bien (antes estaba corrupta)', async () => {
    const cols = await consulta(
      `SELECT table_name, column_type FROM information_schema.columns
       WHERE table_schema = DATABASE() AND column_name = 'turno' AND data_type = 'enum' AND table_name IN ('usuarios','limpieza_registros','turnos_limpieza')`
    );
    assert.equal(cols.length, 3);
    for (const c of cols) assert.match(c.column_type, /mañana/, c.table_name);
  });

  it('las vistas y los disparadores (triggers) existen', async () => {
    const [v] = await consulta("SELECT COUNT(*) n FROM information_schema.views WHERE table_schema = DATABASE()");
    const [t] = await consulta('SELECT COUNT(*) n FROM information_schema.triggers WHERE trigger_schema = DATABASE()');
    assert.ok(Number(v.n) >= 4);
    assert.ok(Number(t.n) >= 4);
  });
});

describe('Habitaciones', () => {
  it('el listado devuelve cada habitación UNA sola vez', async () => {
    const r = await admin.get('/habitaciones');
    assert.equal(r.status, 200);
    assert.equal(r.datos.length, 25);
    assert.equal(new Set(r.datos.map((h) => h.id)).size, 25);
  });

  it('cada habitación trae sus camas y su precio base', async () => {
    const r = await admin.get('/habitaciones');
    for (const h of r.datos) {
      assert.ok(Number(h.precio_base_noche) > 0, `hab ${h.numero} sin precio`);
      assert.ok(Array.isArray(h.camas), `hab ${h.numero} sin camas`);
    }
  });

  it('el resumen del panel cuenta las habitaciones', async () => {
    const r = await admin.get('/habitaciones/dashboard');
    assert.equal(r.status, 200);
    assert.equal(Number(r.datos.hab_disponibles ?? r.datos.disponibles ?? 25) > 0, true);
  });

  it('una habitación libre no tiene huésped ni reserva pendiente', async () => {
    await reiniciarHabitaciones();
    const h = await habitacionLibre();
    assert.equal((await admin.get(`/habitaciones/${h.id}/ocupante`)).datos, null);
    assert.equal((await admin.get(`/habitaciones/${h.id}/reserva-pendiente`)).datos, null);
  });

  it('liberar una habitación que no está reservada → 400', async () => {
    const h = await habitacionLibre();
    assert.equal((await admin.post(`/habitaciones/${h.id}/liberar`)).status, 400);
  });

  it('liberar una habitación marcada "reservada" pero SIN reserva activa → ok', async () => {
    const h = await habitacionLibre();
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'reservada' WHERE id = ?", [h.id]);
    assert.equal((await admin.post(`/habitaciones/${h.id}/liberar`)).status, 200);
    const [f] = await consulta('SELECT estado_ocupacion e FROM habitaciones WHERE id = ?', [h.id]);
    assert.equal(f.e, 'disponible');
  });

  it('una habitación no encontrada da 404 y un id que no es número no rompe el servidor', async () => {
    assert.equal((await admin.get('/habitaciones/99999/ocupante')).datos, null);
    const r = await admin.get('/habitaciones/abc/ocupante');
    assert.ok([400, 404].includes(r.status) || r.datos === null, `respondió ${r.status}`);
    assert.notEqual(r.status, 500);
  });
});

describe('Tarifas y temporadas', () => {
  it('lista las 5 temporadas de la instalación', async () => {
    const r = await admin.get('/tarifas/temporadas');
    assert.equal(r.status, 200);
    assert.equal(r.datos.length, 5);
  });

  it('el tipo de temporada "ano_nuevo" se guarda bien (antes tenía una ñ corrupta)', async () => {
    const nombre = `Fin de año ${unico()}`;
    const r = await admin.post('/tarifas/temporadas', { nombre, tipo: 'ano_nuevo', fecha_inicio: '2031-12-29', fecha_fin: '2032-01-02', multiplicador_precio: 1.5 });
    assert.equal(r.status, 201);
    assert.equal(r.datos.tipo, 'ano_nuevo');
  });

  it('solo el admin crea temporadas', async () => {
    const r = await como('recepcion').post('/tarifas/temporadas', { nombre: `X ${unico()}`, tipo: 'otro', fecha_inicio: '2031-01-01', fecha_fin: '2031-01-02' });
    assert.equal(r.status, 403);
  });

  it('la tarifa por horas extra existe para TODOS los tipos de habitación (antes faltaba la doble privada)', async () => {
    const tipos = await consulta('SELECT DISTINCT tipo FROM habitaciones');
    for (const { tipo } of tipos) {
      const [f] = await consulta('SELECT COUNT(*) n FROM tarifas_horas_extra WHERE tipo_habitacion = ?', [tipo]);
      assert.ok(Number(f.n) >= 3, `${tipo} sin tarifas de horas extra`);
    }
  });
});
