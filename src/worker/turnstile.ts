export const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export interface TurnstileEnv {
  readonly TURNSTILE_SECRET?: string;
  readonly TURNSTILE_HOSTNAMES?: string;
}

/** Parses a comma-separated hostname allowlist into trimmed non-empty hostnames. */
export function parseAllowedHostnames(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((hostname) => hostname.trim())
      .filter(Boolean),
  );
}

/** Verifies a single-use Turnstile token via Cloudflare's canonical siteverify endpoint, failing closed on any error. */
export async function verifyTurnstileToken(params: {
  token: unknown;
  expectedAction: string;
  remoteIp: string | null;
  env: TurnstileEnv;
  fetchImpl?: typeof fetch;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { token, expectedAction, remoteIp, env, fetchImpl } = params;

  if (typeof token !== "string" || token.length === 0 || token.length > 2048) {
    return { ok: false, reason: "invalid_token" };
  }

  if (typeof env.TURNSTILE_SECRET !== "string" || env.TURNSTILE_SECRET.trim().length === 0) {
    return { ok: false, reason: "missing_secret" };
  }

  const expectedHostnames = parseAllowedHostnames(env.TURNSTILE_HOSTNAMES);
  if (expectedHostnames.size === 0) {
    return { ok: false, reason: "missing_hostnames" };
  }

  const form = new URLSearchParams({
    secret: env.TURNSTILE_SECRET.trim(),
    response: token,
  });
  if (remoteIp && remoteIp.trim().length > 0) {
    form.set("remoteip", remoteIp.trim());
  }

  const fetchFn = fetchImpl ?? fetch;
  try {
    const res = await fetchFn(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!res.ok) {
      return { ok: false, reason: "siteverify_http_error" };
    }
    const result = (await res.json()) as {
      success?: unknown;
      action?: unknown;
      hostname?: unknown;
    };
    if (
      result &&
      typeof result === "object" &&
      result.success === true &&
      result.action === expectedAction &&
      typeof result.hostname === "string" &&
      expectedHostnames.has(result.hostname)
    ) {
      return { ok: true };
    }
    return { ok: false, reason: "verification_failed" };
  } catch {
    return { ok: false, reason: "siteverify_error" };
  }
}
