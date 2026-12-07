import {
  clearSessionCookie,
  createSession,
  destroySession,
  getAuthenticatedUser,
  readSessionToken,
  sessionCookie,
  verifyPassword,
} from "./auth";
import { handleGoogleCallback, isGoogleConfigured, startGoogleAuth } from "./google";
import { MAX_BODY_BYTES, deleteSave, getSave, isValidSlot, listSaves, upsertSave, validatePayload } from "./saves";
import { verifyTurnstileToken } from "./turnstile";

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

async function readJson(request: Request, limit = 4096): Promise<unknown> {
  const text = await request.text();
  if (text.length > limit) throw new HttpError(413, "body too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "invalid json");
  }
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const secure = url.protocol === "https:";
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/health" && method === "GET") {
    await env.DB.prepare("SELECT 1").first();
    return json({ ok: true, db: "ok" });
  }

  if (path === "/api/auth/providers" && method === "GET") {
    return json({ googleEnabled: isGoogleConfigured(env), registrationOpen: false });
  }

  if (path === "/api/auth/google" && method === "GET") {
    return startGoogleAuth(request, env, url);
  }

  if (path === "/api/auth/google/callback" && method === "GET") {
    return handleGoogleCallback(request, env, url);
  }

  if (path === "/api/auth/register" && method === "POST") {
    return json({ error: "当前暂未开放自主注册，请使用 Google 账号登录或联系管理员获取账号" }, 403);
  }

  if (path === "/api/auth/login" && method === "POST") {
    const rawBody = await readJson(request, 8192);
    const body = (rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {}) as {
      username?: unknown;
      password?: unknown;
      "cf-turnstile-response"?: unknown;
    };
    const clientIp =
      request.headers.get("CF-Connecting-IP") ??
      request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
      null;
    const verification = await verifyTurnstileToken({
      token: body["cf-turnstile-response"],
      expectedAction: "login",
      remoteIp: clientIp,
      env,
    });
    if (!verification.ok) {
      return json({ error: "人机验证失败，请重试" }, 403);
    }
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!username || !password) return json({ error: "请输入邮箱账号和密码" }, 400);
    const row = await env.DB.prepare("SELECT id, username, password_hash, password_salt FROM users WHERE username = ? OR email = ?")
      .bind(username, username)
      .first<{ id: string; username: string; password_hash: string; password_salt: string }>();
    if (!row || !(await verifyPassword(password, row.password_salt, row.password_hash))) {
      return json({ error: "账号或密码错误" }, 401);
    }
    const token = await createSession(env, row.id);
    return json({ user: { id: row.id, username: row.username } }, 200, { "Set-Cookie": sessionCookie(token, secure) });
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const token = readSessionToken(request);
    if (token) await destroySession(env, token);
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(secure) });
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = await getAuthenticatedUser(request, env);
    return json({ user });
  }

  if (path === "/api/saves" || path.startsWith("/api/saves/")) {
    const user = await getAuthenticatedUser(request, env);
    if (!user) return json({ error: "未登录" }, 401);
    if (path === "/api/saves" && method === "GET") return json({ saves: await listSaves(user.id, env) });
    const slotId = path.slice("/api/saves/".length);
    if (!isValidSlot(slotId)) return json({ error: "invalid slot" }, 400);
    if (method === "GET") {
      const save = await getSave(user.id, slotId, env);
      return save ? json({ save }) : json({ error: "not found" }, 404);
    }
    if (method === "PUT") {
      const parsed = validatePayload(await readJson(request, MAX_BODY_BYTES));
      if (!parsed.ok) return json({ error: parsed.error }, 400);
      const updatedAt = await upsertSave(user.id, slotId, parsed.value, env);
      return json({ ok: true, updatedAt });
    }
    if (method === "DELETE") {
      await deleteSave(user.id, slotId, env);
      return json({ ok: true });
    }
  }

  return json({ error: "not found" }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      return json({ error: "not found" }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(JSON.stringify({ message: "unhandled error", path: url.pathname, error: e instanceof Error ? e.message : String(e) }));
      return json({ error: "Internal server error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
