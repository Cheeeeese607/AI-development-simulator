import type { SavePayload, SaveSummary } from "../game/save";
import type { GameState } from "../game/types";

export interface AuthUser {
  id: string;
  username: string;
}

export interface CloudSaveMeta {
  slotId: string;
  companyName: string;
  saveVersion: number;
  summary: SaveSummary;
  updatedAt: number;
}

export interface CloudSaveFull extends CloudSaveMeta {
  state: GameState;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export const api = {
  providers: () => req<{ googleEnabled: boolean; registrationOpen: boolean }>("/api/auth/providers"),
  me: () => req<{ user: AuthUser | null }>("/api/auth/me"),
  login: (username: string, password: string, turnstileToken: string) =>
    req<{ user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password, "cf-turnstile-response": turnstileToken }),
    }),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  listSaves: () => req<{ saves: CloudSaveMeta[] }>("/api/saves"),
  getSave: (slotId: string) => req<{ save: CloudSaveFull }>(`/api/saves/${slotId}`),
  putSave: (slotId: string, payload: SavePayload) =>
    req<{ ok: boolean; updatedAt: number }>(`/api/saves/${slotId}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteSave: (slotId: string) => req<{ ok: boolean }>(`/api/saves/${slotId}`, { method: "DELETE" }),
};
