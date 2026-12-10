import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

function request(path: string, cookies: Record<string, string>) {
  return new NextRequest(`http://localhost${path}`, {
    headers: {
      cookie: Object.entries(cookies)
        .map(([key, value]) => `${key}=${value}`)
        .join("; "),
    },
  });
}

function clearedCookies(response: Response): string[] {
  return response.headers
    .getSetCookie()
    .filter((cookie) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(cookie))
    .map((cookie) => cookie.split("=")[0]);
}

describe("GET /api/auth/realtime-token", () => {
  beforeEach(() => {
    vi.stubEnv("INTERNAL_API_URL", "http://api.internal");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns the access cookie without calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(
      request("/api/auth/realtime-token", { access_token: "jwt-1" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      success: true,
      data: { token: "jwt-1" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // Regression: a backend restart during refresh used to return 401 and clear
  // the session cookies, logging the admin out.
  it("returns 503 and keeps the session when the API is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );

    const response = await GET(
      request("/api/auth/realtime-token?forceRefresh=1", {
        access_token: "jwt-old",
        refresh_token: "refresh-1",
      }),
    );

    expect(response.status).toBe(503);
    expect(clearedCookies(response)).toEqual([]);
  });

  it("returns 503 and keeps the session when the API answers 5xx", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 502 })),
    );

    const response = await GET(
      request("/api/auth/realtime-token?forceRefresh=1", {
        refresh_token: "refresh-1",
      }),
    );

    expect(response.status).toBe(503);
    expect(clearedCookies(response)).toEqual([]);
  });

  it("returns 401 and clears the session when the refresh token is rejected", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 401 })),
    );

    const response = await GET(
      request("/api/auth/realtime-token?forceRefresh=1", {
        refresh_token: "refresh-1",
      }),
    );

    expect(response.status).toBe(401);
    expect(clearedCookies(response)).toEqual(
      expect.arrayContaining(["access_token", "refresh_token"]),
    );
  });

  it("refreshes and sets new cookies on forceRefresh", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { accessToken: "jwt-new", refreshToken: "refresh-2" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await GET(
      request("/api/auth/realtime-token?forceRefresh=1", {
        access_token: "jwt-old",
        refresh_token: "refresh-1",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { token: "jwt-new" },
    });
    expect(response.headers.getSetCookie().join(";")).toContain(
      "access_token=jwt-new",
    );
  });
});
