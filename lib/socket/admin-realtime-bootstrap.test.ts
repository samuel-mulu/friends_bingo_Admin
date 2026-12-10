import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createAdminRealtimeBootstrap,
  fetchRealtimeTokenFromApi,
  resolveBrowserSocketBaseUrl,
  type RealtimeTokenResult,
} from "./admin-realtime-bootstrap";

function createListeners() {
  return new Map<string, (payload: unknown) => void>();
}

describe("resolveBrowserSocketBaseUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns null in production when NEXT_PUBLIC_SOCKET_URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SOCKET_URL", "");
    vi.stubEnv("NODE_ENV", "production");

    expect(resolveBrowserSocketBaseUrl()).toBeNull();
  });

  it("falls back to localhost in development when NEXT_PUBLIC_SOCKET_URL is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SOCKET_URL", "");
    vi.stubEnv("NODE_ENV", "development");

    expect(resolveBrowserSocketBaseUrl()).toBe("http://localhost:3002");
  });

  it("normalizes trailing slashes on the configured URL", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_SOCKET_URL",
      "https://admin.friendschewata.com/",
    );
    vi.stubEnv("NODE_ENV", "production");

    expect(resolveBrowserSocketBaseUrl()).toBe(
      "https://admin.friendschewata.com",
    );
  });
});


const BASE_URL = "https://admin.friendschewata.com";
const ok = (token: string): RealtimeTokenResult => ({ status: "ok", token });
const UNAVAILABLE: RealtimeTokenResult = { status: "unavailable" };
const UNAUTHENTICATED: RealtimeTokenResult = { status: "unauthenticated" };

/** Fake shared socket: tracks connected/active like Socket.IO does. */
function createHarness(
  fetchRealtimeToken: (options?: {
    forceRefresh?: boolean;
  }) => Promise<RealtimeTokenResult>,
) {
  const listeners = createListeners();
  const socket = { connected: false, active: false };
  const connect = vi.fn(() => {
    socket.active = true; // handshake started
  });
  const disconnect = vi.fn(() => {
    socket.connected = false;
    socket.active = false;
  });
  const fetchMock = vi.fn(fetchRealtimeToken);

  const controller = createAdminRealtimeBootstrap({
    socketBaseUrl: BASE_URL,
    fetchRealtimeToken: fetchMock,
    connect,
    disconnect,
    on: (event, handler) => listeners.set(event, handler),
    off: (event) => listeners.delete(event),
    isSocketConnected: () => socket.connected,
    isSocketActive: () => socket.active,
    retryDelaysMs: [1_000, 2_000, 5_000],
  });

  return {
    controller,
    fetchMock,
    connect,
    disconnect,
    listeners,
    serverAccepts() {
      socket.connected = true;
      socket.active = true;
      listeners.get("connect")?.(undefined);
    },
    /** Handshake rejected by server middleware (expired JWT). */
    serverDenies() {
      socket.connected = false;
      socket.active = false;
      listeners.get("connect_error")?.(new Error("Unauthorized"));
    },
    /** Network / backend down: Socket.IO stays active and retries itself. */
    transportError() {
      socket.connected = false;
      socket.active = true;
      listeners.get("connect_error")?.(new Error("websocket error"));
    },
  };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

describe("admin-realtime-bootstrap", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("connects once when cookie auth hydrates to an authenticated admin", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: false, isAuthenticated: false });
    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();

    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.connect).toHaveBeenCalledWith(BASE_URL, "jwt-1");
    expect(h.disconnect).not.toHaveBeenCalled();
    h.controller.dispose();
  });

  it("does not fetch a token or connect when unauthenticated", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: false });
    await flush();

    expect(h.fetchMock).not.toHaveBeenCalled();
    expect(h.connect).not.toHaveBeenCalled();
    expect(h.disconnect).toHaveBeenCalledTimes(1);
    h.controller.dispose();
  });

  it("disconnects the socket on auth loss/logout", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.controller.syncAuth({ isHydrated: true, isAuthenticated: false });

    expect(h.disconnect).toHaveBeenCalled();
    h.controller.dispose();
  });

  it("does not duplicate token fetch or connect on repeated auth sync", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();

    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.connect).toHaveBeenCalledTimes(1);
    h.controller.dispose();
  });

  it("refreshes the token with forceRefresh when the server denies the handshake", async () => {
    const h = createHarness(async (options) =>
      ok(options?.forceRefresh ? "jwt-2" : "jwt-1"),
    );

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.serverDenies();
    await flush();

    expect(h.fetchMock).toHaveBeenNthCalledWith(1, undefined);
    expect(h.fetchMock).toHaveBeenNthCalledWith(2, { forceRefresh: true });
    expect(h.connect).toHaveBeenNthCalledWith(2, BASE_URL, "jwt-2");
    h.controller.dispose();
  });

  it("leaves transport errors to native Socket.IO reconnection (no HTTP calls)", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.serverAccepts();

    for (let i = 0; i < 5; i += 1) {
      h.transportError();
    }
    await vi.advanceTimersByTimeAsync(60_000);

    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.disconnect).not.toHaveBeenCalled();
    h.controller.dispose();
  });

  // Regression: a temporary token failure used to destroy the socket forever.
  it("keeps the socket and retries with backoff when the token API is temporarily unavailable", async () => {
    const h = createHarness(async () => ok("jwt-1"));
    h.fetchMock
      .mockResolvedValueOnce(UNAVAILABLE)
      .mockResolvedValueOnce(UNAVAILABLE)
      .mockResolvedValueOnce(ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    expect(h.disconnect).not.toHaveBeenCalled();
    expect(h.connect).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(999);
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.fetchMock).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(h.fetchMock).toHaveBeenCalledTimes(3);
    expect(h.connect).toHaveBeenCalledWith(BASE_URL, "jwt-1");
    expect(h.disconnect).not.toHaveBeenCalled();
    h.controller.dispose();
  });

  // Regression: network exceptions from fetch were unhandled.
  it("treats a throwing token fetch as temporary and recovers", async () => {
    const h = createHarness(async () => ok("jwt-1"));
    h.fetchMock
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    expect(h.disconnect).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1_000);
    expect(h.connect).toHaveBeenCalledWith(BASE_URL, "jwt-1");
    h.controller.dispose();
  });

  // Regression: recovery was limited to one forced refresh until a successful connect.
  it("keeps recovering from repeated server denials with bounded backoff", async () => {
    let n = 0;
    const h = createHarness(async () => ok(`jwt-${++n}`));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();

    h.serverDenies(); // 1st denial → immediate forced refresh
    await flush();
    expect(h.fetchMock).toHaveBeenCalledTimes(2);

    h.serverDenies(); // 2nd denial → retry after backoff, not immediately
    await flush();
    expect(h.fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(h.fetchMock).toHaveBeenCalledTimes(3);
    expect(h.fetchMock).toHaveBeenLastCalledWith({ forceRefresh: true });

    h.serverDenies(); // 3rd denial → still retrying (capped delay)
    await vi.advanceTimersByTimeAsync(5_000);
    expect(h.fetchMock).toHaveBeenCalledTimes(4);

    h.serverAccepts();
    expect(h.connect).toHaveBeenLastCalledWith(BASE_URL, "jwt-4");

    // After a successful connect the next denial is handled immediately again.
    h.serverDenies();
    await flush();
    expect(h.fetchMock).toHaveBeenCalledTimes(5);
    h.controller.dispose();
  });

  it("never fires more than one token request per backoff step during a denial storm", async () => {
    const h = createHarness(async () => ok("jwt"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.serverDenies();
    await flush();
    for (let i = 0; i < 20; i += 1) {
      h.serverDenies();
    }
    await flush();

    expect(h.fetchMock).toHaveBeenCalledTimes(2);
    h.controller.dispose();
  });

  // Regression: a connect_error during an in-flight attempt consumed the retry
  // without ever performing the refresh.
  it("performs the forced refresh after an in-flight attempt instead of dropping it", async () => {
    let resolveFirst!: (value: RealtimeTokenResult) => void;
    const h = createHarness(
      () =>
        new Promise<RealtimeTokenResult>((resolve) => {
          resolveFirst = resolve;
        }),
    );

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    expect(h.fetchMock).toHaveBeenCalledTimes(1);

    h.serverDenies(); // arrives while the first fetch is still pending
    h.fetchMock.mockResolvedValueOnce(ok("jwt-fresh"));
    resolveFirst(ok("jwt-stale"));
    await flush();

    expect(h.fetchMock).toHaveBeenCalledTimes(2);
    expect(h.fetchMock).toHaveBeenLastCalledWith({ forceRefresh: true });
    expect(h.connect).toHaveBeenLastCalledWith(BASE_URL, "jwt-fresh");
    h.controller.dispose();
  });

  it("disconnects and stops retrying when the session is really gone", async () => {
    const h = createHarness(async () => UNAUTHENTICATED);

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(h.disconnect).toHaveBeenCalledTimes(1);
    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    expect(h.connect).not.toHaveBeenCalled();
    h.controller.dispose();
  });

  it("wake() recovers an inactive socket immediately (network restored / tab visible)", async () => {
    const h = createHarness(async () => ok("jwt-1"));
    h.fetchMock.mockResolvedValueOnce(UNAVAILABLE);

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    expect(h.connect).not.toHaveBeenCalled();

    h.controller.wake(); // before the 1s backoff elapses
    await flush();

    expect(h.connect).toHaveBeenCalledWith(BASE_URL, "jwt-1");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(h.fetchMock).toHaveBeenCalledTimes(2); // pending retry was cancelled
    h.controller.dispose();
  });

  it("wake() does nothing while the socket is connected or natively reconnecting", async () => {
    const h = createHarness(async () => ok("jwt-1"));

    h.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    h.serverAccepts();
    h.controller.wake();
    h.transportError();
    h.controller.wake();
    await flush();

    expect(h.fetchMock).toHaveBeenCalledTimes(1);
    h.controller.dispose();
  });

  // Regression: the React bootstrap reused a disposed controller (StrictMode remount).
  it("a disposed controller stops all work and a fresh controller reconnects", async () => {
    const first = createHarness(async () => UNAVAILABLE);
    first.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    first.controller.dispose();
    first.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    first.controller.wake();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(first.fetchMock).toHaveBeenCalledTimes(1);
    expect(first.listeners.size).toBe(0);

    const second = createHarness(async () => ok("jwt-1"));
    second.controller.syncAuth({ isHydrated: true, isAuthenticated: true });
    await flush();
    expect(second.connect).toHaveBeenCalledWith(BASE_URL, "jwt-1");
    second.controller.dispose();
  });
});

describe("fetchRealtimeTokenFromApi", () => {
  const response = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status });

  it("returns the token on success", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(
        response(200, { success: true, data: { token: " jwt-1 " } }),
      );

    await expect(
      fetchRealtimeTokenFromApi({ forceRefresh: true }, fetchImpl),
    ).resolves.toEqual({ status: "ok", token: "jwt-1" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "/api/auth/realtime-token?forceRefresh=1",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("maps 401 to unauthenticated", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response(401, {}));
    await expect(fetchRealtimeTokenFromApi(undefined, fetchImpl)).resolves.toEqual(
      UNAUTHENTICATED,
    );
  });

  it("maps 5xx, bad payloads and network errors to unavailable", async () => {
    await expect(
      fetchRealtimeTokenFromApi(
        undefined,
        vi.fn().mockResolvedValue(response(503, {})),
      ),
    ).resolves.toEqual(UNAVAILABLE);
    await expect(
      fetchRealtimeTokenFromApi(
        undefined,
        vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })),
      ),
    ).resolves.toEqual(UNAVAILABLE);
    await expect(
      fetchRealtimeTokenFromApi(
        undefined,
        vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
      ),
    ).resolves.toEqual(UNAVAILABLE);
  });
});
