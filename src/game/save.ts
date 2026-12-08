import { HARDWARE, createInitialRivalEcosystem, generateNpcModelRelease, mulberry32 } from "./catalog";
import { createInitialStockState } from "./stock";
import { SAVE_VERSION, type Difficulty, type GameState, type NpcModel, type RivalStudioState } from "./types";
import { calendarOf, dayOf } from "./util";

export const GUEST_SAVE_KEY = "ai_dev_story_guest_v1";
export const GUEST_BACKUP_KEY = "ai_dev_story_guest_v1_bak";

export interface SaveSummary {
  day: number;
  level: number;
  funds: number;
  reputation: number;
  modelsCount: number;
  staffCount: number;
  difficulty?: Difficulty;
}

export interface SavePayload {
  saveVersion: number;
  companyName: string;
  summary: SaveSummary;
  state: GameState;
}

export class NewerSaveError extends Error {
  constructor(version: number) {
    super(`存档版本 (v${version}) 高于当前游戏版本 (v${SAVE_VERSION})，请刷新页面后重试`);
  }
}

const MIGRATIONS: Record<number, (state: Record<string, unknown>) => Record<string, unknown>> = {
  // v1 -> v2: add rack/cloud storageTB, model servingTflops/storageTB/status, annual awards, monthly payroll
  1: (s) => {
    const hwMap = new Map(HARDWARE.map((h) => [h.id, h]));
    const compute = ((s.compute as Record<string, unknown>) ?? {}) as Record<string, unknown>;
    const rawRacks = Array.isArray(compute.ownedRacks) ? compute.ownedRacks : [];
    const ownedRacks = rawRacks.map((item) => {
      const r = (item ?? {}) as Record<string, unknown>;
      const hw = hwMap.get(String(r.hwId ?? ""));
      return {
        ...r,
        storageTB: typeof r.storageTB === "number" ? r.storageTB : (hw?.storageTB ?? 12),
      };
    });
    const rawCloud = Array.isArray(compute.cloudRentals) ? compute.cloudRentals : [];
    const cloudRentals = rawCloud.map((item) => {
      const c = (item ?? {}) as Record<string, unknown>;
      const hw = hwMap.get(String(c.hwId ?? ""));
      return {
        ...c,
        storageTB: typeof c.storageTB === "number" ? c.storageTB : (hw?.storageTB ?? 4),
      };
    });

    const totalTf =
      ownedRacks.reduce((sum, r) => sum + Number((r as Record<string, unknown>).tflops ?? 0), 0) +
      cloudRentals.reduce((sum, c) => sum + Number((c as Record<string, unknown>).tflops ?? 0), 0);

    const rawModels = Array.isArray(s.releasedModels) ? s.releasedModels : [];
    const releasedModels = rawModels.map((item) => {
      const m = (item ?? {}) as Record<string, unknown>;
      const track = String(m.track ?? "side");
      const strategy = String(m.releaseStrategy ?? "closed");
      const baseTf = track === "flagship" ? 100 : track === "hidden" ? 30 : 35;
      const factor = strategy === "closed" ? 1 : strategy === "open_then_closed" ? 0.5 : strategy === "open" ? 0.35 : 0.4;
      const defaultTf = Math.max(15, Math.round((baseTf * factor) / 5) * 5);
      const defaultStorage = track === "flagship" ? 1.5 : track === "side" ? 0.4 : 0.3;
      return {
        ...m,
        status: m.status === "retired" ? "retired" : "active",
        servingTflops: typeof m.servingTflops === "number" ? m.servingTflops : defaultTf,
        storageTB: typeof m.storageTB === "number" ? m.storageTB : defaultStorage,
      };
    });

    // Ensure migrated active models do not soft-lock compute on legacy saves
    const activeServing = releasedModels
      .filter((m) => m.status === "active")
      .reduce((sum, m) => sum + Number(m.servingTflops ?? 0), 0);
    const maxSafe = Math.max(60, Math.floor(totalTf * 0.75));
    if (activeServing > maxSafe && activeServing > 0) {
      const ratio = maxSafe / activeServing;
      for (const m of releasedModels) {
        if (m.status === "active") {
          m.servingTflops = Math.max(10, Math.floor((Number(m.servingTflops) * ratio) / 5) * 5);
        }
      }
    }

    const cal = calendarOf(Number(s.totalMinutes ?? 530));
    return {
      ...s,
      compute: {
        ...compute,
        ownedRacks,
        cloudRentals,
      },
      releasedModels,
      awardHistory: Array.isArray(s.awardHistory) ? s.awardHistory : [],
      pendingAwards: s.pendingAwards ?? null,
      lastAwardYear: typeof s.lastAwardYear === "number" ? s.lastAwardYear : cal.year,
      lastPayrollMonthKey:
        typeof s.lastPayrollMonthKey === "string" ? s.lastPayrollMonthKey : `${cal.year}-${cal.month}`,
    };
  },
  // v2 -> v3: populate project.liveStats for older in-progress projects
  2: (s) => {
    const rawProjects = Array.isArray(s.projects) ? s.projects : [];
    const projects = rawProjects.map((item) => {
      const p = (item ?? {}) as Record<string, unknown>;
      return {
        ...p,
        liveStats: p.liveStats ?? {
          coding: 0,
          art: 0,
          agi: 0,
          knowledge: 0,
          usability: 0,
          safety: 0,
          efficiency: 0,
        },
      };
    });
    return {
      ...s,
      projects,
    };
  },
  // v3 -> v4: split efficiency into speed + value, add difficulty + dynamic NPC rival ecosystem
  3: (s) => {
    const rawDiff = s.difficulty;
    const difficulty: Difficulty = rawDiff === "easy" || rawDiff === "normal" || rawDiff === "hard" ? rawDiff : "normal";

    const migrateMetrics = (m: Record<string, unknown> | undefined, fallbackVal = 60) => {
      if (!m) return m;
      const eff = typeof m.efficiency === "number" ? m.efficiency : fallbackVal;
      const out: Record<string, unknown> = { ...m };
      if (typeof out.speed !== "number") out.speed = eff;
      if (typeof out.value !== "number") out.value = eff;
      delete out.efficiency;
      return out;
    };

    const rawProjects = Array.isArray(s.projects) ? s.projects : [];
    const projects = rawProjects.map((item) => {
      const p = (item ?? {}) as Record<string, unknown>;
      const ls = (p.liveStats as Record<string, unknown> | undefined) ?? {
        coding: 0,
        art: 0,
        agi: 0,
        knowledge: 0,
        usability: 0,
        safety: 0,
        speed: 0,
        value: 0,
      };
      const lastGain = p.lastStatGain as { key?: string; amount: number; minute: number } | undefined;
      return {
        ...p,
        liveStats: migrateMetrics(ls, 0),
        lastStatGain:
          lastGain && lastGain.key === "efficiency"
            ? { ...lastGain, key: "value" }
            : lastGain,
        benchmarkResult: p.benchmarkResult
          ? migrateMetrics(p.benchmarkResult as Record<string, unknown>, 60)
          : undefined,
      };
    });

    const rawModels = Array.isArray(s.releasedModels) ? s.releasedModels : [];
    const releasedModels = rawModels.map((item) => {
      const m = (item ?? {}) as Record<string, unknown>;
      return {
        ...m,
        metrics: migrateMetrics(m.metrics as Record<string, unknown> | undefined, 60),
      };
    });

    const migrateAwardRecord = (rec: unknown) => {
      if (!rec || typeof rec !== "object") return rec;
      const r = rec as Record<string, unknown>;
      const top = Array.isArray(r.topRanking)
        ? r.topRanking.map((row) => migrateMetrics(row as Record<string, unknown>, 60))
        : [];
      return { ...r, topRanking: top };
    };

    const awardHistory = Array.isArray(s.awardHistory) ? s.awardHistory.map(migrateAwardRecord) : [];
    const pendingAwards = s.pendingAwards ? migrateAwardRecord(s.pendingAwards) : null;

    let rivalStudios = Array.isArray(s.rivalStudios) ? (s.rivalStudios as RivalStudioState[]) : [];
    let npcModels = Array.isArray(s.npcModels) ? (s.npcModels as NpcModel[]) : [];

    if (rivalStudios.length === 0 || npcModels.length === 0) {
      const totalMinutes = Number(s.totalMinutes ?? 530);
      const currentDay = dayOf(totalMinutes);
      const rng = mulberry32(Number(s.rngSeed ?? 987654321) ^ 0x4b1d2e3f);
      const eco = createInitialRivalEcosystem(rng, difficulty, 1);
      rivalStudios = eco.rivalStudios;
      npcModels = eco.npcModels;
      // Fast-forward NPC releases up to currentDay so legacy saves immediately reflect elapsed time
      const playerBest = releasedModels.reduce((mx, m) => {
        const met = m.metrics as Record<string, unknown> | undefined;
        return Math.max(mx, Number(met?.overall ?? 0));
      }, 0);
      for (const studio of rivalStudios) {
        while (studio.nextReleaseDay <= currentDay) {
          const releaseDay = studio.nextReleaseDay;
          const releaseYear = calendarOf((releaseDay - 1) * 1440).year;
          const res = generateNpcModelRelease(studio, releaseDay, releaseYear, difficulty, playerBest, rng);
          npcModels.push(res.model);
          studio.iteration += 1;
          studio.lastOverall = res.model.overall;
          studio.nextReleaseDay = releaseDay + res.nextIntervalDays;
        }
      }
    }

    return {
      ...s,
      difficulty,
      projects,
      releasedModels,
      awardHistory,
      pendingAwards,
      rivalStudios,
      npcModels,
    };
  },
  // v4 -> v5: add listed stock market state (unlocked at Lv.5)
  4: (s) => {
    const level = Number(s.level ?? 1);
    const day = dayOf(Number(s.totalMinutes ?? 530));
    const existing = s.stock as Record<string, unknown> | undefined;
    const stock =
      existing && typeof existing === "object" && typeof existing.price === "number"
        ? existing
        : createInitialStockState(level >= 5, day, level >= 5 ? 120 : 100);
    return {
      ...s,
      stock,
    };
  },
};

export function summarizeState(state: GameState): SaveSummary {
  return {
    day: dayOf(state.totalMinutes),
    level: state.level,
    funds: Math.round(state.funds),
    reputation: Math.round(state.reputation),
    modelsCount: state.releasedModels.length,
    staffCount: state.employees.length,
    difficulty: state.difficulty ?? "normal",
  };
}

export function buildSavePayload(state: GameState): SavePayload {
  return {
    saveVersion: SAVE_VERSION,
    companyName: state.companyName,
    summary: summarizeState(state),
    state,
  };
}

export function validateAndMigrateSave(raw: unknown): GameState {
  if (!raw || typeof raw !== "object") throw new Error("无效存档格式");
  const obj = raw as Record<string, unknown>;
  // Accept either full SavePayload wrapper or raw GameState
  let version = Number(obj.saveVersion ?? obj.version ?? 1);
  if (!Number.isInteger(version) || version < 1) throw new Error("无效存档版本号");
  if (version > SAVE_VERSION) throw new NewerSaveError(version);

  let stateObj: Record<string, unknown> =
    obj.state && typeof obj.state === "object" ? { ...(obj.state as Record<string, unknown>) } : { ...obj };

  while (version < SAVE_VERSION) {
    const fn = MIGRATIONS[version];
    if (!fn) throw new Error(`缺少版本 v${version} 的存档迁移函数`);
    stateObj = fn(stateObj);
    version += 1;
  }
  stateObj.version = SAVE_VERSION;

  const required = ["companyName", "funds", "totalMinutes", "employees", "datasets", "compute", "projects", "releasedModels"];
  for (const key of required) {
    if (!(key in stateObj)) throw new Error(`存档缺少必要字段: ${key}`);
  }
  if (!Array.isArray(stateObj.employees) || stateObj.employees.length === 0) {
    throw new Error("存档员工数据损坏");
  }
  return stateObj as unknown as GameState;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  return null;
}

export function saveGuestLocal(state: GameState, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const serialized = JSON.stringify(buildSavePayload(state));
    const prev = storage.getItem(GUEST_SAVE_KEY);
    if (prev) {
      storage.setItem(GUEST_BACKUP_KEY, prev);
    }
    storage.setItem(GUEST_SAVE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export function loadGuestLocal(storage: StorageLike | null = defaultStorage()): {
  state: GameState | null;
  usedBackup: boolean;
  error?: string;
} {
  if (!storage) return { state: null, usedBackup: false };
  const keys = [GUEST_SAVE_KEY, GUEST_BACKUP_KEY];
  let lastError: string | undefined;

  for (let i = 0; i < keys.length; i++) {
    const rawText = storage.getItem(keys[i]);
    if (!rawText) continue;
    try {
      const parsed = JSON.parse(rawText);
      const state = validateAndMigrateSave(parsed);
      return { state, usedBackup: i === 1 };
    } catch (err) {
      lastError = err instanceof Error ? err.message : "存档解析失败";
      if (err instanceof NewerSaveError) {
        return { state: null, usedBackup: false, error: err.message };
      }
    }
  }
  return { state: null, usedBackup: false, error: lastError };
}

export function clearGuestLocal(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  storage.removeItem(GUEST_SAVE_KEY);
  storage.removeItem(GUEST_BACKUP_KEY);
}
