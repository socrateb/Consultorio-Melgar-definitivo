export type RealtimeEvent = {
  type: string;
  payload?: Record<string, unknown>;
  timestamp?: string;
  source?: string;
};

type RealtimeListener = (event: RealtimeEvent) => void;

const listeners = new Set<RealtimeListener>();
let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;
const RECONNECT_BASE_MS = 1500;
const RECONNECT_MAX_MS = 30000;
let reconnectDelayMs = RECONNECT_BASE_MS;

function buildWsUrl(): string {
  const configured = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (configured) {
    return configured;
  }

  const fallbackApi =
    (import.meta.env.VITE_API_URL as string | undefined) ||
    "http://localhost/React/Proyecto%20de%20Melgar/backend-doctor-php/public/api";
  const apiUrl = new URL(fallbackApi, window.location.origin);
  const protocol = apiUrl.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${apiUrl.hostname}:3002/ws`;
}

const WS_URL = buildWsUrl();

function notify(event: RealtimeEvent): void {
  listeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Ignorar errores de listener individuales para no cortar el stream.
    }
  });
}

function clearReconnect(): void {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(): void {
  if (reconnectTimer !== null || listeners.size === 0) return;
  const delay = reconnectDelayMs;
  reconnectDelayMs = Math.min(RECONNECT_MAX_MS, reconnectDelayMs * 2);
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    connectRealtime();
  }, delay);
}

function connectRealtime(): void {
  if (socket || listeners.size === 0) return;

  try {
    socket = new WebSocket(WS_URL);
  } catch {
    socket = null;
    scheduleReconnect();
    return;
  }

  socket.onopen = () => {
    clearReconnect();
    reconnectDelayMs = RECONNECT_BASE_MS;
    notify({ type: "realtime.open", timestamp: new Date().toISOString(), source: "frontend" });
  };

  socket.onmessage = (messageEvent) => {
    const raw = typeof messageEvent.data === "string" ? messageEvent.data : "";
    if (!raw) return;

    try {
      const data = JSON.parse(raw) as RealtimeEvent;
      if (!data || typeof data.type !== "string") return;
      notify(data);
    } catch {
      // Ignorar frames no-JSON
    }
  };

  socket.onerror = () => {
    // El onclose gestiona la reconexion.
  };

  socket.onclose = () => {
    socket = null;
    scheduleReconnect();
  };
}

function disconnectIfIdle(): void {
  if (listeners.size > 0) return;
  clearReconnect();
  reconnectDelayMs = RECONNECT_BASE_MS;
  if (socket) {
    socket.close();
    socket = null;
  }
}

export function subscribeRealtime(listener: RealtimeListener): () => void {
  listeners.add(listener);
  connectRealtime();

  return () => {
    listeners.delete(listener);
    disconnectIfIdle();
  };
}
