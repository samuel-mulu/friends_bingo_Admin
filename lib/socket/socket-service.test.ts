import { afterEach, describe, expect, it, vi } from "vitest";

const socketInstances: MockSocket[] = [];

type AuthCallback = (cb: (data: { token: string }) => void) => void;

class MockSocket {
  connected = false;
  /** Mirrors Socket.IO: false after a server-denied handshake or disconnect(). */
  active = false;
  connectCalls = 0;
  handlers = new Map<string, Set<(data: unknown) => void>>();

  constructor(public options: { auth: AuthCallback }) {}

  on(event: string, handler: (data: unknown) => void) {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
  }

  off(event: string, handler?: (data: unknown) => void) {
    if (handler) {
      this.handlers.get(event)?.delete(handler);
    }
  }

  removeAllListeners() {
    this.handlers.clear();
  }

  disconnect() {
    this.connected = false;
    this.active = false;
  }

  /** Starts a handshake (does not complete it). */
  connect() {
    this.connectCalls += 1;
    this.active = true;
  }

  handshakeToken(): string {
    let token = "";
    this.options.auth((data) => {
      token = data.token;
    });
    return token;
  }

  // --- test helpers -------------------------------------------------------
  serverAccepts() {
    this.connected = true;
    this.active = true;
    this.emit("connect", undefined);
  }

  serverDenies() {
    this.connected = false;
    this.active = false;
    this.emit("connect_error", new Error("Unauthorized"));
  }

  transportError() {
    this.connected = false;
    this.emit("connect_error", new Error("websocket error"));
  }

  dropConnection() {
    this.connected = false;
    this.emit("disconnect", "transport close");
  }

  emit(event: string, payload: unknown) {
    this.handlers.get(event)?.forEach((handler) => handler(payload));
  }
}

vi.mock("socket.io-client", () => ({
  io: vi.fn((_url: string, options: { auth: AuthCallback }) => {
    const socket = new MockSocket(options);
    socketInstances.push(socket);
    return socket;
  }),
}));

const BASE_URL = "http://localhost:3002";

describe("SocketService", () => {
  afterEach(async () => {
    socketInstances.length = 0;
    vi.resetModules();
  });

  it("keeps handlers registered when connect runs after on()", async () => {
    const { socketService } = await import("./socket-service");
    const handler = vi.fn();

    socketService.on("game:number_called", handler);
    socketService.connect(BASE_URL, "token-a");

    socketInstances.at(-1)!.emit("game:number_called", { order: 1, number: 12 });

    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ order: 1, number: 12 }),
    );
  });

  it("keeps one socket and one listener when connect is called with a new token", async () => {
    const { socketService } = await import("./socket-service");
    const handler = vi.fn();

    socketService.on("game:number_called", handler);
    socketService.connect(BASE_URL, "token-a");
    socketService.connect(BASE_URL, "token-b");

    expect(socketInstances).toHaveLength(1);
    socketInstances[0].emit("game:number_called", { order: 2, number: 34 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("does not register the same handler twice", async () => {
    const { socketService } = await import("./socket-service");
    const handler = vi.fn();

    socketService.on("game:number_called", handler);
    socketService.on("game:number_called", handler);
    socketService.connect(BASE_URL, "token-a");
    socketInstances[0].emit("game:number_called", {});

    expect(handler).toHaveBeenCalledTimes(1);
  });

  // Regression: the same-token early return left a server-denied (inactive)
  // socket dead forever.
  it("re-opens an inactive socket even when the token is unchanged", async () => {
    const { socketService } = await import("./socket-service");

    socketService.connect(BASE_URL, "token-a");
    const socket = socketInstances[0];
    socket.serverDenies();
    expect(socketService.isActive).toBe(false);

    socketService.connect(BASE_URL, "token-a");

    expect(socketInstances).toHaveLength(1);
    expect(socket.connectCalls).toBe(2);
    expect(socketService.isActive).toBe(true);
  });

  it("does not interfere while Socket.IO is reconnecting natively", async () => {
    const { socketService } = await import("./socket-service");

    socketService.connect(BASE_URL, "token-a");
    const socket = socketInstances[0];
    socket.serverAccepts();
    socket.transportError(); // still active → native reconnection

    socketService.connect(BASE_URL, "token-a");

    expect(socket.connectCalls).toBe(1);
    expect(socketInstances).toHaveLength(1);
  });

  it("sends the latest token on the next handshake without a new socket", async () => {
    const { socketService } = await import("./socket-service");

    socketService.connect(BASE_URL, "token-old");
    const socket = socketInstances[0];
    socket.serverDenies();

    socketService.connect(BASE_URL, "token-new");

    expect(socket.handshakeToken()).toBe("token-new");
    expect(socketInstances).toHaveLength(1);
  });

  it("reports connection state changes once, and recovers after a drop", async () => {
    const { socketService } = await import("./socket-service");
    const states: boolean[] = [];
    socketService.onConnectionChange((connected) => states.push(connected));

    socketService.connect(BASE_URL, "token-a");
    const socket = socketInstances[0];
    socket.serverAccepts();
    socket.dropConnection();
    socket.transportError();
    socket.transportError();
    socket.serverAccepts();

    expect(states).toEqual([false, true, false, true]);
    expect(socketService.isConnected).toBe(true);
  });

  it("disconnect() tears the socket down and reports disconnected", async () => {
    const { socketService } = await import("./socket-service");
    const states: boolean[] = [];

    socketService.connect(BASE_URL, "token-a");
    socketInstances[0].serverAccepts();
    socketService.onConnectionChange((connected) => states.push(connected));
    socketService.disconnect();

    expect(states).toEqual([true, false]);
    expect(socketService.isActive).toBe(false);

    socketService.connect(BASE_URL, "token-b");
    expect(socketInstances).toHaveLength(2);
  });
});
