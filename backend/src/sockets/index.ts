import { Server as SocketServer } from 'socket.io';
import type { Server as HttpServer } from 'http';
import { verifyAccessToken } from '../utils/auth.js';
import { env } from '../config/env.js';
import type { Rol } from '../types/index.js';

let io: SocketServer | null = null;

/**
 * Inicializa Socket.IO sobre el servidor HTTP.
 * Cada cliente se autentica con el accessToken al conectarse.
 * Después se une a "rooms" según su rol para recibir solo lo que le compete.
 */
export function initSockets(httpServer: HttpServer): SocketServer {
  io = new SocketServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN,
      credentials: true,
    },
  });

  // Autenticación: el cliente envía el token en el handshake
  io.use((socket, next) => {
    const token =
      (socket.handshake.auth as { token?: string })?.token ??
      (socket.handshake.query?.token as string | undefined);

    if (!token) {
      return next(new Error('Token requerido'));
    }

    try {
      const payload = verifyAccessToken(token);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error('Token inválido'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as { userId: number; username: string; rol: Rol };
    console.log(`🔌 Socket conectado: ${user.username} (${user.rol})`);

    // Cada usuario se une a la room de su rol
    if (user.rol === 'admin') {
      socket.join('admin');
    } else if (user.rol === 'recepcionista') {
      socket.join('recepcion');
    } else if (user.rol === 'limpieza') {
      socket.join('limpieza');
    }

    // Room personal para mensajes directos al usuario
    socket.join(`user:${user.userId}`);

    socket.on('disconnect', (reason) => {
      console.log(`🔌 Socket desconectado: ${user.username} (${reason})`);
    });

    // Heartbeat opcional
    socket.on('ping:hello', (cb: (data: unknown) => void) => {
      if (typeof cb === 'function') cb({ ok: true, server_time: new Date().toISOString() });
    });
  });

  return io;
}

export function getSocketServer(): SocketServer {
  if (!io) {
    throw new Error('Socket.IO no inicializado todavía');
  }
  return io;
}

/**
 * Helper para emitir a una room específica.
 */
export function emitToRoom(room: string, event: string, data: unknown): void {
  if (!io) return;
  io.to(room).emit(event, data);
}
