import { io, type Socket } from 'socket.io-client';
import { getToken } from './api';

/** Origin HTTP của Nest (cổng API), không dùng rewrite Next — Socket.IO gắn cùng process API. */
export function getApiEngineOrigin(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  const fromEnv = process.env.NEXT_PUBLIC_SOCKET_ORIGIN?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/+$/, '');
  }
  const port = process.env.NEXT_PUBLIC_API_ENGINE_PORT || '3000';
  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:${port}`;
}

export function createAttemptsSocket(): Socket {
  const origin = getApiEngineOrigin();
  const token = getToken();
  return io(`${origin}/realtime`, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: token ? { token } : {},
    reconnection: true,
    reconnectionAttempts: 8,
    reconnectionDelay: 1500,
  });
}
