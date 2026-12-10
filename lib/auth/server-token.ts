import { NextRequest, NextResponse } from "next/server";

export const ACCESS_TOKEN_KEY = "access_token";
export const REFRESH_TOKEN_KEY = "refresh_token";
export const USER_DATA_KEY = "user_data";
export const ACCESS_TOKEN_MAX_AGE = 30 * 60;
export const REFRESH_TOKEN_MAX_AGE = 30 * 24 * 60 * 60;

export type RefreshedTokens = {
  accessToken: string;
  refreshToken?: string;
};

/**
 * NestJS base URL for server-side proxy / auth only.
 * Prefer runtime server env so Docker can override without baking NEXT_PUBLIC_*.
 */
export function resolveApiBaseUrl(): string | null {
  const configured =
    process.env.INTERNAL_API_URL?.trim() ||
    process.env.API_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_API_BASE_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return "http://localhost:3002";
}

export type RefreshAccessTokenResult =
  | { kind: "ok"; tokens: RefreshedTokens }
  /** The session is really gone (no refresh cookie, or the API rejected it). */
  | { kind: "rejected" }
  /** Temporary failure (API down, network error, 5xx): keep the session. */
  | { kind: "unavailable" };

export async function tryRefreshAccessToken(
  request: NextRequest,
): Promise<RefreshAccessTokenResult> {
  const apiBaseUrl = resolveApiBaseUrl();
  if (!apiBaseUrl) {
    return { kind: "unavailable" };
  }

  const refreshToken = request.cookies.get(REFRESH_TOKEN_KEY)?.value;
  if (!refreshToken) {
    return { kind: "rejected" };
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (!response.ok) {
    // Only treat auth rejection as logout; 5xx keeps the session.
    if (response.status === 401 || response.status === 403) {
      return { kind: "rejected" };
    }
    return { kind: "unavailable" };
  }

  const data = await response.json().catch(() => null);
  const accessToken = data?.data?.accessToken;
  if (typeof accessToken !== "string" || accessToken.length === 0) {
    return { kind: "rejected" };
  }

  const nextRefreshToken =
    typeof data?.data?.refreshToken === "string"
      ? data.data.refreshToken
      : undefined;

  return {
    kind: "ok",
    tokens: {
      accessToken,
      refreshToken: nextRefreshToken,
    },
  };
}

export function setTokenCookies(
  response: NextResponse,
  tokens: RefreshedTokens,
): void {
  response.cookies.set(ACCESS_TOKEN_KEY, tokens.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ACCESS_TOKEN_MAX_AGE,
    path: "/",
  });

  if (tokens.refreshToken) {
    response.cookies.set(REFRESH_TOKEN_KEY, tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: REFRESH_TOKEN_MAX_AGE,
      path: "/",
    });
  }
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.delete(ACCESS_TOKEN_KEY);
  response.cookies.delete(REFRESH_TOKEN_KEY);
  response.cookies.delete(USER_DATA_KEY);
}

/**
 * Resolve a JWT for Socket.IO: use the access cookie, or refresh if absent.
 * Pass forceRefresh when Socket.IO reports connect_error (expired JWT).
 */
export async function resolveRealtimeAccessToken(
  request: NextRequest,
  options?: { forceRefresh?: boolean },
): Promise<
  | { kind: "ok"; token: string; refreshed: RefreshedTokens | null }
  | { kind: "rejected" }
  | { kind: "unavailable" }
> {
  if (!options?.forceRefresh) {
    const existing = request.cookies.get(ACCESS_TOKEN_KEY)?.value?.trim();
    if (existing) {
      return { kind: "ok", token: existing, refreshed: null };
    }
  }

  const result = await tryRefreshAccessToken(request);
  if (result.kind !== "ok") {
    return result;
  }

  return {
    kind: "ok",
    token: result.tokens.accessToken,
    refreshed: result.tokens,
  };
}
