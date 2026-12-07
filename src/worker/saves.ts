export const ALLOWED_SLOTS = ["autosave", "slot-1", "slot-2", "slot-3"] as const;
const MAX_BYTES = 1_000_000;

export interface SavePayload {
  saveVersion: number;
  companyName: string;
  summary: Record<string, unknown>;
  state: Record<string, unknown>;
}

export function isValidSlot(slot: string): boolean {
  return (ALLOWED_SLOTS as readonly string[]).includes(slot);
}

export function validatePayload(raw: unknown): { ok: true; value: SavePayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "invalid body" };
  const p = raw as Record<string, unknown>;
  if (!Number.isInteger(p.saveVersion) || (p.saveVersion as number) < 1) return { ok: false, error: "invalid saveVersion" };
  if (typeof p.companyName !== "string" || p.companyName.length === 0 || p.companyName.length > 40)
    return { ok: false, error: "invalid companyName" };
  if (!p.summary || typeof p.summary !== "object" || Array.isArray(p.summary)) return { ok: false, error: "invalid summary" };
  if (!p.state || typeof p.state !== "object" || Array.isArray(p.state)) return { ok: false, error: "invalid state" };
  return { ok: true, value: p as unknown as SavePayload };
}

export async function listSaves(userId: string, env: Env) {
  const { results } = await env.DB.prepare(
    "SELECT slot_id, company_name, save_version, summary_json, updated_at FROM saves WHERE user_id = ? ORDER BY updated_at DESC",
  )
    .bind(userId)
    .all<{ slot_id: string; company_name: string; save_version: number; summary_json: string; updated_at: number }>();
  return results.map((r) => ({
    slotId: r.slot_id,
    companyName: r.company_name,
    saveVersion: r.save_version,
    summary: JSON.parse(r.summary_json) as unknown,
    updatedAt: r.updated_at,
  }));
}

export async function getSave(userId: string, slotId: string, env: Env) {
  const r = await env.DB.prepare(
    "SELECT slot_id, company_name, save_version, summary_json, state_json, updated_at FROM saves WHERE user_id = ? AND slot_id = ?",
  )
    .bind(userId, slotId)
    .first<{ slot_id: string; company_name: string; save_version: number; summary_json: string; state_json: string; updated_at: number }>();
  if (!r) return null;
  return {
    slotId: r.slot_id,
    companyName: r.company_name,
    saveVersion: r.save_version,
    summary: JSON.parse(r.summary_json) as unknown,
    state: JSON.parse(r.state_json) as unknown,
    updatedAt: r.updated_at,
  };
}

export async function upsertSave(userId: string, slotId: string, payload: SavePayload, env: Env): Promise<number> {
  const summaryJson = JSON.stringify(payload.summary);
  const stateJson = JSON.stringify(payload.state);
  if (stateJson.length + summaryJson.length > MAX_BYTES) throw new Error("save too large");
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO saves (user_id, slot_id, company_name, save_version, summary_json, state_json, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, slot_id) DO UPDATE SET company_name = excluded.company_name, save_version = excluded.save_version,
       summary_json = excluded.summary_json, state_json = excluded.state_json, updated_at = excluded.updated_at`,
  )
    .bind(userId, slotId, payload.companyName, payload.saveVersion, summaryJson, stateJson, now)
    .run();
  return now;
}

export async function deleteSave(userId: string, slotId: string, env: Env): Promise<void> {
  await env.DB.prepare("DELETE FROM saves WHERE user_id = ? AND slot_id = ?").bind(userId, slotId).run();
}

export const MAX_BODY_BYTES = MAX_BYTES;
