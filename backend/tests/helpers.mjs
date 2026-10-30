// ============================================================================
// helpers.mjs — utilidades compartidas por todas las pruebas
// ============================================================================

import mysql from 'mysql2/promise';

export const BASE = process.env.TEST_BASE_URL ?? 'http://localhost:3200';
export const API = `${BASE}/api`;

/** Usuarios de prueba (solo existen en la base hotel_test) */
export const USUARIOS = {
  admin: { username: 'admin_test', password: 'Admin-Test-123', rol: 'admin' },
  recepcion: { username: 'recepcion_test', password: 'Recepcion-Test-123', rol: 'recepcionista' },
  limpieza: { username: 'limpieza_test', password: 'Limpieza-Test-123', rol: 'limpieza' },
  lavanderia: { username: 'lavanderia_test', password: 'Lavanderia-Test-123', rol: 'lavanderia' },
};

// ----------------------------------------------------------------------------
// Cliente HTTP
// ----------------------------------------------------------------------------

async function peticion(metodo, ruta, { cuerpo, token, cabeceras } = {}) {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...cabeceras,
    },
    body: cuerpo !== undefined ? (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) : undefined,
  });
  const texto = await r.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  return { status: r.status, datos, cabeceras: r.headers };
}

const tokens = {};

export async function iniciarSesion(rol) {
  if (tokens[rol]) return tokens[rol];
  const u = USUARIOS[rol];
  const r = await peticion('POST', '/auth/login', { cuerpo: { username: u.username, password: u.password } });
  if (r.status !== 200) throw new Error(`No pude iniciar sesión como ${rol}: ${r.status} ${JSON.stringify(r.datos)}`);
  tokens[rol] = r.datos.accessToken;
  return tokens[rol];
}

/** Cliente de la API con la sesión de un rol: como('admin').get('/habitaciones') */
export function como(rol) {
  const conToken = async (metodo, ruta, cuerpo, cabeceras) =>
    peticion(metodo, ruta, { cuerpo, token: rol ? await iniciarSesion(rol) : undefined, cabeceras });
  return {
    get: (ruta, cabeceras) => conToken('GET', ruta, undefined, cabeceras),
    post: (ruta, cuerpo = {}, cabeceras) => conToken('POST', ruta, cuerpo, cabeceras),
    put: (ruta, cuerpo = {}) => conToken('PUT', ruta, cuerpo),
    patch: (ruta, cuerpo = {}) => conToken('PATCH', ruta, cuerpo),
    delete: (ruta) => conToken('DELETE', ruta),
  };
}

export const sinSesion = como(null);
export { peticion };

// ----------------------------------------------------------------------------
// Base de datos (acceso directo, solo para preparar y comprobar)
// ----------------------------------------------------------------------------

let conexion;
export async function bd() {
  conexion ??= await mysql.createConnection({
    host: process.env.TEST_DB_HOST ?? 'localhost',
    port: Number(process.env.TEST_DB_PORT ?? 3306),
    user: process.env.TEST_DB_USER ?? 'root',
    password: process.env.TEST_DB_PASSWORD ?? '',
    database: process.env.TEST_DB_NAME ?? 'hotel_test',
    dateStrings: true,
    timezone: '-05:00',
  });
  return conexion;
}

export async function consulta(sql, parametros = []) {
  const [filas] = await (await bd()).query(sql, parametros);
  return filas;
}

export async function cerrarBd() {
  if (conexion) await conexion.end();
  conexion = undefined;
}

// ----------------------------------------------------------------------------
// Fechas en hora de Perú (el servidor trabaja siempre en America/Lima)
// ----------------------------------------------------------------------------

export function lima(desplazamientoMinutos = 0) {
  const d = new Date(Date.now() + desplazamientoMinutos * 60000);
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value])
  );
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, hora: `${p.hour}:${p.minute}`, iso: `${fecha}T${p.hour}:${p.minute}`, sql: `${fecha} ${p.hour}:${p.minute}:${p.second}` };
}

export const minutos = { hora: 60, dia: 1440 };

// ----------------------------------------------------------------------------
// Datos de ayuda
// ----------------------------------------------------------------------------

let contador = 0;
export function unico() {
  contador += 1;
  return `${Date.now().toString(36)}${contador}`;
}

/** Deja todas las habitaciones libres y limpias y cancela las reservas activas (estado limpio para cada archivo de pruebas) */
export async function reiniciarHabitaciones() {
  await consulta("UPDATE reservas SET estado = 'cancelada' WHERE estado IN ('activa','fecha_abierta')");
  await consulta("UPDATE habitaciones SET estado_ocupacion = 'disponible', estado_limpieza = 'limpia' WHERE activo = 1");
}

/** Una habitación libre y limpia (opcionalmente de un tipo). Cada llamada, tras usarse, deja de estar libre. */
export async function habitacionLibre(tipo, yaReinicio = false) {
  const filas = await consulta(
    `SELECT h.id, h.numero, h.tipo, h.precio_base_noche FROM habitaciones h
     WHERE h.activo = 1 AND h.estado_ocupacion = 'disponible' AND h.estado_limpieza = 'limpia'
       AND NOT EXISTS (SELECT 1 FROM reservas r WHERE r.habitacion_id = h.id AND r.estado = 'activa')
       ${tipo ? 'AND h.tipo = ?' : ''}
     ORDER BY h.id LIMIT 1`,
    tipo ? [tipo] : []
  );
  if (!filas[0]) {
    if (yaReinicio) throw new Error(`No hay habitaciones libres${tipo ? ` de tipo ${tipo}` : ''}`);
    await reiniciarHabitaciones(); // cada prueba es independiente: se vuelven a liberar las habitaciones
    return habitacionLibre(tipo, true);
  }
  return { ...filas[0], precio_base_noche: Number(filas[0].precio_base_noche) };
}

export async function crearCliente(extra = {}) {
  const documento = String(Math.floor(10000000 + Math.random() * 89999999));
  const r = await como('admin').post('/clientes', {
    tipo_documento: 'DNI', numero_documento: documento, nombres: 'Cliente', apellidos: `Prueba ${unico()}`, nacionalidad: 'Peruana', ...extra,
  });
  if (r.status !== 201) throw new Error(`No pude crear el cliente: ${r.status} ${JSON.stringify(r.datos)}`);
  return r.datos.id;
}

/**
 * Crea una reserva por noche. `entradaMin` y `salidaMin` son minutos respecto a ahora (negativo = pasado).
 * Por defecto: entró hace 1 hora y sale en 1 día.
 */
export async function crearReserva({ habitacionId, clienteId, entradaMin = -60, salidaMin = 24 * 60, tipo = 'por_noche', precio = 40, pagado = 0, metodo = 'efectivo', rol = 'admin', extra = {} }) {
  return como(rol).post('/reservas', {
    cliente_id: clienteId,
    habitacion_id: habitacionId,
    fecha_check_in: lima(entradaMin).iso,
    fecha_check_out: lima(salidaMin).iso,
    noches: tipo === 'por_noche' ? 1 : null,
    horas: tipo === 'por_horas' ? 3 : null,
    tipo_estancia: tipo,
    precio_total: precio,
    ...(pagado > 0 ? { monto_pagado: pagado, estado_pago: pagado >= precio ? 'pagado' : 'parcial', metodo_pago: metodo } : {}),
    ...extra,
  });
}

export const redondear = (n) => Math.round(Number(n) * 100) / 100;
