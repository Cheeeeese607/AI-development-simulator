import { describe, expect, it } from "vitest";
import { activeSynergies, getBlueprint } from "../game/catalog";
import {
  acquireDataset,
  advanceMinutes,
  buyHardware,
  buyStock,
  canSkipNight,
  createInitialState,
  dismissAwards,
  dismissReport,
  dismissToasts,
  handleEventChoice,
  publishProjectModel,
  retireModel,
  runProjectBenchmark,
  sellStock,
  servingTflops,
  skipNight,
  startProject,
  tickGameMinute,
  updateSchedule,
  upgradeCompany,
} from "../game/engine";
import { createPendingEvent } from "../game/events";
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
      speed: 86,
      value: 92,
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
      speed: 75,
      value: 70,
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
      speed: 68,
      value: 72,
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
    // Starter storage: 2 (base) + 4 (o_4090) = 6 TB; starter dataset = 2 TB => 4 TB free
    expect(totalStorageTB(s)).toBe(6);
    // Acquiring 14TB Crawl is blocked without NAS expansion
    const before = s.datasets.length;
    s = acquireDataset(s, "d_crawl");
    expect(s.datasets.length).toBe(before);

    s = buyHardware(s, "s_nas_20"); // +12 TB instant spot delivery -> 18 TB total (16 TB free)
    expect(totalStorageTB(s)).toBe(18);
    s = acquireDataset(s, "d_crawl");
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

  it("runs Jan 1 global ranking & awards starting Year 2 with 8 awards and dynamic NPC rivals", () => {
    let s = createInitialState("年度评选测试");
    s.funds = 500_000;
    // Advance through Year 1 partway so NPC studios actively release iterative models
    for (let d = 0; d < 220; d++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
    }
    const npcReleases = s.npcModels.filter((m) => m.releasedAtDay > 1);
    expect(npcReleases.length).toBeGreaterThanOrEqual(12);

    // Give Year 1 a realistic mid-high player model with strong coding, speed & value
    s.releasedModels.push({
      id: "mdl_y1",
      name: "GarageCoder-1.0",
      track: "side",
      architecture: "moe",
      focus: "coding",
      releaseStrategy: "open",
      releasedAtMinute: 90 * 1440,
      status: "active",
      servingTflops: 20,
      storageTB: 0.4,
      metrics: {
        coding: 88,
        art: 25,
        agi: 58,
        knowledge: 70,
        usability: 72,
        safety: 78,
        speed: 90,
        value: 92,
        overall: 74,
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

    // Advance from Day 221 to Year 2 Jan 1 (Day 361)
    for (let i = 0; i < 150; i++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.pendingAwards) break;
    }

    expect(s.pendingAwards).not.toBeNull();
    expect(s.pendingAwards!.year).toBe(2);
    expect(s.pendingAwards!.awards.length).toBe(8);
    expect(s.pendingAwards!.awards.some((a) => a.id === "best_speed")).toBe(true);
    expect(s.pendingAwards!.awards.some((a) => a.id === "best_value")).toBe(true);
    expect(s.awardHistory.length).toBe(1);
    const overallAward = s.pendingAwards!.awards.find((a) => a.id === "best_overall")!;
    // Modest overall-74 model should be overtaken by dynamically iterated Year 1 rivals
    expect(overallAward.playerOutcome).not.toBe("winner");
    // Strong specialist speed/value can earn a win or nomination
    const speedAward = s.pendingAwards!.awards.find((a) => a.id === "best_speed")!;
    expect(["winner", "nominee"]).toContain(speedAward.playerOutcome);
  });

  it("initializes difficulty starting funds (300k/150k/100k) and scales budgets/revenue", () => {
    const easy = createInitialState("简单公司", "easy");
    const normal = createInitialState("普通公司", "normal");
    const hard = createInitialState("困难公司", "hard");

    expect(easy.funds).toBe(300_000);
    expect(normal.funds).toBe(150_000);
    expect(hard.funds).toBe(100_000);
    expect(easy.difficulty).toBe("easy");
    expect(normal.difficulty).toBe("normal");
    expect(hard.difficulty).toBe("hard");

    const bp = getBlueprint("s_code");
    const bEasy = estimateProjectBudget(bp, [easy.employees[0]], [easy.datasets[0]], bp.minTflops, "easy");
    const bHard = estimateProjectBudget(bp, [hard.employees[0]], [hard.datasets[0]], bp.minTflops, "hard");
    expect(bHard.total).toBeGreaterThan(bEasy.total);

    const sampleMetrics: BenchmarkResult = {
      coding: 80,
      art: 50,
      agi: 70,
      knowledge: 75,
      usability: 70,
      safety: 72,
      speed: 82,
      value: 84,
      overall: 76,
      tier: "A",
      rivalBeat: 4,
      hallucination: 12,
    };
    const revEasy = computeRevenue(
      easy,
      { metrics: sampleMetrics, track: "flagship", techScore: 75, userScore: 72, hallucinationRate: 12, releaseStrategy: "closed" },
      { cRevenue: 0 },
    );
    const revHard = computeRevenue(
      hard,
      { metrics: sampleMetrics, track: "flagship", techScore: 75, userScore: 72, hallucinationRate: 12, releaseStrategy: "closed" },
      { cRevenue: 0 },
    );
    expect(revEasy.a + revEasy.b + revEasy.c).toBeGreaterThan(revHard.a + revHard.b + revHard.c);
  });

  it("visualizes incremental model liveStats growth including speed and value", () => {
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
    expect(s.projects[0].liveStats.speed).toBe(0);
    expect(s.projects[0].liveStats.value).toBe(0);

    // Advance partway through workday (starting 08:50 -> +4h = 12:50)
    s = advanceMinutes(s, 240);
    const mid = s.projects[0].liveStats.coding;
    expect(mid).toBeGreaterThan(0);
    expect(s.projects[0].liveStats.speed).toBeGreaterThan(0);
    expect(s.projects[0].liveStats.value).toBeGreaterThan(0);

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

  it("paces Phase 1 data collection and Phase 2 training cleanly", () => {
    let s = createInitialState("研发节奏测试");
    s.funds = 500_000;
    s = buyHardware(s, "o_4090"); // 560 TF total
    s = startProject(s, {
      blueprintId: "f_llm",
      codename: "PacedLLM",
      architecture: "transformer",
      employeeIds: s.employees.map((e) => e.id),
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 500,
    });

    // After 1 workday, Phase 1 (data) should still be in progress, not finished instantly
    s = advanceMinutes(s, 1440);
    if (s.pendingEvent) s.pendingEvent = null;
    expect(s.projects[0].phase).toBe("data");
    expect(s.projects[0].progress).toBeGreaterThan(10);
    expect(s.projects[0].progress).toBeLessThan(100);

    // Advance further until training completes (reasonable overall cadence)
    let finishedDay = -1;
    for (let d = 2; d <= 16; d++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.projects[0].phase === "eval_ready") {
        finishedDay = d;
        break;
      }
    }
    expect(finishedDay).toBeGreaterThanOrEqual(4);
    expect(finishedDay).toBeLessThanOrEqual(15);
  });

  it("unlocks stock market at Lv.5 and supports profitable trading plus event/model/award catalysts", () => {
    let s = createInitialState("股票测试科技");
    expect(s.stock.listed).toBe(false);

    // Trading blocked before Lv.5
    const beforeLocked = buyStock(s, 100);
    expect(beforeLocked.stock.ownedShares).toBe(0);

    // Upgrade from Lv.4 -> Lv.5 triggers IPO
    s.level = 4;
    s.reputation = 2000;
    s.funds = 20_000_000;
    s = upgradeCompany(s);
    expect(s.level).toBe(5);
    expect(s.stock.listed).toBe(true);
    expect(s.stock.price).toBeGreaterThan(0);
    expect(s.stock.history.length).toBeGreaterThanOrEqual(1);

    // Buy 500 shares, simulate price rise, sell 500 shares for realized profit
    const fundsBeforeBuy = s.funds;
    s = buyStock(s, 500);
    expect(s.stock.ownedShares).toBe(500);
    expect(s.funds).toBeLessThan(fundsBeforeBuy);

    s.stock.price = Math.round((s.stock.price * 1.4) * 100) / 100;
    s = sellStock(s, 500);
    expect(s.stock.ownedShares).toBe(0);
    expect(s.stock.realizedPnl).toBeGreaterThan(0);
    expect(s.funds).toBeGreaterThan(fundsBeforeBuy);

    // Step daily stock market over Year 1 before launching flagship on Day 350
    for (let d = 0; d < 349; d++) {
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
    }
    expect(s.stock.history.length).toBe(60);

    // Publishing an S+ flagship boosts stock price; retiring active flagship lowers it
    s = buyHardware(s, "s_nas_20"); // instant storage expansion for flagship serving
    s = startProject(s, {
      blueprintId: "f_llm",
      codename: "StockStar",
      architecture: "transformer",
      employeeIds: [s.employees[0].id, s.employees[1].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 280,
    });
    s.projects[0].phase = "eval_ready";
    s.projects[0].progress = 100;
    s.projects[0].benchmarkResult = {
      coding: 99,
      art: 99,
      agi: 99,
      knowledge: 99,
      usability: 99,
      safety: 99,
      speed: 99,
      value: 99,
      overall: 99,
      tier: "S+",
      rivalBeat: 6,
      hallucination: 4,
    };
    const pxBeforePublish = s.stock.price;
    s = publishProjectModel(s, s.projects[0].id, "Star-SPlus", "closed");
    expect(s.stock.price).toBeGreaterThan(pxBeforePublish);
    expect(s.stock.news[0].title).toContain("Star-SPlus");
    s = dismissReport(s);

    // Advance to Year 2 Jan 1: winning annual awards boosts stock price
    let pxBeforeWinAward = s.stock.price;
    for (let d = 0; d < 15; d++) {
      pxBeforeWinAward = s.stock.price;
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.pendingAwards) break;
    }
    expect(s.pendingAwards).not.toBeNull();
    expect(s.stock.price).toBeGreaterThan(pxBeforeWinAward);
    s = dismissAwards(s);

    const pxBeforeRetire = s.stock.price;
    s = retireModel(s, s.releasedModels[0].id);
    expect(s.stock.price).toBeLessThan(pxBeforeRetire);

    // PR crisis choice hurts stock price; breakthrough choice boosts it
    s.pendingEvent = createPendingEvent(s, "ev_jailbreak", { modelId: s.releasedModels[0].id });
    const pxBeforePr = s.stock.price;
    s = handleEventChoice(s, "blame");
    expect(s.stock.price).toBeLessThan(pxBeforePr);

    s.pendingEvent = createPendingEvent(s, "ev_emerge", {});
    const pxBeforeEmerge = s.stock.price;
    s = handleEventChoice(s, "paper");
    expect(s.stock.price).toBeGreaterThan(pxBeforeEmerge);

    // Advance through Year 2 with no new models; Year 3 Jan 1 winning no awards hurts stock price
    s.releasedModels = [];
    let pxBeforeLoseAward = s.stock.price;
    for (let d = 0; d < 365; d++) {
      pxBeforeLoseAward = s.stock.price;
      s = advanceMinutes(s, 1440);
      if (s.pendingEvent) s.pendingEvent = null;
      if (s.pendingAwards) break;
    }
    expect(s.pendingAwards).not.toBeNull();
    expect(s.stock.price).toBeLessThan(pxBeforeLoseAward);
  });

  it("keeps project benchmarkResult reference identity intact when dismissing toasts", () => {
    let s = createInitialState("跑分引用稳定性测试");
    s.funds = 500_000;
    s = startProject(s, {
      blueprintId: "s_code",
      codename: "StableBench",
      architecture: "transformer",
      employeeIds: [s.employees[0].id],
      datasetIds: [s.datasets[0].id],
      allocatedTflops: 150,
    });
    s.projects[0].phase = "eval_ready";
    s = runProjectBenchmark(s, s.projects[0].id);
    const benchRef = s.projects[0].benchmarkResult;
    expect(benchRef).toBeDefined();

    s.toasts.push({ id: "t_expire", text: "通知测试", kind: "info" });
    const beforeCount = s.toasts.length;
    const after = dismissToasts(s, ["t_expire"]);
    expect(after.toasts.length).toBe(beforeCount - 1);
    expect(after.toasts.some((t) => t.id === "t_expire")).toBe(false);
    expect(after.projects[0].benchmarkResult).toBe(benchRef);
  });
});
