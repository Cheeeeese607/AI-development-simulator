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
    expect(migrated.compute.ownedRacks[0].storageTB).toBe(4);
    expect(migrated.compute.cloudRentals[0].storageTB).toBe(1);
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
      speed: 0,
      value: 0,
    });
    expect(migrated.difficulty).toBe("normal");
    expect(migrated.rivalStudios.length).toBeGreaterThan(0);
    expect(migrated.npcModels.length).toBeGreaterThan(0);
  });

  it("migrates v3 save payload to v4 splitting efficiency into speed/value and seeding rivals", () => {
    let st = createInitialState("v3迁移测试", "hard");
    st = startProject(st, {
      blueprintId: "s_code",
      codename: "V3Proj",
      architecture: "transformer",
      employeeIds: [st.employees[0].id],
      datasetIds: [st.datasets[0].id],
      allocatedTflops: 120,
    });
    const rawState = JSON.parse(JSON.stringify(st)) as Record<string, unknown>;
    delete rawState.difficulty;
    delete rawState.rivalStudios;
    delete rawState.npcModels;
    const projects = rawState.projects as Record<string, unknown>[];
    projects[0].liveStats = { coding: 10, art: 5, agi: 8, knowledge: 12, usability: 9, safety: 11, efficiency: 42 };
    rawState.releasedModels = [
      {
        id: "mdl_v3",
        name: "LegacyV3",
        track: "side",
        architecture: "transformer",
        focus: "coding",
        releaseStrategy: "closed",
        releasedAtMinute: 2000,
        status: "active",
        servingTflops: 20,
        storageTB: 0.4,
        metrics: {
          coding: 70,
          art: 30,
          agi: 50,
          knowledge: 65,
          usability: 60,
          safety: 68,
          efficiency: 77,
          overall: 66,
          tier: "B",
          rivalBeat: 2,
          hallucination: 14,
        },
        tier: "B",
        techScore: 66,
        userScore: 65,
        hallucinationRate: 14,
        regulatoryImpact: 0,
        headlines: [],
        userComments: [],
        revenue: { a: 200, b: 500, c: 300 },
        baseRevenue: { a: 200, b: 500, c: 300 },
        lifeDays: 55,
        totalEarned: 2000,
        decay: 1,
      },
    ];

    const v3Payload = {
      saveVersion: 3,
      companyName: st.companyName,
      summary: { day: 30, level: 1, funds: st.funds, reputation: 5, modelsCount: 1, staffCount: 3 },
      state: { ...rawState, version: 3, totalMinutes: 30 * 1440 },
    };

    const migrated = validateAndMigrateSave(v3Payload);
    expect(migrated.version).toBe(SAVE_VERSION);
    expect(migrated.difficulty).toBe("normal");
    expect(migrated.projects[0].liveStats.speed).toBe(42);
    expect(migrated.projects[0].liveStats.value).toBe(42);
    expect(migrated.releasedModels[0].metrics.speed).toBe(77);
    expect(migrated.releasedModels[0].metrics.value).toBe(77);
    expect(migrated.rivalStudios.length).toBeGreaterThanOrEqual(6);
    expect(migrated.npcModels.length).toBeGreaterThanOrEqual(6);
  });

  it("migrates v4 save payload to v5 adding unlisted or Lv.5 listed stock state", () => {
    const stLv1 = createInitialState("v4迁移低级");
    const rawLv1 = JSON.parse(JSON.stringify(stLv1)) as Record<string, unknown>;
    delete rawLv1.stock;
    const v4Lv1 = {
      saveVersion: 4,
      companyName: stLv1.companyName,
      summary: { day: 1, level: 1, funds: stLv1.funds, reputation: 5, modelsCount: 0, staffCount: 3 },
      state: { ...rawLv1, version: 4 },
    };
    const m1 = validateAndMigrateSave(v4Lv1);
    expect(m1.version).toBe(SAVE_VERSION);
    expect(m1.stock.listed).toBe(false);

    const stLv5 = createInitialState("v4迁移五级");
    stLv5.level = 5;
    const rawLv5 = JSON.parse(JSON.stringify(stLv5)) as Record<string, unknown>;
    delete rawLv5.stock;
    const v4Lv5 = {
      saveVersion: 4,
      companyName: stLv5.companyName,
      summary: { day: 120, level: 5, funds: stLv5.funds, reputation: 1200, modelsCount: 3, staffCount: 15 },
      state: { ...rawLv5, version: 4, totalMinutes: 120 * 1440 },
    };
    const m5 = validateAndMigrateSave(v4Lv5);
    expect(m5.version).toBe(SAVE_VERSION);
    expect(m5.stock.listed).toBe(true);
    expect(m5.stock.price).toBeGreaterThan(0);
  });
});
