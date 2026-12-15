// ============================================================================
// ejecutar.mjs — corre TODAS las pruebas automáticas del sistema con un comando:
//
//   cd backend
//   npm run test:api
//
// Qué hace:
//   1. Crea una base de datos de PRUEBA aparte (hotel_test), desde cero, con los
//      mismos archivos SQL que se usan en el servidor (database/produccion).
//   2. Crea 4 usuarios de prueba (admin, recepción, limpieza, lavandería).
//   3. Levanta el backend en otro puerto (3200), con el reloj del sistema en UTC y
//      MySQL en modo estricto, igual que un servidor real.
//   4. Ejecuta los archivos *.test.mjs y escribe el informe en tests/resultados/.
//   5. Apaga el backend.
//
// NUNCA toca tu base real: se niega a correr si el nombre de la base no termina en "_test".
//
// Variables opcionales: TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER, TEST_DB_PASSWORD,
// TEST_DB_NAME, TEST_PORT, MYSQL_BIN (ruta al programa "mysql").
// ============================================================================

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { USUARIOS } from './helpers.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const backend = resolve(aqui, '..');
const raiz = resolve(backend, '..');

const cfg = {
  host: process.env.TEST_DB_HOST ?? 'localhost',
  port: Number(process.env.TEST_DB_PORT ?? 3306),
  user: process.env.TEST_DB_USER ?? 'root',
  password: process.env.TEST_DB_PASSWORD ?? '',
  database: process.env.TEST_DB_NAME ?? 'hotel_test',
  puerto: Number(process.env.TEST_PORT ?? 3200),
};

if (!/_test$/.test(cfg.database)) {
  console.error(`❌ Por seguridad el nombre de la base de pruebas debe terminar en "_test" (recibí "${cfg.database}").`);
  process.exit(2);
}

function buscarMysql() {
  const candidatos = [process.env.MYSQL_BIN, 'mysql', 'C:\\xampp\\mysql\\bin\\mysql.exe', '/usr/bin/mysql', '/usr/local/bin/mysql'].filter(Boolean);
  for (const c of candidatos) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8' });
    if (r.status === 0) return c;
  }
  console.error('❌ No encuentro el programa "mysql". Define MYSQL_BIN con su ruta (en XAMPP: C:\\xampp\\mysql\\bin\\mysql.exe).');
  process.exit(2);
}

function importarSql(mysqlBin, archivo) {
  // La importación se hace en modo estricto, como en un hosting: si un dato del SQL no es válido, falla aquí
  const args = ['-h', cfg.host, '-P', String(cfg.port), '-u', cfg.user, '--default-character-set=utf8mb4',
    "--init-command=SET SESSION sql_mode='STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'"];
  if (cfg.password) args.push(`-p${cfg.password}`);
  args.push(cfg.database);
  const r = spawnSync(mysqlBin, args, { input: readFileSync(archivo), encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`❌ Falló la importación de ${archivo}:\n${r.stderr}`);
    process.exit(2);
  }
}

async function prepararBase() {
  console.log(`\n▶ Preparando la base de pruebas "${cfg.database}" en ${cfg.host}:${cfg.port}`);
  let admin;
  try {
    admin = await mysql.createConnection({ host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password });
  } catch (e) {
    console.error(`❌ No pude conectar a MySQL en ${cfg.host}:${cfg.port} (${e.code ?? e.message ?? 'sin respuesta'}). ¿Está encendido XAMPP?`);
    process.exit(2);
  }
  await admin.query(`DROP DATABASE IF EXISTS \`${cfg.database}\``);
  await admin.query(`CREATE DATABASE \`${cfg.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();

  const mysqlBin = buscarMysql();
  importarSql(mysqlBin, join(raiz, 'database', 'produccion', '01_estructura.sql'));
  importarSql(mysqlBin, join(raiz, 'database', 'produccion', '02_datos_iniciales.sql'));

  const db = await mysql.createConnection({ host: cfg.host, port: cfg.port, user: cfg.user, password: cfg.password, database: cfg.database });
  for (const [clave, u] of Object.entries(USUARIOS)) {
    const hash = bcrypt.hashSync(u.password, 4);
    await db.query(
      'INSERT INTO usuarios (username, password_hash, nombres, apellidos, rol, activo) VALUES (?, ?, ?, ?, ?, 1)',
      [u.username, hash, `Prueba ${clave}`, 'Test', u.rol]
    );
  }
  await db.end();
  console.log('  ✓ estructura + datos iniciales + 4 usuarios de prueba');
}

async function esperarServidor(url, intentos = 60) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return true;
    } catch {
      /* todavía no arranca */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function levantarBackend() {
  const env = {
    ...process.env,
    TZ: 'UTC', // el reloj del sistema NO es el de Perú, a propósito (como en un hosting)
    NODE_ENV: 'test',
    PORT: String(cfg.puerto),
    CORS_ORIGIN: `http://localhost:${cfg.puerto},http://origen-permitido.test`,
    DB_HOST: cfg.host,
    DB_PORT: String(cfg.port),
    DB_USER: cfg.user,
    DB_PASSWORD: cfg.password,
    DB_NAME: cfg.database,
    ADMIN_RECOVERY_EMAIL: 'respaldo@prueba.invalid', // correo simulado: no se envía a ninguna parte
    SMTP_HOST: 'json',
    CRON_TOKEN: 'clave-de-prueba-para-la-tarea-programada', // la tarea de Plesk que pide el resumen diario
    RECOVERY_RATE_LIMIT: '100000', // varias pruebas piden restablecer desde la misma IP
    API_RATE_LIMIT_PER_MINUTE: "100000", // las pruebas disparan cientos de peticiones por segundo desde una sola IP
    APP_TZ: 'America/Lima',
    DB_TIMEZONE: '-05:00',
    DB_SQL_MODE: 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION',
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    BCRYPT_ROUNDS: '4',
  };
  const hijo = spawn(process.execPath, ['--import', 'tsx', 'src/index.ts'], { cwd: backend, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  hijo.stdout.on('data', (d) => (log += d));
  hijo.stderr.on('data', (d) => (log += d));
  hijo.log = () => log;
  return hijo;
}

async function main() {
  const soloArchivos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  await prepararBase();

  console.log(`▶ Levantando el backend de pruebas en el puerto ${cfg.puerto} (reloj del sistema en UTC, SQL estricto)`);
  const servidor = levantarBackend();
  const apagar = () => {
    if (!servidor.killed) servidor.kill();
  };
  process.on('exit', apagar);
  process.on('SIGINT', () => process.exit(130));

  const base = `http://localhost:${cfg.puerto}`;
  if (!(await esperarServidor(base))) {
    console.error('❌ El backend no arrancó:\n' + servidor.log());
    apagar();
    process.exit(2);
  }
  console.log('  ✓ backend listo\n');

  const carpetaResultados = join(aqui, 'resultados');
  mkdirSync(carpetaResultados, { recursive: true });
  const fecha = new Date().toISOString().slice(0, 10);
  const informe = join(carpetaResultados, `junit-${fecha}.xml`);

  const archivos = soloArchivos.length
    ? soloArchivos.map((a) => resolve(a))
    : readdirSync(aqui).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join(aqui, f));

  const r = spawnSync(
    process.execPath,
    [
      '--test',
      '--test-concurrency=1', // los archivos se ejecutan en orden, uno por uno (comparten la base)
      '--test-reporter=spec', '--test-reporter-destination=stdout',
      '--test-reporter=junit', `--test-reporter-destination=${informe}`,
      ...archivos,
    ],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        TEST_BASE_URL: base,
        TEST_DB_HOST: cfg.host,
        TEST_DB_PORT: String(cfg.port),
        TEST_DB_USER: cfg.user,
        TEST_DB_PASSWORD: cfg.password,
        TEST_DB_NAME: cfg.database,
      },
    }
  );

  apagar();
  if (existsSync(informe)) console.log(`\n📄 Informe JUnit: ${informe}`);
  process.exit(r.status ?? 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
