import { describe, expect, it } from "vitest";
import { createInitialState, startProject } from "../game/engine";
import {
  GUEST_BACKUP_KEY,
  GUEST_SAVE_KEY,
  NewerSaveError,
  buildSavePayload,
  loadGuestLocal,
  saveGuestLocal,
  validateAndMigrateSave,
  type StorageLike,
} from "../game/save";
import { SAVE_VERSION } from "../game/types";

function makeMockStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

describe("Save System", () => {
  it("serializes, validates, and round-trips state", () => {
    const st = createInitialState("云端测试公司");
    st.funds = 432_100;
    const payload = buildSavePayload(st);
    const restored = validateAndMigrateSave(JSON.parse(JSON.stringify(payload)));
    expect(restored.companyName).toBe("云端测试公司");
    expect(restored.funds).toBe(432_100);
    expect(restored.version).toBe(SAVE_VERSION);
  });

  it("refuses saves from newer versions", () => {
    const st = createInitialState("未来公司");
    const payload = buildSavePayload(st);
    payload.saveVersion = SAVE_VERSION + 5;
    expect(() => validateAndMigrateSave(payload)).toThrow(NewerSaveError);
  });

  it("falls back to backup slot when primary save is corrupted", () => {
    const storage = makeMockStorage();
    const s1 = createInitialState("一号存档");
    s1.funds = 111_000;
    expect(saveGuestLocal(s1, storage)).toBe(true);

    const s2 = createInitialState("二号存档");
    s2.funds = 222_000;
    expect(saveGuestLocal(s2, storage)).toBe(true);

    // Corrupt primary save
    storage.setItem(GUEST_SAVE_KEY, "{broken json...");
    expect(storage.getItem(GUEST_BACKUP_KEY)).not.toBeNull();

    const loaded = loadGuestLocal(storage);
    expect(loaded.usedBackup).toBe(true);
    expect(loaded.state?.companyName).toBe("一号存档");
    expect(loaded.state?.funds).toBe(111_000);
  });

  it("migrates legacy v1 save payload to v2 without missing fields", () => {
    const base = createInitialState("老版本存档");
    const legacyState: Record<string, unknown> = {
      ...JSON.parse(JSON.stringify(base)),
      version: 1,
      compute: {
        ownedRacks: [{ id: "rk1", hwId: "o_4090", name: "4×RTX 4090 工作站", tflops: 280, powerPerDay: 25 }],
        pendingOrders: [],
        cloudRentals: [{ id: "cld1", hwId: "c_4090", name: "RTX 4090 云节点", tflops: 80, ratePerDay: 180 }],
        marketPriceMultiplier: 1,
        marketQueueDays: 1,
        marketNews: "平稳",
      },
      releasedModels: [
        {
          id: "mdl1",
          name: "OldNova-1",
          track: "flagship",
          architecture: "transformer",
          focus: "general",
          releaseStrategy: "closed",
          releasedAtMinute: 2000,
          metrics: { coding: 60, art: 40, agi: 60, knowledge: 70, usability: 65, safety: 65, efficiency: 60, overall: 65, tier: "B", rivalBeat: 2, hallucination: 15 },
          tier: "B",
          techScore: 65,
          userScore: 65,
          hallucinationRate: 15,
          regulatoryImpact: 0,
          headlines: [],
          userComments: [],
          revenue: { a: 500, b: 1000, c: 800 },
          baseRevenue: { a: 500, b: 1000, c: 800 },
          lifeDays: 110,
          totalEarned: 15000,
          decay: 0.9,
        },
      ],
    };
    delete legacyState.awardHistory;
    delete legacyState.pendingAwards;
    delete legacyState.lastAwardYear;
    delete legacyState.lastPayrollMonthKey;

    const legacyPayload = {
      saveVersion: 1,
      companyName: "老版本存档",
      summary: { day: 12, level: 1, funds: 250_000, reputation: 5, modelsCount: 1, staffCount: 3 },
      state: legacyState,
    };

    const migrated = validateAndMigrateSave(legacyPayload);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.compute.ownedRacks[0].storageTB).toBe(12);
    expect(migrated.compute.cloudRentals[0].storageTB).toBe(4);
    expect(migrated.releasedModels[0].status).toBe("active");
    expect(migrated.releasedModels[0].servingTflops).toBeGreaterThan(0);
    expect(migrated.releasedModels[0].storageTB).toBe(1.5);
    expect(Array.isArray(migrated.awardHistory)).toBe(true);
    expect(migrated.lastAwardYear).toBeGreaterThanOrEqual(1);
    expect(migrated.lastPayrollMonthKey).toBe("1-1");
  });

  it("migrates v2 save payload with active project to v3 populating liveStats", () => {
    let st = createInitialState("v2迁移测试");
    st = startProject(st, {
      blueprintId: "s_code",
      codename: "LegacyProj",
      architecture: "transformer",
      employeeIds: [st.employees[0].id],
      datasetIds: [st.datasets[0].id],
      allocatedTflops: 120,
    });
    const rawState = JSON.parse(JSON.stringify(st)) as Record<string, unknown>;
    const projects = rawState.projects as Record<string, unknown>[];
    delete projects[0].liveStats;

    const v2Payload = {
      saveVersion: 2,
      companyName: st.companyName,
      summary: { day: 1, level: 1, funds: st.funds, reputation: 5, modelsCount: 0, staffCount: 3 },
      state: { ...rawState, version: 2 },
    };

    const migrated = validateAndMigrateSave(v2Payload);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.projects[0].liveStats).toEqual({
      coding: 0,
      art: 0,
      agi: 0,
      knowledge: 0,
      usability: 0,
      safety: 0,
      efficiency: 0,
    });
  });
});
