import { describe, expect, it } from "vitest";
import { activeSynergies, getBlueprint } from "../game/catalog";
import {
  acquireDataset,
  advanceMinutes,
  buyHardware,
  canSkipNight,
  createInitialState,
  publishProjectModel,
  retireModel,
  runProjectBenchmark,
  servingTflops,
  skipNight,
  startProject,
  tickGameMinute,
  updateSchedule,
} from "../game/engine";
import { computeRevenue, estimateProjectBudget, predictSchedule } from "../game/formulas";
import type { BenchmarkResult } from "../game/types";
import { dayOf, freeStorageTB, hourOf, monthlyPayroll, totalStorageTB } from "../game/util";

describe("Game Engine Simulation", () => {
  it("advances 1 game minute per tick and activates starter synergy", () => {
    const s0 = createInitialState("测试公司");
    expect(s0.totalMinutes).toBe(8 * 60 + 50);
    const s1 = tickGameMinute(s0);
    expect(s1.totalMinutes).toBe(8 * 60 + 51);
    // Starter team includes theory + engineer
    const syns = activeSynergies(s1.employees);
    expect(syns.some((x) => x.id === "syn_acad_eng")).toBe(true);
  });

  it("models work-hour curve: 996 drains energy & morale vs 955", () => {
    const p955 = predictSchedule(9, 17, false);
    const p996 = predictSchedule(9, 21, true);
    expect(p955.minEnergy).toBeGreaterThan(p996.minEnergy);
    expect(p955.moraleDaily).toBeGreaterThan(0);
    expect(p996.moraleDaily).toBeLessThan(0);

    let s996 = updateSchedule(createInitialState("卷王公司"), { startHour: 9, endHour: 21, workWeekends: true });
    s996 = advanceMinutes(s996, 1440);
    expect(s996.employees[0].morale).toBeLessThan(createInitialState("A").employees[0].morale);
  });

  it("runs multi-track projects through data -> training -> benchmark -> release", () => {
    let s = createInitialState("多线并行实验室");
    s.funds = 500_000;
    // Launch a side project and a flagship project in parallel
    s = startProject(s, {
      blueprintId: "s_code",
      codename: "MiniCoder",
      architecture: "transformer",
      employeeIds: [s.employees[0].id, s.employees[1].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 160,
    });
    s = startProject(s, {
      blueprintId: "s_edge",
      codename: "TinyEdge",
      architecture: "transformer",
      employeeIds: [s.employees[2].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 120,
    });
    expect(s.projects.length).toBe(2);

    // Advance up to 12 days (auto-resolve any blocking modal events)
    for (let day = 0; day < 12; day++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) {
        s.pendingEvent = null;
      }
      if (s.projects.some((p) => p.phase === "eval_ready")) break;
    }

    const ready = s.projects.find((p) => p.phase === "eval_ready");
    expect(ready).toBeDefined();
    expect(ready!.lossHistory.length).toBeGreaterThan(3);
    expect(ready!.sampleOutputs.length).toBeGreaterThan(1);

    s = runProjectBenchmark(s, ready!.id);
    const bench = s.projects.find((p) => p.id === ready!.id)!;
    expect(bench.phase).toBe("benchmarked");
    expect(bench.benchmarkResult).toBeDefined();

    s = publishProjectModel(s, bench.id, "NovaCoder-1.0", "closed");
    expect(s.releasedModels.length).toBe(1);
    expect(s.pendingReport?.modelId).toBe(s.releasedModels[0].id);
    expect(s.releasedModels[0].headlines.length).toBeGreaterThan(0);
  });

  it("differentiates A/B/C-end revenue by model attributes", () => {
    const s = createInitialState("营收测试");
    const codingModel: BenchmarkResult = {
      coding: 95,
      art: 20,
      agi: 45,
      knowledge: 85,
      usability: 50,
      safety: 60,
      efficiency: 90,
      overall: 78,
      tier: "A",
      rivalBeat: 4,
      hallucination: 10,
    };
    const artModel: BenchmarkResult = {
      coding: 20,
      art: 96,
      agi: 40,
      knowledge: 60,
      usability: 92,
      safety: 65,
      efficiency: 70,
      overall: 78,
      tier: "A",
      rivalBeat: 4,
      hallucination: 12,
    };
    const agiSafetyModel: BenchmarkResult = {
      coding: 55,
      art: 30,
      agi: 96,
      knowledge: 80,
      usability: 55,
      safety: 96,
      efficiency: 70,
      overall: 80,
      tier: "S",
      rivalBeat: 5,
      hallucination: 8,
    };

    const revCode = computeRevenue(
      s,
      { metrics: codingModel, track: "flagship", techScore: 70, userScore: 60, hallucinationRate: 10, releaseStrategy: "closed" },
      { cRevenue: 0 },
    );
    const revArt = computeRevenue(
      s,
      { metrics: artModel, track: "flagship", techScore: 65, userScore: 90, hallucinationRate: 12, releaseStrategy: "closed" },
      { cRevenue: 0 },
    );
    const revAgi = computeRevenue(
      s,
      { metrics: agiSafetyModel, track: "flagship", techScore: 88, userScore: 65, hallucinationRate: 8, releaseStrategy: "academic" },
      { cRevenue: 0 },
    );

    expect(revCode.b).toBeGreaterThan(revCode.c);
    expect(revArt.c).toBeGreaterThan(revArt.b);
    expect(revAgi.a).toBeGreaterThan(revAgi.b);
  });

  it("scales project startup budget with more employees, datasets, and TFLOPs", () => {
    const s = createInitialState("预算测试");
    const bp = getBlueprint("s_code");
    const b1 = estimateProjectBudget(bp, [s.employees[0]], [s.datasets[0]], bp.minTflops);
    const b2 = estimateProjectBudget(bp, s.employees, [...s.datasets, { ...s.datasets[0], id: "extra", sizeTB: 4 }], bp.minTflops + 80);
    expect(b2.staffCost).toBeGreaterThan(b1.staffCost);
    expect(b2.dataCost).toBeGreaterThan(b1.dataCost);
    expect(b2.computeCost).toBeGreaterThan(b1.computeCost);
    expect(b2.total).toBeGreaterThan(b1.total);

    const beforeFunds = s.funds;
    const afterStart = startProject(s, {
      blueprintId: "s_code",
      codename: "BudgetCheck",
      architecture: "transformer",
      employeeIds: [s.employees[0].id, s.employees[1].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 160,
    });
    const expected = estimateProjectBudget(bp, [s.employees[0], s.employees[1]], [s.datasets[0]], 160);
    expect(afterStart.funds).toBe(beforeFunds - expected.total);
  });

  it("occupies serving compute & storage upon publish and frees them on retireModel", () => {
    let s = createInitialState("部署资源测试");
    s.funds = 500_000;
    s = startProject(s, {
      blueprintId: "s_code",
      codename: "ServeBot",
      architecture: "transformer",
      employeeIds: [s.employees[0].id, s.employees[1].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 160,
    });
    for (let d = 0; d < 12; d++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.projects.some((p) => p.phase === "eval_ready")) break;
    }
    const ready = s.projects.find((p) => p.phase === "eval_ready")!;
    s = runProjectBenchmark(s, ready.id);
    const freeTbBefore = freeStorageTB(s);
    s = publishProjectModel(s, ready.id, "ServeBot-1.0", "closed");

    const model = s.releasedModels[0];
    expect(model.status).toBe("active");
    expect(model.servingTflops).toBeGreaterThan(0);
    expect(model.storageTB).toBeGreaterThan(0);
    expect(servingTflops(s)).toBe(model.servingTflops);
    expect(freeStorageTB(s)).toBeCloseTo(freeTbBefore - model.storageTB, 3);

    s = retireModel(s, model.id);
    expect(s.releasedModels[0].status).toBe("retired");
    expect(servingTflops(s)).toBe(0);
    expect(freeStorageTB(s)).toBeCloseTo(freeTbBefore, 3);
  });

  it("enforces storage capacity when acquiring datasets and allows NAS expansion", () => {
    let s = createInitialState("存储扩容测试");
    s.funds = 500_000;
    // Starter storage: 4 (base) + 12 (o_4090) = 16 TB; starter dataset = 1 TB => 15 TB free
    expect(totalStorageTB(s)).toBe(16);
    // Acquiring 8TB Crawl + 12TB Multimodal (=20TB) cannot both fit without NAS expansion
    s = acquireDataset(s, "d_crawl");
    expect(s.datasets.some((d) => d.name.includes("Common Crawl"))).toBe(true);
    s.level = 3;
    const before = s.datasets.length;
    s = acquireDataset(s, "d_multimodal"); // needs 12 TB, only 7 TB free -> blocked
    expect(s.datasets.length).toBe(before);

    s = buyHardware(s, "s_nas_20"); // +20 TB instant spot delivery
    expect(totalStorageTB(s)).toBe(36);
    s = acquireDataset(s, "d_multimodal");
    expect(s.datasets.length).toBe(before + 1);
  });

  it("deducts payroll monthly on the 1st with advance warning on the 30th", () => {
    let s = createInitialState("发薪周期测试");
    s.totalMinutes = 8 * 60 + 50; // Year 1 Month 1 Day 1
    // Advance to Year 1 Month 1 Day 2 (00:00) -> no payroll deducted
    s = advanceMinutes(s, 1440);
    expect(s.finance[0].payroll).toBe(0);

    // Advance day by day through Day 30 (pre-payday warning) and Day 31 (Month 2 Day 1 payday)
    let sawWarning = false;
    let sawPayday = false;
    for (let d = 0; d < 32; d++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.toasts.some((t) => t.text.includes("明日") && t.text.includes("月薪"))) {
        sawWarning = true;
      }
      if (s.finance[0]?.payroll > 0) {
        sawPayday = true;
        expect(s.finance[0].payroll).toBe(Math.round(monthlyPayroll(s)));
        break;
      }
    }
    expect(sawWarning).toBe(true);
    expect(sawPayday).toBe(true);
  });

  it("runs Jan 1 global ranking & awards starting Year 2 while calibrating Year 1 difficulty", () => {
    let s = createInitialState("年度评选测试");
    s.funds = 500_000;
    // Give Year 1 a realistic mid-high player model (overall 73, coding 83)
    s.releasedModels.push({
      id: "mdl_y1",
      name: "GarageCoder-1.0",
      track: "side",
      architecture: "transformer",
      focus: "coding",
      releaseStrategy: "open",
      releasedAtMinute: 90 * 1440,
      status: "active",
      servingTflops: 20,
      storageTB: 0.4,
      metrics: {
        coding: 84,
        art: 25,
        agi: 55,
        knowledge: 70,
        usability: 72,
        safety: 78,
        efficiency: 88,
        overall: 73,
        tier: "A",
        rivalBeat: 3,
        hallucination: 12,
      },
      tier: "A",
      techScore: 76,
      userScore: 75,
      hallucinationRate: 12,
      regulatoryImpact: 0,
      headlines: [],
      userComments: [],
      revenue: { a: 500, b: 1200, c: 400 },
      baseRevenue: { a: 500, b: 1200, c: 400 },
      lifeDays: 55,
      totalEarned: 10000,
      decay: 1,
    });

    // Jump close to end of Year 1 (day 359 -> cross into day 361 = Year 2, Jan 1)
    s.totalMinutes = 359 * 1440;
    for (let i = 0; i < 3; i++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.pendingAwards) break;
    }

    expect(s.pendingAwards).not.toBeNull();
    expect(s.pendingAwards!.year).toBe(2);
    expect(s.awardHistory.length).toBe(1);
    const overallAward = s.pendingAwards!.awards.find((a) => a.id === "best_overall")!;
    // Modest overall-73 model gets beaten by OpenMinds GPT-Y1 (80)
    expect(overallAward.playerOutcome).not.toBe("winner");
    // Strong specialist coding/efficiency can still win or earn nominations
    const codingAward = s.pendingAwards!.awards.find((a) => a.id === "best_coding")!;
    expect(["winner", "nominee"]).toContain(codingAward.playerOutcome);
  });

  it("visualizes incremental model liveStats growth during data & training", () => {
    let s = createInitialState("可视化成长测试");
    s.funds = 500_000;
    s = startProject(s, {
      blueprintId: "s_code",
      codename: "GrowModel",
      architecture: "transformer",
      employeeIds: [s.employees[0].id, s.employees[1].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 160,
    });
    expect(s.projects[0].liveStats.coding).toBe(0);

    // Advance partway through workday (starting 08:50 -> +4h = 12:50)
    s = advanceMinutes(s, 240);
    const mid = s.projects[0].liveStats.coding;
    expect(mid).toBeGreaterThan(0);

    // Advance further across multiple days into training
    for (let i = 0; i < 6; i++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
    }
    const later = s.projects[0]?.liveStats.coding ?? 0;
    expect(later).toBeGreaterThan(mid);
  });

  it("allows skipping night when everyone is off-duty and resumes at morning shift", () => {
    let s = createInitialState("跳过夜晚测试");
    // During morning duty hours (09:05), cannot skip night
    s = advanceMinutes(s, 20);
    expect(canSkipNight(s)).toBe(false);

    // Advance to evening off-duty (19:00 on Day 1)
    s.totalMinutes = 19 * 60;
    s = advanceMinutes(s, 2);
    expect(s.employees.every((e) => e.activity === "offduty")).toBe(true);
    expect(canSkipNight(s)).toBe(true);

    // Lower energy to confirm overnight sleep recovery triggers
    for (const e of s.employees) e.energy = 30;
    const prevDay = dayOf(s.totalMinutes);
    s = skipNight(s);

    expect(dayOf(s.totalMinutes)).toBe(prevDay + 1);
    expect(hourOf(s.totalMinutes)).toBe(s.schedule.startHour);
    expect(s.employees[0].energy).toBeGreaterThan(70);
    expect(canSkipNight(s)).toBe(false);
  });
});
