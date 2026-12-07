import { describe, expect, it, vi } from "vitest";
import { SITEVERIFY_URL, parseAllowedHostnames, verifyTurnstileToken } from "../worker/turnstile";

const baseEnv = {
  TURNSTILE_SECRET: "1x0000000000000000000000000000000AA",
  TURNSTILE_HOSTNAMES: "aigame.cheeself.com",
};

describe("Turnstile verification", () => {
  it("parses comma-separated hostnames while trimming and dropping blanks", () => {
    expect(Array.from(parseAllowedHostnames(undefined))).toEqual([]);
    expect(Array.from(parseAllowedHostnames(" , "))).toEqual([]);
    expect(Array.from(parseAllowedHostnames(" aigame.cheeself.com , preview.example.com "))).toEqual([
      "aigame.cheeself.com",
      "preview.example.com",
    ]);
  });

  it("verifies a valid token with expected action, hostname, and form body", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          success: true,
          action: "login",
          hostname: "aigame.cheeself.com",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const result = await verifyTurnstileToken({
      token: "valid-turnstile-token",
      expectedAction: "login",
      remoteIp: "203.0.113.10",
      env: baseEnv,
      fetchImpl: fetchMock,
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(SITEVERIFY_URL);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "Content-Type": "application/x-www-form-urlencoded" });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const params = init?.body as URLSearchParams;
    expect(params.get("secret")).toBe(baseEnv.TURNSTILE_SECRET);
    expect(params.get("response")).toBe("valid-turnstile-token");
    expect(params.get("remoteip")).toBe("203.0.113.10");
  });

  it("omits remoteip when client IP is unavailable", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({ success: true, action: "login", hostname: "aigame.cheeself.com" }),
        { status: 200 },
      );
    });

    const result = await verifyTurnstileToken({
      token: "valid-token",
      expectedAction: "login",
      remoteIp: null,
      env: baseEnv,
      fetchImpl: fetchMock,
    });

    expect(result).toEqual({ ok: true });
    const params = fetchMock.mock.calls[0][1]?.body as URLSearchParams;
    expect(params.has("remoteip")).toBe(false);
  });

  it("fails closed without calling fetch when token is invalid", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    for (const badToken of [undefined, null, 123, "", "x".repeat(2049)]) {
      const res = await verifyTurnstileToken({
        token: badToken,
        expectedAction: "login",
        remoteIp: null,
        env: baseEnv,
        fetchImpl: fetchMock,
      });
      expect(res).toEqual({ ok: false, reason: "invalid_token" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails closed without calling fetch when secret or hostnames are missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const missingSecret = await verifyTurnstileToken({
      token: "valid-token",
      expectedAction: "login",
      remoteIp: null,
      env: { TURNSTILE_HOSTNAMES: "aigame.cheeself.com" },
      fetchImpl: fetchMock,
    });
    expect(missingSecret).toEqual({ ok: false, reason: "missing_secret" });

    const missingHosts = await verifyTurnstileToken({
      token: "valid-token",
      expectedAction: "login",
      remoteIp: null,
      env: { TURNSTILE_SECRET: baseEnv.TURNSTILE_SECRET, TURNSTILE_HOSTNAMES: " , " },
      fetchImpl: fetchMock,
    });
    expect(missingHosts).toEqual({ ok: false, reason: "missing_hostnames" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects replayed or failed siteverify responses", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          success: false,
          "error-codes": ["timeout-or-duplicate"],
        }),
        { status: 200 },
      );
    });

    const res = await verifyTurnstileToken({
      token: "replayed-token",
      expectedAction: "login",
      remoteIp: null,
      env: baseEnv,
      fetchImpl: fetchMock,
    });
    expect(res).toEqual({ ok: false, reason: "verification_failed" });
  });

  it("rejects mismatched action", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          success: true,
          action: "signup",
          hostname: "aigame.cheeself.com",
        }),
        { status: 200 },
      );
    });

    const res = await verifyTurnstileToken({
      token: "valid-token",
      expectedAction: "login",
      remoteIp: null,
      env: baseEnv,
      fetchImpl: fetchMock,
    });
    expect(res).toEqual({ ok: false, reason: "verification_failed" });
  });

  it("rejects unexpected hostname outside the deployment allowlist", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        JSON.stringify({
          success: true,
          action: "login",
          hostname: "localhost",
        }),
        { status: 200 },
      );
    });

    const res = await verifyTurnstileToken({
      token: "valid-token",
      expectedAction: "login",
      remoteIp: null,
      env: baseEnv,
      fetchImpl: fetchMock,
    });
    expect(res).toEqual({ ok: false, reason: "verification_failed" });
  });

  it("fails closed on non-2xx HTTP status, network error, or invalid JSON", async () => {
    const httpErrFetch = vi.fn<typeof fetch>(async () => new Response("error", { status: 500 }));
    expect(
      await verifyTurnstileToken({
        token: "valid-token",
        expectedAction: "login",
        remoteIp: null,
        env: baseEnv,
        fetchImpl: httpErrFetch,
      }),
    ).toEqual({ ok: false, reason: "siteverify_http_error" });

    const networkErrFetch = vi.fn<typeof fetch>(async () => {
      throw new Error("network timeout");
    });
    expect(
      await verifyTurnstileToken({
        token: "valid-token",
        expectedAction: "login",
        remoteIp: null,
        env: baseEnv,
        fetchImpl: networkErrFetch,
      }),
    ).toEqual({ ok: false, reason: "siteverify_error" });

    const invalidJsonFetch = vi.fn<typeof fetch>(async () => new Response("not-json", { status: 200 }));
    expect(
      await verifyTurnstileToken({
        token: "valid-token",
        expectedAction: "login",
        remoteIp: null,
        env: baseEnv,
        fetchImpl: invalidJsonFetch,
      }),
    ).toEqual({ ok: false, reason: "siteverify_error" });
  });
});
