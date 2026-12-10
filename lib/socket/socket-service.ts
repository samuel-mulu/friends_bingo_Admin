import { io, Socket } from "socket.io-client";

type ConnectionListener = (connected: boolean) => void;
type EventHandler = (data: unknown) => void;

/**
 * One shared Socket.IO connection for the whole admin app.
 *
 * Reconnection model:
 * - Network drops / backend restarts: Socket.IO's native reconnection keeps
 *   the socket "active" and retries with backoff on its own.
 * - Server-denied handshakes (e.g. expired JWT → "Unauthorized"): Socket.IO
 *   destroys the socket (inactive) and never retries by itself. The bootstrap
 *   then fetches a fresh token and calls connect() again, which re-opens the
 *   SAME socket instance — listeners stay attached, nothing is duplicated.
 * - The handshake `auth` is a callback, so every (re)connection attempt sends
 *   the latest token without recreating the socket.
 */
export class SocketService {
  private socket: Socket | null = null;
  private socketBaseUrl: string | null = null;
  private token: string | null = null;
  private lastConnectedState = false;
  private connectionListeners = new Set<ConnectionListener>();
  private eventHandlers = new Map<string, Set<EventHandler>>();

  connect(socketBaseUrl: string, token: string) {
    const normalizedToken = token.trim();
    if (!normalizedToken) {
      return;
    }

    this.token = normalizedToken;

    if (this.socket && this.socketBaseUrl === socketBaseUrl) {
      // Connected or natively reconnecting: the new token is picked up by the
      // auth callback on the next handshake. Inactive (server-denied or never
      // opened): re-open the same socket now.
      if (!this.socket.connected && !this.socket.active) {
        this.socket.connect();
      }
      return;
    }

    this.detachRegisteredHandlers();
    this.disconnectSocketOnly();

    this.socketBaseUrl = socketBaseUrl;
    this.socket = io(`${socketBaseUrl}/realtime`, {
      path: "/socket.io",
      // Prefer websocket so long-polling XHR does not compete with heavy HTTP
      // admin polls when the API event loop is busy.
      transports: ["websocket", "polling"],
      upgrade: true,
      rememberUpgrade: true,
      timeout: 20_000,
      auth: (callback) => callback({ token: this.token ?? "" }),
      autoConnect: false,
      forceNew: true,
      multiplex: false,
      reconnection: true,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 8_000,
    });

    this.socket.on("connect", () => {
      console.log("[Socket] Connected");
      this.notifyConnectionListeners(true);
    });

    this.socket.on("disconnect", () => {
      console.log("[Socket] Disconnected");
      this.notifyConnectionListeners(false);
    });

    this.socket.on("connect_error", (error: Error) => {
      // xhr poll errors are expected while reconnecting under API load —
      // avoid noisy red console spam; disconnect listener already drives UI.
      if (process.env.NODE_ENV !== "production") {
        console.warn("[Socket] Connection error:", error.message);
      }
      this.notifyConnectionListeners(false);
    });

    this.attachRegisteredHandlers();
    this.socket.connect();
  }

  disconnect() {
    this.detachRegisteredHandlers();
    this.disconnectSocketOnly();
    this.token = null;
    this.socketBaseUrl = null;
    this.notifyConnectionListeners(false);
  }

  on(event: string, handler: EventHandler) {
    let handlers = this.eventHandlers.get(event);
    if (!handlers) {
      handlers = new Set<EventHandler>();
      this.eventHandlers.set(event, handlers);
    }

    if (handlers.has(handler)) {
      return;
    }

    handlers.add(handler);
    this.socket?.on(event, handler);
  }

  off(event: string, handler?: EventHandler) {
    if (!handler) {
      return;
    }

    this.eventHandlers.get(event)?.delete(handler);
    this.socket?.off(event, handler);
  }

  onConnectionChange(listener: ConnectionListener) {
    this.connectionListeners.add(listener);
    listener(this.isConnected);

    return () => {
      this.connectionListeners.delete(listener);
    };
  }

  get isConnected(): boolean {
    return this.socket?.connected ?? false;
  }

  /** True while Socket.IO is connected or will keep reconnecting on its own. */
  get isActive(): boolean {
    return this.socket?.active ?? false;
  }

  private attachRegisteredHandlers() {
    if (!this.socket) {
      return;
    }

    for (const [event, handlers] of this.eventHandlers) {
      for (const handler of handlers) {
        this.socket.on(event, handler);
      }
    }
  }

  private detachRegisteredHandlers() {
    if (!this.socket) {
      return;
    }

    for (const [event, handlers] of this.eventHandlers) {
      for (const handler of handlers) {
        this.socket.off(event, handler);
      }
    }
  }

  private disconnectSocketOnly() {
    if (!this.socket) {
      return;
    }

    this.socket.disconnect();
    this.socket.removeAllListeners();
    this.socket = null;
  }

  private notifyConnectionListeners(connected: boolean) {
    // Repeated connect_error events while reconnecting must not re-render
    // every subscriber; only report real state changes.
    if (connected === this.lastConnectedState) {
      return;
    }
    this.lastConnectedState = connected;
    this.connectionListeners.forEach((listener) => listener(connected));
  }
}

export const socketService = new SocketService();
