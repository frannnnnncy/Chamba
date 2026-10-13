/**
 * Cliente Socket.IO para tiempo real.
 * Se conecta al backend usando el token JWT.
 */
import { io, type Socket } from 'socket.io-client';
import { tokenStorage } from './api';

// Sin VITE_SOCKET_URL (o con "/") se conecta al mismo servidor que sirve la página
// (en desarrollo, vía el proxy de Vite). Solo se usa otra dirección si se define una explícita.
const SOCKET_URL_CONFIG = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.trim();
const SOCKET_URL = SOCKET_URL_CONFIG && SOCKET_URL_CONFIG !== '/' ? SOCKET_URL_CONFIG : undefined;

let socket: Socket | null = null;

export function connectSocket(): Socket {
  if (socket?.connected) return socket;

  const token = tokenStorage.getAccess();
  if (!token) {
    throw new Error('No hay token de auth, no se puede conectar el socket');
  }

  // El token se lee en cada intento de conexión para que, tras renovarse la sesión,
  // una reconexión no use uno vencido.
  socket = io(SOCKET_URL ?? window.location.origin, {
    auth: (cb) => cb({ token: tokenStorage.getAccess() }),
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 5,
  });

  socket.on('connect', () => {
    console.log('🔌 Socket conectado:', socket?.id);
  });

  socket.on('disconnect', (reason) => {
    console.log('🔌 Socket desconectado:', reason);
  });

  socket.on('connect_error', (err) => {
    console.error('❌ Socket error:', err.message);
  });

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function getSocket(): Socket | null {
  return socket;
}
