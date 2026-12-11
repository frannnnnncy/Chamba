// 13 — Limpieza: registrar la limpieza de una habitación en pocos toques, cuota y observaciones configurables
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { como, peticion, consulta, cerrarBd, reiniciarHabitaciones, habitacionLibre, lima, unico } from './helpers.mjs';

after(cerrarBd);
before(reiniciarHabitaciones);

const admin = como('admin');
const recepcion = como('recepcion');
const limpieza = como('limpieza');

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------

/** Turno que cubre todo el día: la trabajadora siempre está "en su turno" */
async function turnoTodoElDia(extra = {}) {
  const r = await admin.post('/limpieza-config/turnos', {
    nombre: `Turno de prueba ${unico()}`, hora_inicio: '00:00', hora_fin: '23:59', cuota_normal: 3, cuota_alta: 4, ...extra,
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  return r.datos.id;
}

/** Turno que empieza dentro de 2 horas y dura 1: ahora mismo NO está en curso */
async function turnoFueraDeHora() {
  const h = (n) => String(((Number(lima().hora.slice(0, 2)) + n) % 24 + 24) % 24).padStart(2, '0') + ':00';
  return turnoTodoElDia({ hora_inicio: h(2), hora_fin: h(3) });
}

/** n habitaciones distintas y disponibles */
async function cuartos(n) {
  const filas = await consulta("SELECT id, numero FROM habitaciones WHERE activo = 1 AND estado_ocupacion = 'disponible' ORDER BY id LIMIT ?", [n]);
  assert.equal(filas.length, n, 'no hay suficientes habitaciones disponibles');
  return filas;
}

const idDe = async (username) => (await consulta('SELECT id FROM usuarios WHERE username = ?', [username]))[0].id;

/** Una trabajadora de limpieza nueva y su sesión, para que las pruebas no se mezclen */
async function nuevaLimpiadora() {
  const datos = { username: `limp_${unico()}`, password: 'Clave-Limpieza-1', nombres: 'Lucía', apellidos: 'Prueba', rol: 'limpieza', turno: 'mañana' };
  const r = await admin.post('/personal', datos);
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  const login = await peticion('POST', '/auth/login', { cuerpo: { username: datos.username, password: datos.password } });
  const token = login.datos.accessToken;
  const con = (metodo, ruta, cuerpo) => peticion(metodo, ruta, { cuerpo, token });
  return { id: r.datos.id, get: (ruta) => con('GET', ruta), post: (ruta, c = {}) => con('POST', ruta, c) };
}

const asignar = (turnoId, usuarioId, habitaciones) =>
  recepcion.post('/limpieza/asignaciones', { turno_id: turnoId, usuario_id: usuarioId, habitaciones });

// ---------------------------------------------------------------------------
// Configuración de limpieza (solo admin)
// ---------------------------------------------------------------------------

describe('Configuración de limpieza (solo admin)', () => {
  it('solo el admin la ve y la cambia', async () => {
    for (const rol of ['recepcion', 'limpieza', 'lavanderia']) {
      assert.equal((await como(rol).get('/limpieza-config')).status, 403, rol);
      assert.equal((await como(rol).post('/limpieza-config/turnos', { nombre: 'X', hora_inicio: '07:00', hora_fin: '15:00', cuota_normal: 1 })).status, 403, rol);
      assert.equal((await como(rol).put('/limpieza-config/temporada-alta', { activa: false })).status, 403, rol);
      assert.equal((await como(rol).post('/limpieza-config/observaciones', { nombre: 'Algo', destino: 'compras' })).status, 403, rol);
    }
  });

  it('trae de la base los turnos y las observaciones iniciales (sin turnos de ejemplo)', async () => {
    const r = await admin.get('/limpieza-config');
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(r.datos.turnos));
    // Los turnos los configura el hotel: la instalación no inventa turnos de ejemplo
    const deEjemplo = r.datos.turnos.filter((t) => ['Mañana', 'Tarde'].includes(t.nombre) && t.hora_inicio === '07:00' && t.hora_fin === '15:00');
    assert.equal(deEjemplo.length, 0, 'no hay un turno "Mañana 07:00–15:00" de ejemplo');
    const chips = r.datos.observaciones.map((o) => `${o.nombre}→${o.destino}`);
    for (const esperado of ['Foco quemado→mantenimiento', 'Control remoto→mantenimiento', 'Caño gotea→mantenimiento', 'Falta toalla→lavanderia', 'Falta papel higiénico→compras']) {
      assert.ok(chips.includes(esperado), esperado);
    }
    assert.equal(r.datos.temporada_alta.activa, false);
  });

  it('"+ Agregar turno" guarda horario y cuotas en la base y avisa que rige desde el siguiente turno', async () => {
    const nombre = `Madrugada ${unico()}`;
    const r = await admin.post('/limpieza-config/turnos', { nombre, hora_inicio: '23:00', hora_fin: '07:00', cuota_normal: 2, cuota_alta: 3 });
    assert.equal(r.status, 201);
    assert.match(r.datos.aviso, /siguiente turno/);
    const turno = (await admin.get('/limpieza-config')).datos.turnos.find((t) => t.nombre === nombre);
    assert.deepEqual([turno.cuota_normal, turno.cuota_alta, turno.activo], [2, 3, 1]);
  });

  it('valida turnos: nombre repetido, horas iguales y cuotas inválidas', async () => {
    const nombre = `Repetido ${unico()}`;
    assert.equal((await admin.post('/limpieza-config/turnos', { nombre, hora_inicio: '07:00', hora_fin: '15:00', cuota_normal: 5 })).status, 201);
    assert.equal((await admin.post('/limpieza-config/turnos', { nombre, hora_inicio: '08:00', hora_fin: '16:00', cuota_normal: 5 })).status, 409);
    assert.equal((await admin.post('/limpieza-config/turnos', { nombre: 'Igual', hora_inicio: '07:00', hora_fin: '07:00', cuota_normal: 5 })).status, 400);
    assert.equal((await admin.post('/limpieza-config/turnos', { nombre: 'Cero', hora_inicio: '07:00', hora_fin: '15:00', cuota_normal: 0 })).status, 400);
    assert.equal((await admin.post('/limpieza-config/turnos', { nombre: 'Hora mala', hora_inicio: '7am', hora_fin: '15:00', cuota_normal: 3 })).status, 400);
  });

  it('editar un turno cambia su horario y cuotas; se puede desactivar', async () => {
    const id = await turnoTodoElDia();
    const nombre = `Editado ${unico()}`;
    const r = await admin.put(`/limpieza-config/turnos/${id}`, { nombre, hora_inicio: '06:00', hora_fin: '14:00', cuota_normal: 8, cuota_alta: 9, activo: false });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    const t = (await admin.get('/limpieza-config')).datos.turnos.find((x) => x.id === id);
    assert.deepEqual([t.nombre, t.hora_inicio, t.cuota_normal, t.cuota_alta, t.activo], [nombre, '06:00', 8, 9, 0]);
    assert.equal((await admin.put('/limpieza-config/turnos/99999999', { nombre: 'x', hora_inicio: '06:00', hora_fin: '14:00', cuota_normal: 1 })).status, 404);
  });

  it('un turno sin cuota fija queda "automático": se puede editar sin inventarle una cuota', async () => {
    const id = await turnoTodoElDia();
    const t = (extra) => ({ nombre: `Auto ${unico()}`, hora_inicio: '06:00', hora_fin: '14:00', cuota_normal: null, ...extra });
    assert.equal((await admin.put(`/limpieza-config/turnos/${id}`, t({}))).status, 200);
    const fila = (await admin.get('/limpieza-config')).datos.turnos.find((x) => x.id === id);
    assert.deepEqual([fila.cuota_normal, fila.cuota_alta], [null, null]);
    assert.equal((await admin.put(`/limpieza-config/turnos/${id}`, t({ cuota_alta: 4 }))).status, 400, 'temporada alta sin cuota normal');
    assert.equal((await admin.post('/limpieza-config/turnos', t({}))).status, 400, 'un turno nuevo sí necesita su cuota');
  });

  it('el turno con "temporada alta" cambia la cuota que se muestra hoy, y vuelve a la normal al apagarla', async () => {
    const id = await turnoTodoElDia({ cuota_normal: 3, cuota_alta: 9 });
    const objetivo = async () => (await admin.get('/cuota-limpieza/hoy')).datos.find((t) => t.turno_id === id).objetivo;
    assert.equal(await objetivo(), 3);

    const desde = lima(-24 * 60).fecha;
    const hasta = lima(24 * 60).fecha;
    const on = await admin.put('/limpieza-config/temporada-alta', { activa: true, desde, hasta });
    assert.equal(on.status, 200, JSON.stringify(on.datos));
    assert.match(on.datos.aviso, /siguiente turno/);
    assert.equal(await objetivo(), 9, 'rige la cuota de temporada alta');

    // Rango que ya pasó: el interruptor está encendido pero hoy no es temporada alta
    await admin.put('/limpieza-config/temporada-alta', { activa: true, desde: '2020-01-01', hasta: '2020-02-01' });
    assert.equal(await objetivo(), 3);

    await admin.put('/limpieza-config/temporada-alta', { activa: false, desde: null, hasta: null });
    assert.equal(await objetivo(), 3);
    assert.equal((await admin.get('/limpieza-config')).datos.temporada_alta.activa, false);
  });

  it('valida la temporada alta: sin fechas o con el rango al revés se rechaza', async () => {
    assert.equal((await admin.put('/limpieza-config/temporada-alta', { activa: true })).status, 400);
    assert.equal((await admin.put('/limpieza-config/temporada-alta', { activa: true, desde: '2026-12-31', hasta: '2026-12-01' })).status, 400);
    assert.equal((await admin.put('/limpieza-config/temporada-alta', { activa: true, desde: 'diciembre', hasta: '2026-12-31' })).status, 400);
  });

  it('catálogo de observaciones: agregar, editar, cambiar de área y desactivar', async () => {
    const nombre = `Sábana manchada ${unico()}`;
    const nueva = await admin.post('/limpieza-config/observaciones', { nombre, destino: 'lavanderia' });
    assert.equal(nueva.status, 201);
    assert.equal((await admin.post('/limpieza-config/observaciones', { nombre, destino: 'lavanderia' })).status, 409);
    assert.equal((await admin.post('/limpieza-config/observaciones', { nombre, destino: 'cocina' })).status, 400);
    assert.equal((await admin.post('/limpieza-config/observaciones', { nombre: 'a', destino: 'compras' })).status, 400);

    assert.equal((await admin.put(`/limpieza-config/observaciones/${nueva.datos.id}`, { nombre, destino: 'compras', activa: false })).status, 200);
    const fila = (await admin.get('/limpieza-config')).datos.observaciones.find((o) => o.id === nueva.datos.id);
    assert.deepEqual([fila.destino, fila.activa], ['compras', 0]);
    assert.ok(!(await limpieza.get('/limpieza/observaciones-catalogo')).datos.some((o) => o.id === nueva.datos.id), 'una desactivada no sale como chip');
    assert.equal((await admin.put('/limpieza-config/observaciones/99999999', { nombre: 'Cualquiera', destino: 'compras', activa: true })).status, 404);
  });

  it('el personal ve solo los chips activos', async () => {
    const chips = (await limpieza.get('/limpieza/observaciones-catalogo')).datos;
    assert.ok(chips.some((c) => c.nombre === 'Foco quemado' && c.destino === 'mantenimiento'));
    assert.equal((await como(null).get('/limpieza/observaciones-catalogo')).status, 401);
  });
});

// ---------------------------------------------------------------------------
// Asignación de habitaciones
// ---------------------------------------------------------------------------

describe('Asignar habitaciones a un turno', () => {
  it('solo admin y recepción asignan', async () => {
    const turno = await turnoTodoElDia();
    const hab = await habitacionLibre();
    assert.equal((await limpieza.post('/limpieza/asignaciones', { turno_id: turno, habitaciones: [hab.id] })).status, 403);
    assert.equal((await como('lavanderia').get('/limpieza/asignaciones')).status, 403);
    assert.equal((await recepcion.post('/limpieza/asignaciones', { turno_id: turno, habitaciones: [hab.id] })).status, 201);
  });

  it('valida turno, persona y habitaciones', async () => {
    const turno = await turnoTodoElDia();
    const hab = await habitacionLibre();
    assert.equal((await asignar(99999999, null, [hab.id])).status, 404);
    assert.equal((await asignar(turno, await idDe('recepcion_test'), [hab.id])).status, 400, 'una recepcionista no es de limpieza');
    assert.equal((await asignar(turno, null, [99999999])).status, 400);
    assert.equal((await recepcion.post('/limpieza/asignaciones', { turno_id: turno, habitaciones: [] })).status, 400);
  });

  it('asignar y quitar una habitación', async () => {
    const turno = await turnoTodoElDia();
    const hab = await habitacionLibre();
    assert.equal((await asignar(turno, await idDe('limpieza_test'), [hab.id])).status, 201);
    const lista = (await recepcion.get(`/limpieza/asignaciones?turno_id=${turno}`)).datos;
    assert.equal(lista.length, 1);
    assert.equal((await recepcion.delete(`/limpieza/asignaciones/${lista[0].id}`)).status, 200);
    assert.equal((await recepcion.get(`/limpieza/asignaciones?turno_id=${turno}`)).datos.length, 0);
    assert.equal((await recepcion.delete(`/limpieza/asignaciones/${lista[0].id}`)).status, 404);
  });

  it('"repartir" divide las habitaciones sin asignar entre las trabajadoras', async () => {
    const turno = await turnoTodoElDia();
    const a = await nuevaLimpiadora();
    const b = await nuevaLimpiadora();
    await consulta('INSERT INTO personal_asignacion_turno (usuario_id, turno_id) VALUES (?, ?), (?, ?)', [a.id, turno, b.id, turno]);
    const r = await recepcion.post('/limpieza/asignaciones/repartir', { turno_id: turno });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.ok(r.datos.asignadas >= 20);
    const lista = (await recepcion.get(`/limpieza/asignaciones?turno_id=${turno}`)).datos;
    const deA = lista.filter((x) => x.usuario_id === a.id).length;
    const deB = lista.filter((x) => x.usuario_id === b.id).length;
    assert.ok(deA > 0 && deB > 0 && Math.abs(deA - deB) <= Math.ceil(lista.length / 2), `A ${deA} / B ${deB}`);
    assert.equal((await recepcion.post('/limpieza/asignaciones/repartir', { turno_id: turno })).datos.asignadas, 0, 'repartir otra vez no duplica');
  });
});

// ---------------------------------------------------------------------------
// Pantalla "mi turno" de la trabajadora
// ---------------------------------------------------------------------------

describe('Mi turno: las habitaciones de la trabajadora', () => {
  it('solo el personal de limpieza entra', async () => {
    assert.equal((await recepcion.get('/limpieza/mi-turno')).status, 403);
    assert.equal((await como(null).get('/limpieza/mi-turno')).status, 401);
  });

  it('sin asignaciones avisa qué hacer', async () => {
    const l = await nuevaLimpiadora();
    const r = await l.get('/limpieza/mi-turno');
    assert.equal(r.status, 200);
    assert.equal(r.datos.turno, null);
    assert.match(r.datos.mensaje, /asignadas/);
    assert.deepEqual(r.datos.habitaciones, []);
  });

  it('muestra solo SUS habitaciones, con estado, cuota y avance; fecha y hora las pone el servidor', async () => {
    const l = await nuevaLimpiadora();
    const turno = await turnoTodoElDia({ cuota_normal: 2, cuota_alta: 3 });
    const [libre, ocupada, ajena] = await cuartos(3);
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'ocupada' WHERE id = ?", [ocupada.id]);
    await asignar(turno, l.id, [libre.id, ocupada.id]);
    await asignar(turno, await idDe('limpieza_test'), [ajena.id]);

    const r = (await l.get('/limpieza/mi-turno')).datos;
    assert.equal(r.fecha, lima().fecha);
    assert.match(r.hora, /^\d{2}:\d{2}$/);
    assert.equal(r.en_horario, true);
    assert.equal(r.turno.id, turno);
    assert.deepEqual(r.cuota, { objetivo: 2, alta: false });
    assert.equal(r.avance, 0);
    assert.equal(r.habitaciones.length, 2, 'no ve la habitación de otra trabajadora');
    const porNumero = Object.fromEntries(r.habitaciones.map((h) => [h.numero, h]));
    assert.equal(porNumero[libre.numero].estado, 'por_limpiar');
    assert.equal(porNumero[ocupada.numero].estado, 'ocupada');
    assert.match(porNumero[ocupada.numero].motivo, /sin check-out/);
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ?", [ocupada.id]);
  });

  it('fuera del horario del turno lo dice y no deja registrar', async () => {
    const l = await nuevaLimpiadora();
    const turno = await turnoFueraDeHora();
    const hab = await habitacionLibre();
    await asignar(turno, l.id, [hab.id]);
    const r = (await l.get('/limpieza/mi-turno')).datos;
    assert.equal(r.en_horario, false);
    assert.match(r.mensaje, /fuera de tu turno/i);
    const intento = await l.post('/limpieza/registrar-rapida', { habitacion_id: hab.id, estado_final: 'limpia' });
    assert.equal(intento.status, 409);
    assert.match(intento.datos.error, /fuera de tu turno/i);
  });
});

// ---------------------------------------------------------------------------
// Registrar la limpieza
// ---------------------------------------------------------------------------

describe('Registrar la limpieza de una habitación', () => {
  async function escenario(cuota = 3) {
    const l = await nuevaLimpiadora();
    const turno = await turnoTodoElDia({ cuota_normal: cuota, cuota_alta: cuota + 1 });
    const [hab] = await cuartos(1);
    await asignar(turno, l.id, [hab.id]);
    return { l, turno, hab };
  }
  const registrar = (l, hab, extra = {}) => l.post('/limpieza/registrar-rapida', { habitacion_id: hab.id, estado_final: 'limpia', ...extra });

  it('solo la trabajadora de limpieza registra (ni recepción ni admin)', async () => {
    const { hab } = await escenario();
    assert.equal((await recepcion.post('/limpieza/registrar-rapida', { habitacion_id: hab.id, estado_final: 'limpia' })).status, 403);
    assert.equal((await admin.post('/limpieza/registrar-rapida', { habitacion_id: hab.id, estado_final: 'limpia' })).status, 403);
    assert.equal((await como(null).post('/limpieza/registrar-rapida', { habitacion_id: hab.id, estado_final: 'limpia' })).status, 401);
  });

  it('en dos acciones: queda registrada, con mensaje específico, la hora del servidor y el avance', async () => {
    const { l, turno, hab } = await escenario(3);
    const r = await registrar(l, hab);
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.match(r.datos.hora, /^\d{2}:\d{2}$/);
    assert.equal(r.datos.mensaje, `✓ Habitación ${hab.numero} registrada como limpia – ${r.datos.hora}. Recepción fue notificada.`);
    assert.equal(r.datos.avance, 1);
    assert.deepEqual(r.datos.cuota, { objetivo: 3, alta: false });

    const [reg] = await consulta('SELECT estado, estado_final, turno_id, empleado_limpieza_id FROM limpieza_registros WHERE id = ?', [r.datos.registro_id]);
    assert.deepEqual([reg.estado, reg.estado_final, reg.turno_id, reg.empleado_limpieza_id], ['completada_por_limpieza', 'limpia', turno, l.id]);

    const mi = (await l.get('/limpieza/mi-turno')).datos;
    assert.equal(mi.habitaciones[0].estado, 'limpia');
    assert.equal(mi.habitaciones[0].hora_limpieza, r.datos.hora);
    assert.equal(mi.avance, 1);
  });

  it('actualiza el mapa de recepción: la habitación queda esperando validación, y recepción la valida', async () => {
    const { l, hab } = await escenario();
    await consulta("UPDATE habitaciones SET estado_limpieza = 'sucia' WHERE id = ?", [hab.id]);
    const r = await registrar(l, hab);
    assert.equal((await consulta('SELECT estado_limpieza e FROM habitaciones WHERE id = ?', [hab.id]))[0].e, 'limpieza_pendiente_validacion');
    const pendientes = (await recepcion.get('/limpieza/pendientes')).datos;
    assert.ok(pendientes.some((p) => p.id === r.datos.registro_id && p.estado === 'completada_por_limpieza'));
    assert.equal((await recepcion.post(`/limpieza/${r.datos.registro_id}/validar`, {})).status, 200);
    assert.equal((await consulta('SELECT estado_limpieza e FROM habitaciones WHERE id = ?', [hab.id]))[0].e, 'limpia');
  });

  it('usa el registro "por limpiar" que ya existía en vez de crear otro', async () => {
    const { l, hab } = await escenario();
    const [antes] = await consulta("INSERT INTO limpieza_registros (habitacion_id, estado) VALUES (?, 'pendiente')", [hab.id]).then((x) => [x]);
    const r = await registrar(l, hab);
    assert.equal(r.datos.registro_id, antes.insertId);
    const [{ n }] = await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND estado IN (?, ?)', [hab.id, 'pendiente', 'en_progreso']);
    assert.equal(n, 0);
  });

  it('NO se puede registrar una habitación que no está asignada a su turno', async () => {
    const { l } = await escenario();
    const ajena = (await cuartos(2))[1];
    const r = await registrar(l, ajena);
    assert.equal(r.status, 403);
    assert.equal(r.datos.error, `La habitación ${ajena.numero} no está asignada a tu turno`);
    assert.equal((await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND turno_id IS NOT NULL AND empleado_limpieza_id = ?', [ajena.id, l.id]))[0].n, 0);
  });

  it('tampoco una habitación asignada a OTRA trabajadora', async () => {
    const { l } = await escenario();
    const turno = await turnoTodoElDia();
    const otra = (await cuartos(2))[1];
    await asignar(turno, await idDe('limpieza_test'), [otra.id]);
    assert.equal((await registrar(l, otra)).status, 403);
  });

  it('una trabajadora sin habitaciones asignadas hoy recibe un mensaje claro', async () => {
    const sola = await nuevaLimpiadora();
    const hab = await habitacionLibre();
    const r = await registrar(sola, hab);
    assert.equal(r.status, 403);
    assert.match(r.datos.error, /no está asignada a tu turno/);
  });

  it('NO se puede registrar una habitación ocupada (huésped sin check-out)', async () => {
    const { l, hab } = await escenario();
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'ocupada' WHERE id = ?", [hab.id]);
    const r = await registrar(l, hab);
    assert.equal(r.status, 409);
    assert.equal(r.datos.error, `La habitación ${hab.numero} está ocupada (hay un huésped sin check-out)`);
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ?", [hab.id]);
  });

  it('NO se puede registrar una habitación fuera de servicio', async () => {
    const { l, hab } = await escenario();
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'fuera_de_servicio' WHERE id = ?", [hab.id]);
    assert.equal((await registrar(l, hab)).status, 409);
    await consulta("UPDATE habitaciones SET estado_ocupacion = 'disponible' WHERE id = ?", [hab.id]);
  });

  it('NO se puede registrar dos veces la misma habitación en el turno', async () => {
    const { l, hab } = await escenario();
    assert.equal((await registrar(l, hab)).status, 201);
    const otra = await registrar(l, hab);
    assert.equal(otra.status, 409);
    assert.equal(otra.datos.error, `La habitación ${hab.numero} ya fue registrada como limpia en este turno`);
    assert.equal((await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND turno_id IS NOT NULL AND empleado_limpieza_id = ?', [hab.id, l.id]))[0].n, 1);
  });

  it('dos toques seguidos al mismo tiempo registran la habitación una sola vez', async () => {
    const { l, hab } = await escenario();
    const rs = await Promise.all([registrar(l, hab), registrar(l, hab), registrar(l, hab)]);
    assert.equal(rs.filter((r) => r.status === 201).length, 1, rs.map((r) => r.status).join(','));
    assert.equal((await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND turno_id IS NOT NULL AND empleado_limpieza_id = ?', [hab.id, l.id]))[0].n, 1);
  });

  it('"Requiere mantenimiento" exige confirmación y avisa a Mantenimiento como urgente', async () => {
    const { l, hab } = await escenario();
    const sin = await registrar(l, hab, { estado_final: 'requiere_mantenimiento' });
    assert.equal(sin.status, 400);
    assert.match(sin.datos.error, /Confirma/);
    assert.equal((await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND turno_id IS NOT NULL AND empleado_limpieza_id = ?', [hab.id, l.id]))[0].n, 0, 'sin confirmar no se guarda nada');

    const con = await registrar(l, hab, { estado_final: 'requiere_mantenimiento', confirmado: true });
    assert.equal(con.status, 201, JSON.stringify(con.datos));
    assert.match(con.datos.mensaje, /requiere mantenimiento/);
    const [obs] = await consulta("SELECT texto, destino, prioridad FROM limpieza_obs_enviadas WHERE registro_id = ?", [con.datos.registro_id]);
    assert.deepEqual([obs.texto, obs.destino, obs.prioridad], ['Requiere mantenimiento', 'mantenimiento', 'urgente']);
  });

  it('"Limpia con observación" necesita al menos una observación', async () => {
    const { l, hab } = await escenario();
    const r = await registrar(l, hab, { estado_final: 'limpia_con_observacion' });
    assert.equal(r.status, 400);
    assert.match(r.datos.error, /al menos una observación/);
  });

  it('cada observación va al área que dice el catálogo y llega a la bandeja de esa área', async () => {
    const { l, hab } = await escenario();
    const chips = (await l.get('/limpieza/observaciones-catalogo')).datos;
    const foco = chips.find((c) => c.nombre === 'Foco quemado');
    const toallaLavanderia = chips.find((c) => c.nombre === 'Falta toalla' && c.destino === 'lavanderia');
    const papel = chips.find((c) => c.nombre === 'Falta papel higiénico');

    const r = await registrar(l, hab, {
      estado_final: 'limpia_con_observacion',
      observaciones: [{ catalogo_id: foco.id }, { catalogo_id: toallaLavanderia.id }, { catalogo_id: papel.id }, { otro: 'Control remoto sin pilas' }],
    });
    assert.equal(r.status, 201, JSON.stringify(r.datos));
    assert.match(r.datos.mensaje, /limpia con observación/);
    const destinos = Object.fromEntries(r.datos.enviadas.map((o) => [o.texto, o.destino]));
    assert.deepEqual(destinos, {
      'Foco quemado': 'mantenimiento',
      'Falta toalla': 'lavanderia',
      'Falta papel higiénico': 'compras',
      'Control remoto sin pilas': 'mantenimiento',
    });

    // Bandejas: Mantenimiento (admin y limpieza), Lavandería (admin y lavandería), Compras (solo admin)
    const mant = (await limpieza.get('/limpieza/observaciones-enviadas?destino=mantenimiento')).datos;
    assert.ok(mant.some((o) => o.texto === 'Foco quemado' && o.habitacion_numero === hab.numero));
    const lav = (await como('lavanderia').get('/limpieza/observaciones-enviadas?destino=lavanderia')).datos;
    assert.ok(lav.some((o) => o.texto === 'Falta toalla' && o.habitacion_numero === hab.numero));
    const compras = (await admin.get('/limpieza/observaciones-enviadas?destino=compras')).datos;
    assert.ok(compras.some((o) => o.texto === 'Falta papel higiénico'));
    assert.equal((await recepcion.get('/limpieza/observaciones-enviadas?destino=compras')).status, 403);
    assert.equal((await como('lavanderia').get('/limpieza/observaciones-enviadas?destino=compras')).status, 403);
    assert.equal((await admin.get('/limpieza/observaciones-enviadas?destino=cocina')).status, 400);

    // El admin las ve además en su centro de notificaciones
    const alertas = (await admin.get('/notificaciones')).datos;
    assert.ok(alertas.some((a) => a.titulo === `Hab. ${hab.numero}: Foco quemado`));
  });

  it('una observación atendida sale de la bandeja y de las notificaciones', async () => {
    const { l, hab } = await escenario();
    const foco = (await l.get('/limpieza/observaciones-catalogo')).datos.find((c) => c.nombre === 'Caño gotea');
    const r = await registrar(l, hab, { estado_final: 'limpia_con_observacion', observaciones: [{ catalogo_id: foco.id }] });
    const fila = (await limpieza.get('/limpieza/observaciones-enviadas?destino=mantenimiento')).datos.find((o) => o.habitacion_numero === hab.numero && o.texto === 'Caño gotea');
    assert.ok(fila, JSON.stringify(r.datos));
    assert.equal((await recepcion.post(`/limpieza/observaciones-enviadas/${fila.id}/atender`, {})).status, 403);
    assert.equal((await limpieza.post(`/limpieza/observaciones-enviadas/${fila.id}/atender`, {})).status, 200);
    assert.ok(!(await limpieza.get('/limpieza/observaciones-enviadas?destino=mantenimiento')).datos.some((o) => o.id === fila.id));
    assert.ok(!(await admin.get('/notificaciones')).datos.some((a) => a.titulo === `Hab. ${hab.numero}: Caño gotea`));
    assert.equal((await limpieza.post('/limpieza/observaciones-enviadas/99999999/atender', {})).status, 404);
  });

  it('rechaza observaciones inexistentes o desactivadas, y datos mal formados', async () => {
    const { l, hab } = await escenario();
    assert.equal((await registrar(l, hab, { estado_final: 'limpia_con_observacion', observaciones: [{ catalogo_id: 99999999 }] })).status, 400);
    assert.equal((await registrar(l, hab, { estado_final: 'inventado' })).status, 400);
    assert.equal((await registrar(l, hab, { habitacion_id: 'abc' })).status, 400);
    assert.equal((await registrar(l, { id: 99999999 })).status, 404);
    assert.equal((await registrar(l, hab, { estado_final: 'limpia_con_observacion', observaciones: [{ otro: ' ' }] })).status, 400);
    assert.equal((await consulta('SELECT COUNT(*) n FROM limpieza_registros WHERE habitacion_id = ? AND turno_id IS NOT NULL AND empleado_limpieza_id = ?', [hab.id, l.id]))[0].n, 0);
  });

  it('el avance de la cuota sube con cada habitación y usa la cuota de temporada alta cuando rige', async () => {
    const l = await nuevaLimpiadora();
    const turno = await turnoTodoElDia({ cuota_normal: 2, cuota_alta: 5 });
    const [a, b] = await cuartos(2);
    await asignar(turno, l.id, [a.id, b.id]);
    assert.equal((await registrar(l, a)).datos.avance, 1);
    const segunda = await registrar(l, b);
    assert.equal(segunda.datos.avance, 2);
    assert.deepEqual(segunda.datos.cuota, { objetivo: 2, alta: false });

    await admin.put('/limpieza-config/temporada-alta', { activa: true, desde: lima(-1440).fecha, hasta: lima(1440).fecha });
    const mi = (await l.get('/limpieza/mi-turno')).datos;
    assert.deepEqual(mi.cuota, { objetivo: 5, alta: true });
    assert.equal(mi.avance, 2);
    await admin.put('/limpieza-config/temporada-alta', { activa: false, desde: null, hasta: null });
  });
});
