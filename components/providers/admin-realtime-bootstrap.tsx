"use client";

import { useEffect, useRef } from "react";

import { useCookieAuth } from "@/lib/auth/cookie-provider";
import {
  createAdminRealtimeBootstrap,
  fetchRealtimeTokenFromApi,
  resolveBrowserSocketBaseUrl,
  type AdminRealtimeBootstrapAuthState,
  type AdminRealtimeBootstrapController,
} from "@/lib/socket/admin-realtime-bootstrap";
import { socketService } from "@/lib/socket/socket-service";

function createBootstrapController(): AdminRealtimeBootstrapController | null {
  const socketBaseUrl = resolveBrowserSocketBaseUrl();

  if (!socketBaseUrl) {
    console.error(
      "[AdminRealtime] NEXT_PUBLIC_SOCKET_URL is required in production; socket remains disconnected.",
    );
    return null;
  }

  return createAdminRealtimeBootstrap({
    socketBaseUrl,
    fetchRealtimeToken: (options) => fetchRealtimeTokenFromApi(options),
    connect: (url, token) => socketService.connect(url, token),
    disconnect: () => socketService.disconnect(),
    on: (event, handler) => socketService.on(event, handler),
    off: (event, handler) => socketService.off(event, handler),
    isSocketConnected: () => socketService.isConnected,
    isSocketActive: () => socketService.isActive,
  });
}

export function AdminRealtimeBootstrap() {
  const { isHydrated, isAuthenticated } = useCookieAuth();
  const authRef = useRef<AdminRealtimeBootstrapAuthState>({
    isHydrated,
    isAuthenticated,
  });
  const controllerRef = useRef<AdminRealtimeBootstrapController | null>(null);

  // Own the controller inside the effect: a disposed controller is never
  // reused (React StrictMode / remounts create a fresh one).
  useEffect(() => {
    const controller = createBootstrapController();
    if (!controller) {
      return;
    }

    controllerRef.current = controller;
    controller.syncAuth(authRef.current);

    const wake = () => controller.wake();
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        wake();
      }
    };

    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", handleVisibility);
      controller.dispose();
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    authRef.current = { isHydrated, isAuthenticated };
    controllerRef.current?.syncAuth(authRef.current);
  }, [isAuthenticated, isHydrated]);

  return null;
}
