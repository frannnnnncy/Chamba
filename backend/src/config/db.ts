import mysql from 'mysql2/promise';
import { env } from './env.js';

/**
 * Pool de conexiones MySQL.
 * Usar pool en vez de conexión única permite manejar múltiples queries
 * en paralelo sin bloquear el servidor.
 */
export const db = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  waitForConnections: true,
  connectionLimit: env.DB_POOL_SIZE,
  // Si se llena la cola, la petición falla rápido con "servidor ocupado" en lugar de quedarse esperando para siempre
  queueLimit: env.DB_QUEUE_LIMIT,
  // La nube corta conexiones que llevan rato quietas: se mantienen vivas y se reciclan las ociosas
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  connectTimeout: 10_000,
  maxIdle: Math.min(5, env.DB_POOL_SIZE),
  idleTimeout: 60_000,
  // Importante: que devuelva fechas como strings, no como objetos Date
  // (evita problemas de timezone entre MySQL y Node)
  dateStrings: true,
  // Soporta múltiples queries en una sola llamada (útil para el seed)
  multipleStatements: false,
  // Charset
  charset: 'utf8mb4',
  // Las fechas que se envían a MySQL se convierten a la hora de Perú
  timezone: env.DB_TIMEZONE,
});

// NOW(), CURDATE() y los turnos se evalúan en MySQL: cada conexión usa la hora de Perú,
// sea cual sea la zona del servidor de base de datos.
db.pool.on('connection', (conexion) => {
  conexion.query(`SET time_zone = '${env.DB_TIMEZONE}'`);
  if (env.DB_SQL_MODE) conexion.query(`SET SESSION sql_mode = '${env.DB_SQL_MODE.replace(/'/g, '')}'`);
});

/**
 * Verifica que la BD esté accesible al arrancar el servidor.
 * Si falla, el servidor no inicia (mejor fallar rápido que silencioso).
 */
export async function testDbConnection(): Promise<void> {
  try {
    const conn = await db.getConnection();
    await conn.ping();
    conn.release();
    console.log(`✅ Conectado a MySQL: ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`);
  } catch (error) {
    console.error('❌ No se pudo conectar a MySQL:');
    if (error instanceof Error) {
      console.error('   Mensaje:', error.message);
      // Pistas según el código de error
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ECONNREFUSED') {
        console.error('   💡 ¿Está corriendo MySQL? Inicia XAMPP/Laragon.');
      } else if (code === 'ER_BAD_DB_ERROR') {
        console.error('   💡 La BD "hotel_system" no existe. Importa schema.sql + seed.sql.');
      } else if (code === 'ER_ACCESS_DENIED_ERROR') {
        console.error('   💡 Usuario/contraseña incorrectos. Revisa tu .env');
      }
    }
    throw error;
  }
}
