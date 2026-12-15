// La zona horaria se fija ANTES que cualquier otro módulo (ver config/zonaHoraria.ts)
import './config/zonaHoraria.js';
import path from 'path';
import { existsSync } from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { env } from './config/env.js';
import { origenPermitido } from './config/cors.js';
import { db, testDbConnection } from './config/db.js';
import { initSockets } from './sockets/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { BadRequestError } from './utils/errors.js';

import { authRouter } from './routes/auth.routes.js';
import { habitacionesRouter } from './routes/habitaciones.routes.js';
import { clientesRouter } from './routes/clientes.routes.js';
import { limpiezaRouter } from './routes/limpieza.routes.js';
import { tarifasRouter } from './routes/tarifas.routes.js';
import { reservasRouter } from './routes/reservas.routes.js';
import { personalRouter } from './routes/personal.routes.js';
import { productosRouter } from './routes/productos.routes.js';
import { categoriasTiendaRouter } from './routes/categoriasTienda.routes.js';
import { notificacionesRouter } from './routes/notificaciones.routes.js';
import { lavanderiaRouter } from './routes/lavanderia.routes.js';
import { almacenRouter } from './routes/almacen.routes.js';
import { cajaAperturaRouter } from './routes/cajaApertura.routes.js';
import { mantenimientoRouter } from './routes/mantenimiento.routes.js';
import { reportesRouter } from './routes/reportes.routes.js';
import { configuracionRouter } from './routes/configuracion.routes.js';
import { cobrosRouter } from './routes/cobros.routes.js';
import { cajaRouter } from './routes/caja.routes.js';
import { comprasInsumosRouter } from './routes/comprasInsumos.routes.js';
import { presupuestoRouter } from './routes/presupuesto.routes.js';
import { cuotaLimpiezaRouter } from './routes/cuotaLimpieza.routes.js';
import { recepcionRouter } from './routes/recepcion.routes.js';
import { turnosRouter } from './routes/turnos.routes.js';
import { calendarioRouter } from './routes/calendario.routes.js';
import { cronRouter } from './routes/cron.routes.js';
import { lavanderiaChecklistRouter } from './routes/lavanderiaChecklist.routes.js';
import { observacionesRouter } from './routes/observaciones.routes.js';
import { reportesPersonalRouter } from './routes/reportesPersonal.routes.js';
import { tarifasHorasSalidaRouter } from './routes/tarifasHorasSalida.routes.js';
import { cobrosHoraExtraRouter } from './routes/cobrosHoraExtra.routes.js';
import { comunicadosRouter } from './routes/comunicados.routes.js';
import { pagosTrabajadoresRouter } from './routes/pagosTrabajadores.routes.js';
import { checklistItemsRouter } from './routes/checklistItems.routes.js';
import { limpiezaRapidaRouter } from './routes/limpiezaRapida.routes.js';
import { limpiezaChecklistRouter } from './routes/limpiezaChecklist.routes.js';
import { limpiezaConfigRouter } from './routes/limpiezaConfig.routes.js';

async function main() {
  await testDbConnection();

  const app = express();

  // Detrás del proxy del hosting (Plesk/nginx): usar la IP real del cliente y reconocer HTTPS
  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // la pantalla usa estilos en línea; el resto de protecciones sí van
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      // "Continuar con Google" abre una ventana emergente: con 'same-origin' el navegador le cortaría la respuesta
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      hsts: env.NODE_ENV === 'production',
    })
  );

  app.use(
    cors((req, callback) => {
      // Origen permitido: se devuelven las cabeceras CORS. Origen ajeno: no se devuelven, y el navegador bloquea la respuesta.
      callback(null, { origin: origenPermitido(req.headers.origin, req.headers.host), credentials: true });
    })
  );

  // Respuestas comprimidas: las pantallas cargan mucho más rápido con datos móviles
  app.use(compression());

  // Tamaño máximo de lo que se envía al servidor (protege la memoria)
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Los datos de la API nunca se guardan en caché del navegador, del hosting ni de proxys:
  // lo que ve el personal es siempre lo último
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Una petición que tarda demasiado se corta con un aviso claro en vez de dejar la pantalla colgada
  app.use('/api', (req, res, next) => {
    const t = setTimeout(() => {
      if (!res.headersSent) {
        console.warn(`⏱️  Petición lenta cortada: ${req.method} ${req.originalUrl}`);
        res.status(503).json({ error: 'El servidor tardó demasiado en responder. Inténtalo de nuevo en unos segundos.' });
      }
    }, env.REQUEST_TIMEOUT_SECONDS * 1000);
    res.on('finish', () => clearTimeout(t));
    res.on('close', () => clearTimeout(t));
    next();
  });

  // Se avisa en el registro de cualquier petición que pase de 2 segundos (para encontrar consultas pesadas)
  app.use('/api', (req, res, next) => {
    const inicio = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - inicio;
      if (ms > 2000) console.warn(`🐢 Lenta (${ms} ms): ${req.method} ${req.originalUrl.split('?')[0]}`);
    });
    next();
  });

  // Estado del servidor. /api/health responde siempre; /api/health/ready además comprueba la base de datos
  // (sirve para que el hosting o un monitor externo avise si algo se cayó)
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', env: env.NODE_ENV, timestamp: new Date().toISOString() });
  });
  app.get('/api/health/ready', async (_req, res) => {
    try {
      await Promise.race([
        db.query('SELECT 1'),
        new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('timeout')), 3000)),
      ]);
      res.json({ status: 'ok', db: 'ok', uptime_s: Math.round(process.uptime()) });
    } catch {
      res.status(503).json({ status: 'degradado', db: 'sin respuesta' });
    }
  });

  // Freno general a la API. Los equipos del hotel comparten una misma IP, por eso el límite es amplio:
  // detiene a un robot que repite miles de peticiones, no al personal trabajando.
  // (el ingreso tiene su propio freno más estricto, más abajo)
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      limit: env.API_RATE_LIMIT_PER_MINUTE,
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => req.path.startsWith('/health'),
      message: { error: 'Demasiadas peticiones seguidas. Espera un momento e inténtalo de nuevo.' },
    })
  );

  // Un identificador de la dirección (/algo/:id) que no sea un número da 400, no un error 500 de la base de datos
  const todasLasRutas = [authRouter, habitacionesRouter, clientesRouter, limpiezaRouter, tarifasRouter, reservasRouter, personalRouter,
    productosRouter, categoriasTiendaRouter, notificacionesRouter, lavanderiaRouter, almacenRouter, cajaAperturaRouter, mantenimientoRouter,
    reportesRouter, configuracionRouter, cobrosRouter, cajaRouter, comprasInsumosRouter, presupuestoRouter, cuotaLimpiezaRouter,
    recepcionRouter, turnosRouter, calendarioRouter, lavanderiaChecklistRouter, observacionesRouter, reportesPersonalRouter,
    tarifasHorasSalidaRouter, cobrosHoraExtraRouter, comunicadosRouter, pagosTrabajadoresRouter, checklistItemsRouter,
    limpiezaRapidaRouter, limpiezaConfigRouter];
  for (const ruta of todasLasRutas) {
    for (const nombre of ['id', 'habitacionId', 'incidenteId', 'acompananteId']) {
      ruta.param(nombre, (_req, _res, next, valor) => {
        if (!/^\d{1,10}$/.test(String(valor))) return next(new BadRequestError('Identificador inválido'));
        next();
      });
    }
  }

  // Freno a adivinar contraseñas: 10 intentos FALLIDOS por usuario y dirección cada 15 minutos
  // (los ingresos correctos no cuentan, así que el personal de un mismo Wi-Fi no se bloquea entre sí)
  app.use(
    '/api/auth/login',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      skipSuccessfulRequests: true,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => `${req.ip}|${String(req.body?.username ?? '').toLowerCase()}`,
      message: { error: 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.' },
    })
  );

  // Ingreso con Google: 20 intentos fallidos por IP cada 15 minutos
  app.use(
    '/api/auth/google',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true, standardHeaders: true, legacyHeaders: false,
      message: { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' } })
  );

  // Pedir restablecer contraseña: 5 solicitudes por IP cada 15 minutos (evita llenar de avisos al administrador)
  app.use(
    '/api/auth/olvide-password',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: env.RECOVERY_RATE_LIMIT,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Ya enviaste varias solicitudes. Espera unos minutos o avisa al administrador.' },
    })
  );
  // Código del administrador: 10 intentos por IP cada 15 minutos (además del tope de 5 por código)
  app.use(
    '/api/auth/restablecer-con-codigo',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: env.RECOVERY_RATE_LIMIT * 2, standardHeaders: true, legacyHeaders: false,
      message: { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' } })
  );
  // Cambiar contraseña: 10 intentos por IP cada 15 minutos (la actual se comprueba con bcrypt)
  app.use(
    '/api/auth/cambiar-password',
    rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
      message: { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' } })
  );

  app.use('/api/auth', authRouter);
  app.use('/api/habitaciones', habitacionesRouter);
  app.use('/api/clientes', clientesRouter);
  app.use('/api/limpieza', limpiezaRouter);
  app.use('/api/limpieza', limpiezaRapidaRouter);
  app.use('/api/limpieza-config', limpiezaConfigRouter);
  app.use('/api/tarifas', tarifasRouter);
  app.use('/api/reservas', reservasRouter);
  app.use('/api/personal', personalRouter);
  app.use('/api/productos', productosRouter);
  app.use('/api/categorias-tienda', categoriasTiendaRouter);
  app.use('/api/notificaciones', notificacionesRouter);
  app.use('/api/lavanderia', lavanderiaRouter);
  app.use('/api/almacen', almacenRouter);
  app.use('/api/caja-apertura', cajaAperturaRouter);
  app.use('/api/mantenimiento', mantenimientoRouter);
  app.use('/api/reportes', reportesRouter);
  app.use('/api/configuracion', configuracionRouter);
  app.use('/api/cobros', cobrosRouter);
  app.use('/api/caja', cajaRouter);
  app.use('/api/compras-insumos', comprasInsumosRouter);
  app.use('/api/presupuesto', presupuestoRouter);
  app.use('/api/cuota-limpieza', cuotaLimpiezaRouter);
  app.use('/api/recepcion', recepcionRouter);
  app.use('/api/turnos', turnosRouter);
  app.use('/api/calendario', calendarioRouter);
  app.use('/api/cron', cronRouter);
  app.use('/api/lavanderia-checklist', lavanderiaChecklistRouter);
  app.use('/api/limpieza-checklist', limpiezaChecklistRouter);
  app.use('/api/observaciones', observacionesRouter);
  app.use('/api/reportes-personal', reportesPersonalRouter);
  app.use('/api/tarifas-horas-salida', tarifasHorasSalidaRouter);
  app.use('/api/checklist-items', checklistItemsRouter);
  app.use('/api/cobros-hora-extra', cobrosHoraExtraRouter);
  app.use('/api/comunicados', comunicadosRouter);
  app.use('/api/pagos-trabajadores', pagosTrabajadoresRouter);

  // La pantalla (frontend compilado) la sirve este mismo servidor: una sola aplicación, un solo dominio
  const carpetaPantalla = path.resolve(__dirname, '../public');
  if (existsSync(path.join(carpetaPantalla, 'index.html'))) {
    app.use(
      express.static(carpetaPantalla, {
        index: false,
        setHeaders: (res, archivo) => {
          // Los archivos de /assets llevan el contenido en el nombre: se pueden guardar un año
          if (archivo.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    // Cualquier otra ruta que no sea de la API es de la pantalla (rutas internas como /reservas)
    app.get(/^\/(?!api(\/|$)|socket\.io(\/|$)).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(carpetaPantalla, 'index.html'));
    });
    console.log(`🖥️  Sirviendo la pantalla desde ${carpetaPantalla}`);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  const httpServer = createServer(app);
  initSockets(httpServer);

  // Tiempos del servidor: cortan conexiones lentas o abandonadas (ataques de "conexión lenta" y equipos caídos).
  // keepAlive por encima de los 60 s típicos del proxy de la nube, para que no corte una conexión que aún se reutiliza.
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = (env.REQUEST_TIMEOUT_SECONDS + 10) * 1000;

  httpServer.listen(env.PORT, () => {
    console.log('');
    console.log('╔════════════════════════════════════════════╗');
    console.log('║   🏨 Hotel System Backend                  ║');
    console.log('╠════════════════════════════════════════════╣');
    console.log(`║   📡 API:        http://localhost:${env.PORT}     ║`);
    console.log(`║   🔌 Socket.IO:  http://localhost:${env.PORT}     ║`);
    console.log(`║   🌍 Entorno:    ${env.NODE_ENV.padEnd(26)}║`);
    console.log('╚════════════════════════════════════════════╝');
    console.log('');
    console.log('Endpoints principales:');
    console.log('  /api/auth, /api/habitaciones, /api/clientes');
    console.log('  /api/limpieza, /api/reservas, /api/tarifas');
    console.log('  /api/personal, /api/productos');
    console.log('  /api/reportes, /api/configuracion');
    console.log('  /api/cobros, /api/caja ⭐');
    console.log('  /api/compras-insumos ⭐');
    console.log('  /api/presupuesto ⭐');
    console.log('  /api/cuota-limpieza ⭐');
    console.log('  /api/recepcion ⭐');
    console.log('  /api/turnos ⭐');
    console.log('  /api/calendario ⭐');
    console.log('  /api/lavanderia-checklist ⭐');
    console.log('  /api/observaciones ⭐');
    console.log('  /api/reportes-personal ⭐');
    console.log('  /api/tarifas-horas-salida ⭐');
    console.log('  /api/cobros-hora-extra ⭐');
    console.log('  /api/comunicados ⭐');
    console.log('  /api/pagos-trabajadores ⭐');
    console.log('');
  });

  // Cierre ordenado (al reiniciar o actualizar en la nube): termina lo que está en curso y, si algo se
  // queda colgado, fuerza el cierre a los 10 segundos para que el servicio no quede a medias.
  let cerrando = false;
  const shutdown = async (signal: string) => {
    if (cerrando) return;
    cerrando = true;
    console.log(`\n📥 Recibida señal ${signal}, cerrando...`);
    const forzar = setTimeout(() => { console.error('Cierre forzado por demora'); process.exit(1); }, 10_000);
    forzar.unref();
    httpServer.close();
    httpServer.closeIdleConnections?.();
    try { await db.end(); } catch { /* ya cerrada */ }
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('uncaughtException', (err) => { console.error('Uncaught:', err); });
process.on('unhandledRejection', (err) => { console.error('Unhandled:', err); });

main().catch((err) => {
  console.error('💥 Fallo al iniciar:', err);
  process.exit(1);
});
