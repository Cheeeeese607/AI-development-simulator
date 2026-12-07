import { createSession, sessionCookie, toHex } from "./auth";

type OAuthEnv = Env & {
  readonly GOOGLE_CLIENT_ID?: string;
  readonly GOOGLE_CLIENT_SECRET?: string;
};

export function isGoogleConfigured(env: Env): boolean {
  const e = env as OAuthEnv;
  return typeof e.GOOGLE_CLIENT_ID === "string" && e.GOOGLE_CLIENT_ID.length > 0 && typeof e.GOOGLE_CLIENT_SECRET === "string" && e.GOOGLE_CLIENT_SECRET.length > 0;
}

function base64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function redirectError(url: URL, code: string): Response {
  return Response.redirect(`${url.origin}/?auth_error=${encodeURIComponent(code)}`, 302);
}

export async function startGoogleAuth(request: Request, env: Env, url: URL): Promise<Response> {
  void request;
  if (!isGoogleConfigured(env)) {
    return redirectError(url, "google_not_configured");
  }
  const e = env as OAuthEnv;
  const state = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const codeVerifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = base64Url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier)));

  const now = Date.now();
  await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare("INSERT INTO oauth_states (state, code_verifier, expires_at) VALUES (?, ?, ?)")
    .bind(state, codeVerifier, now + 10 * 60 * 1000)
    .run();

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", e.GOOGLE_CLIENT_ID!);
  authUrl.searchParams.set("redirect_uri", `${url.origin}/api/auth/google/callback`);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  return Response.redirect(authUrl.toString(), 302);
}

export async function handleGoogleCallback(request: Request, env: Env, url: URL): Promise<Response> {
  void request;
  if (!isGoogleConfigured(env)) {
    return redirectError(url, "google_not_configured");
  }
  const e = env as OAuthEnv;
  const errParam = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (errParam || !code || !state) {
    return redirectError(url, "google_cancelled");
  }

  const row = await env.DB.prepare("SELECT code_verifier, expires_at FROM oauth_states WHERE state = ?")
    .bind(state)
    .first<{ code_verifier: string; expires_at: number }>();
  await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?").bind(state).run();

  if (!row || row.expires_at <= Date.now()) {
    return redirectError(url, "google_state_expired");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: e.GOOGLE_CLIENT_ID!,
      client_secret: e.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: row.code_verifier,
      grant_type: "authorization_code",
      redirect_uri: `${url.origin}/api/auth/google/callback`,
    }).toString(),
  });

  if (!tokenRes.ok) {
    console.error(JSON.stringify({ message: "google token exchange failed", status: tokenRes.status }));
    return redirectError(url, "google_token_failed");
  }

  const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tokenData.access_token) {
    console.error(JSON.stringify({ message: "google token missing access_token" }));
    return redirectError(url, "google_token_failed");
  }

  const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!infoRes.ok) {
    console.error(JSON.stringify({ message: "google userinfo failed", status: infoRes.status }));
    return redirectError(url, "google_userinfo_failed");
  }

  const info = (await infoRes.json().catch(() => ({}))) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  if (!info.sub) {
    return redirectError(url, "google_userinfo_failed");
  }

  let userId: string | null = null;
  const bySub = await env.DB.prepare("SELECT id, username FROM users WHERE google_sub = ?")
    .bind(info.sub)
    .first<{ id: string; username: string }>();

  if (bySub) {
    userId = bySub.id;
  } else {
    if (info.email && info.email_verified) {
      const byEmail = await env.DB.prepare("SELECT id, username FROM users WHERE username = ? OR email = ?")
        .bind(info.email, info.email)
        .first<{ id: string; username: string }>();
      if (byEmail) {
        await env.DB.prepare("UPDATE users SET google_sub = ?, email = COALESCE(email, ?) WHERE id = ?")
          .bind(info.sub, info.email, byEmail.id)
          .run();
        userId = byEmail.id;
      }
    }

    if (!userId) {
      let baseUsername = info.email || (info.name ? `${info.name}_${info.sub.slice(0, 4)}` : `google_${info.sub.slice(0, 8)}`);
      const existingName = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(baseUsername).first();
      if (existingName) {
        baseUsername = `${baseUsername}_${info.sub.slice(0, 4)}`;
      }
      userId = crypto.randomUUID();
      const randHash = toHex(crypto.getRandomValues(new Uint8Array(32)));
      const randSalt = toHex(crypto.getRandomValues(new Uint8Array(16)));
      await env.DB.prepare(
        "INSERT INTO users (id, username, password_hash, password_salt, created_at, email, google_sub) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(userId, baseUsername, randHash, randSalt, Date.now(), info.email ?? null, info.sub)
        .run();
    }
  }

  const sessionToken = await createSession(env, userId);
  const secure = url.protocol === "https:";
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${url.origin}/`,
      "Set-Cookie": sessionCookie(sessionToken, secure),
    },
  });
}
