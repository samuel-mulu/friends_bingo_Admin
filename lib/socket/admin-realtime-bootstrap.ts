"use client";

export function resolveBrowserSocketBaseUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:3002";
  }

  return null;
}

export type AdminRealtimeBootstrapAuthState = {
  isHydrated: boolean;
  isAuthenticated: boolean;
};

/**
 * Outcome of GET /api/auth/realtime-token.
 * - ok: token to use for the socket handshake.
 * - unauthenticated: the session is really gone (401/403) → stay disconnected.
 * - unavailable: temporary failure (network, 5xx, bad payload) → keep the
 *   socket as it is and retry later with backoff.
 */
export type RealtimeTokenResult =
  | { status: "ok"; token: string }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

type SocketLifecycleEvent = "connect" | "connect_error";

export type AdminRealtimeBootstrapOptions = {
  socketBaseUrl: string;
  fetchRealtimeToken: (options?: {
    forceRefresh?: boolean;
  }) => Promise<RealtimeTokenResult>;
  connect: (socketBaseUrl: string, token: string) => void;
  disconnect: () => void;
  on: (event: SocketLifecycleEvent, handler: (payload: unknown) => void) => void;
  off: (event: SocketLifecycleEvent, handler: (payload: unknown) => void) => void;
  /** Socket currently connected. */
  isSocketConnected?: () => boolean;
  /** Socket connected or still reconnecting natively (Socket.IO `active`). */
  isSocketActive?: () => boolean;
  /** Bounded delays between recovery attempts; the last one repeats. */
  retryDelaysMs?: readonly number[];
};

export type AdminRealtimeBootstrapController = {
  syncAuth: (state: AdminRealtimeBootstrapAuthState) => void;
  /** Call on network restore / tab becoming visible to recover immediately. */
  wake: () => void;
  dispose: () => void;
};

export const DEFAULT_REALTIME_RETRY_DELAYS_MS = [
  1_000, 2_000, 5_000, 10_000, 30_000,
] as const;

export function createAdminRealtimeBootstrap(
  options: AdminRealtimeBootstrapOptions,
): AdminRealtimeBootstrapController {
  const isSocketConnected = options.isSocketConnected ?? (() => false);
  const isSocketActive = options.isSocketActive ?? (() => false);
  const retryDelaysMs =
    options.retryDelaysMs && options.retryDelaysMs.length > 0
      ? options.retryDelaysMs
      : DEFAULT_REALTIME_RETRY_DELAYS_MS;

  let disposed = false;
  let authState: AdminRealtimeBootstrapAuthState = {
    isHydrated: false,
    isAuthenticated: false,
  };
  let attemptInFlight: Promise<void> | null = null;
  let attemptInFlightForced = false;
  /** A forced refresh was requested while a normal attempt was in flight. */
  let pendingForceRefresh = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryForceRefresh = false;
  /** Consecutive failed recoveries; reset by a successful connect. */
  let failureCount = 0;

  const canRun = () =>
    !disposed && authState.isHydrated && authState.isAuthenticated;

  const clearRetry = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const scheduleRetry = (forceRefresh: boolean) => {
    retryForceRefresh = retryForceRefresh || forceRefresh;
    if (!canRun() || retryTimer) {
      return;
    }

    const delay =
      retryDelaysMs[Math.min(failureCount, retryDelaysMs.length - 1)];
    failureCount += 1;

    retryTimer = setTimeout(() => {
      retryTimer = null;
      const force = retryForceRefresh;
      retryForceRefresh = false;
      void ensureConnected({ forceRefresh: force });
    }, delay);
  };

  const ensureConnected = (
    connectOptions: { forceRefresh?: boolean } = {},
  ): Promise<void> => {
    const forceRefresh = connectOptions.forceRefresh === true;

    if (!canRun()) {
      return Promise.resolve();
    }

    if (attemptInFlight) {
      // Do not lose a refresh request: run it right after the current attempt
      // (unless that attempt is already a forced refresh).
      if (forceRefresh && !attemptInFlightForced) {
        pendingForceRefresh = true;
      }
      return attemptInFlight;
    }

    clearRetry();
    attemptInFlightForced = forceRefresh;

    attemptInFlight = (async () => {
      let result: RealtimeTokenResult;
      try {
        result = await options.fetchRealtimeToken(
          forceRefresh ? { forceRefresh: true } : undefined,
        );
      } catch {
        result = { status: "unavailable" };
      }

      if (!canRun()) {
        return;
      }

      if (result.status === "ok") {
        options.connect(options.socketBaseUrl, result.token);
        return;
      }

      if (result.status === "unauthenticated") {
        pendingForceRefresh = false;
        clearRetry();
        options.disconnect();
        return;
      }

      // Temporary failure: never tear down the existing socket (it may still
      // be reconnecting natively). Retry the token fetch with backoff.
      scheduleRetry(forceRefresh);
    })().finally(() => {
      attemptInFlight = null;
      attemptInFlightForced = false;

      if (pendingForceRefresh) {
        pendingForceRefresh = false;
        void ensureConnected({ forceRefresh: true });
      }
    });

    return attemptInFlight;
  };

  const handleConnected = () => {
    failureCount = 0;
    pendingForceRefresh = false;
    retryForceRefresh = false;
    clearRetry();
  };

  const handleConnectError = () => {
    if (!canRun()) {
      return;
    }

    // Transport failure (network down, backend restarting): Socket.IO keeps
    // the socket active and retries natively — no HTTP calls needed here.
    if (isSocketActive()) {
      return;
    }

    // Server denied the handshake (expired/invalid JWT): Socket.IO will not
    // retry. Refresh the token — first time immediately, then with backoff so
    // a persistent rejection can never become a request storm.
    if (failureCount === 0 && !retryTimer) {
      failureCount = 1;
      void ensureConnected({ forceRefresh: true });
      return;
    }

    scheduleRetry(true);
  };

  options.on("connect", handleConnected);
  options.on("connect_error", handleConnectError);

  return {
    syncAuth(nextState) {
      authState = nextState;

      if (!authState.isHydrated) {
        return;
      }

      if (!authState.isAuthenticated) {
        clearRetry();
        failureCount = 0;
        pendingForceRefresh = false;
        retryForceRefresh = false;
        options.disconnect();
        return;
      }

      if (isSocketConnected() || isSocketActive()) {
        return;
      }

      void ensureConnected();
    },
    wake() {
      if (!canRun() || isSocketConnected() || isSocketActive()) {
        // Native reconnection (if any) is already running.
        return;
      }

      const force = retryForceRefresh;
      retryForceRefresh = false;
      clearRetry();
      void ensureConnected({ forceRefresh: force });
    },
    dispose() {
      disposed = true;
      clearRetry();
      pendingForceRefresh = false;
      options.off("connect", handleConnected);
      options.off("connect_error", handleConnectError);
      options.disconnect();
    },
  };
}

/** Browser fetch of the realtime token; never throws. */
export async function fetchRealtimeTokenFromApi(
  options?: { forceRefresh?: boolean },
  fetchImpl: typeof fetch = fetch,
): Promise<RealtimeTokenResult> {
  const params = options?.forceRefresh ? "?forceRefresh=1" : "";

  try {
    const response = await fetchImpl(`/api/auth/realtime-token${params}`, {
      credentials: "include",
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      return { status: "unauthenticated" };
    }

    if (!response.ok) {
      return { status: "unavailable" };
    }

    const payload = (await response.json()) as {
      success?: boolean;
      data?: { token?: string | null };
    };
    const token = payload.success ? payload.data?.token?.trim() : null;

    return token ? { status: "ok", token } : { status: "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
