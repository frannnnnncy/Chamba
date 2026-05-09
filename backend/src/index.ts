import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { env } from './config/env.js';
import { db, testDbConnection } from './config/db.js';
import { initSockets } from './sockets/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

import { authRouter } from './routes/auth.routes.js';
import { habitacionesRouter } from './routes/habitaciones.routes.js';
import { clientesRouter } from './routes/clientes.routes.js';
import { limpiezaRouter } from './routes/limpieza.routes.js';
import { tarifasRouter } from './routes/tarifas.routes.js';
import { reservasRouter } from './routes/reservas.routes.js';
import { personalRouter } from './routes/personal.routes.js';
import { productosRouter } from './routes/productos.routes.js';
import { reportesRouter } from './routes/reportes.routes.js';
import { configuracionRouter } from './routes/configuracion.routes.js';
import { cobrosRouter } from './routes/cobros.routes.js';

/**
 * Función principal que inicializa y arranca el servidor.
 * Realiza validaciones de configuración y conexión a BD antes de iniciar.
 */
async function main() {
  // Verificar conexión a base de datos
  await testDbConnection();

  // Configurar Express
  const app = express();

  // Middlewares globales
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Health check endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      env: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      version: '1.0.0',
    });
  });

  // Root endpoints for browser/API discovery
  app.get('/', (_req, res) => {
    res.json({
      message: 'Hotel System Backend',
      status: 'ok',
      api: '/api',
      health: '/api/health',
    });
  });

  app.get('/api', (_req, res) => {
    res.json({
      message: 'Hotel System API',
      status: 'ok',
      endpoints: [
        '/api/health',
        '/api/auth',
        '/api/habitaciones',
        '/api/clientes',
        '/api/limpieza',
        '/api/tarifas',
        '/api/reservas',
        '/api/personal',
        '/api/productos',
        '/api/reportes',
        '/api/configuracion',
        '/api/cobros',
      ],
    });
  });

  // Rutas de la API
  app.use('/api/auth', authRouter);
  app.use('/api/habitaciones', habitacionesRouter);
  app.use('/api/clientes', clientesRouter);
  app.use('/api/limpieza', limpiezaRouter);
  app.use('/api/tarifas', tarifasRouter);
  app.use('/api/reservas', reservasRouter);
  app.use('/api/personal', personalRouter);
  app.use('/api/productos', productosRouter);
  app.use('/api/reportes', reportesRouter);
  app.use('/api/configuracion', configuracionRouter);
  app.use('/api/cobros', cobrosRouter);

  // Middlewares de error (deben ir al final)
  app.use(notFoundHandler);
  app.use(errorHandler);

  // Crear servidor HTTP y configurar Socket.IO
  const httpServer = createServer(app);
  initSockets(httpServer);

  // Manejador de errores del servidor
  httpServer.on('error', (error) => {
    if (error instanceof Error) {
      const errno = (error as NodeJS.ErrnoException).code;
      if (errno === 'EADDRINUSE') {
        console.error(`❌ El puerto ${env.PORT} ya está en uso. Cierra el proceso que lo usa o cambia PORT en tu .env.`);
      } else if (errno === 'EACCES') {
        console.error(`❌ No tienes permiso para usar el puerto ${env.PORT}. Usa un puerto mayor a 1024 o ejecuta con permisos elevados.`);
      } else {
        console.error('❌ Error al iniciar el servidor:', error.message);
      }
    }
    process.exit(1);
  });

  // Iniciar servidor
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
    console.log('  /api/reportes, /api/configuracion, /api/cobros');
    console.log('');
  });

  // Configurar señales de cierre graceful
  const shutdown = async (signal: string) => {
    console.log(`\n📥 Recibida señal ${signal}, cerrando servidor...`);
    httpServer.close(async () => {
      await db.end();
      console.log('✅ Servidor cerrado correctamente');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// Ejecutar aplicación
main().catch((err) => {
  console.error('💥 Error fatal al iniciar la aplicación:', err);
  process.exit(1);
});
