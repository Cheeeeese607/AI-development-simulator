import {
  DATASET_OFFERS,
  DIFFICULTY_INFO,
  FUNDING,
  LEVELS,
  MARKET_NEWS_DOWN,
  MARKET_NEWS_FLAT,
  MARKET_NEWS_UP,
  ROUTES,
  SPEECH,
  XP_PER_LEVEL,
  activeSynergies,
  createInitialRivalEcosystem,
  generateAnnualRivals,
  generateEmployee,
  generateNpcModelRelease,
  getAnnualTheme,
  getBlueprint,
  getHardware,
  mergeEffects,
  mulberry32,
} from "./catalog";
import { createPendingEvent, resolveEvent, rollRandomEvent } from "./events";
import {
  STOCK_FEE_RATE,
  applyStockShock,
  createInitialStockState,
  listCompanyStock,
  round2,
  stepDailyStockMarket,
} from "./stock";
import {
  RECOVER_AWAKE,
  RECOVER_SLEEP,
  TRACK_LIFE,
  computeBenchmark,
  computeFactor,
  computeRevenue,
  dailyMoraleDelta,
  dataScoreOf,
  drainRate,
  empEfficiency,
  estimateProjectBudget,
  estimateProjectStats,
  generateHeadlines,
  isOnDutyHour,
  isSleepHour,
  lossAt,
  modelFreshness,
  modelServingRequirements,
  sampleFor,
  scheduleHours,
  techScoreOf,
  userScoreOf,
} from "./formulas";
import {
  SAVE_VERSION,
  type AnnualAwardsRecord,
  type AnnualRankingEntry,
  type Architecture,
  type AwardResult,
  type Difficulty,
  type Employee,
  type GameState,
  type Project,
  type ProjectLiveStats,
  type ReleaseStrategy,
  type ReleasedModel,
  type Role,
  type TechRoute,
} from "./types";
import {
  addLog,
  calendarOf,
  clamp,
  dailyCloud,
  dailyPower,
  dayOf,
  fmtMoney,
  freeStorageTB,
  getEmployee,
  getProject,
  hourOf,
  maxSlots,
  maxTeam,
  minuteOfHour,
  monthlyPayroll,
  newId,
  pickOne,
  projectTeam,
  removeEmployee,
  rnd,
  toast,
  totalStorageTB,
  totalTflops,
  usedStorageTB,
  weekdayOf,
} from "./util";

function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

function makeCandidatePool(s: GameState, count = 6): Employee[] {
  const roles: Role[] = ["algorithm", "data", "engineering", "product", "safety", "ops"];
  const list: Employee[] = [];
  for (let i = 0; i < count; i++) {
    const role = roles[(i + Math.floor(rnd(s) * roles.length)) % roles.length];
    const maxL = Math.min(4, s.level + (s.reputation >= 120 || s.techCommunityRep >= 40 ? 1 : 0));
    const lv = 1 + Math.floor(rnd(s) * maxL);
    const seed = Math.floor(rnd(s) * 0x7fffffff);
    const emp = generateEmployee(mulberry32(seed), newId(s, "cand"), role, lv, s.totalMinutes);
    // boost quality slightly when techCommunityRep is high
    if (s.techCommunityRep > 20) {
      const bonus = Math.min(10, Math.floor(s.techCommunityRep / 12));
      emp.stats.algorithm = Math.min(99, emp.stats.algorithm + bonus);
      emp.stats.engineering = Math.min(99, emp.stats.engineering + Math.floor(bonus * 0.7));
    }
    list.push(emp);
  }
  return list;
}

export function createInitialState(companyName = "星火智算 AI", difficulty: Difficulty = "normal"): GameState {
  const rngSeed = 20261207;
  const rng = mulberry32(rngSeed);
  const startMin = 8 * 60 + 50; // Day 1 08:50
  const diffCfg = DIFFICULTY_INFO[difficulty];

  const e1 = generateEmployee(rng, "emp1", "algorithm", 1, startMin);
  e1.traits = ["theory", "paperfan"];
  e1.faction = "academic";
  e1.stats.algorithm = Math.max(46, e1.stats.algorithm);

  const e2 = generateEmployee(rng, "emp2", "data", 1, startMin);
  e2.traits = ["datacleaner", "coffee"];
  e2.faction = "neutral";
  e2.stats.data = Math.max(44, e2.stats.data);

  const e3 = generateEmployee(rng, "emp3", "engineering", 1, startMin);
  e3.traits = ["engineer", "labeler"];
  e3.faction = "engineering";
  e3.stats.engineering = Math.max(45, e3.stats.engineering);

  const initOffer = DATASET_OFFERS[0];
  const initHw = getHardware("o_4090");
  const eco = createInitialRivalEcosystem(rng, difficulty, 1);

  const state: GameState = {
    version: SAVE_VERSION,
    difficulty,
    companyName: companyName.trim() || "星火智算 AI",
    level: 1,
    techRoute: null,
    funds: diffCfg.startFunds,
    reputation: 5,
    techCommunityRep: 2,
    userRep: 5,
    regulatoryRisk: 0,
    fundingRound: 0,
    totalMinutes: startMin,
    speed: 1,
    nightFastForward: true,
    schedule: { startHour: 9, endHour: 18, workWeekends: false },
    employees: [e1, e2, e3],
    datasets: [
      {
        id: "ds1",
        name: initOffer.name,
        source: initOffer.source,
        sizeTB: initOffer.sizeTB,
        quality: initOffer.quality,
        diversity: initOffer.diversity,
        bias: initOffer.bias,
        freshness: initOffer.freshness,
        legalRisk: initOffer.legalRisk,
        domain: initOffer.domain,
      },
    ],
    compute: {
      ownedRacks: [
        {
          id: "rk1",
          hwId: initHw.id,
          name: initHw.name,
          tflops: initHw.tflops,
          storageTB: initHw.storageTB,
          powerPerDay: initHw.power,
        },
      ],
      pendingOrders: [],
      cloudRentals: [],
      marketPriceMultiplier: 1.0,
      marketQueueDays: 1,
      marketNews: "算力市场平稳运行，RTX 4090 现货充足",
    },
    projects: [],
    releasedModels: [],
    rivalStudios: eco.rivalStudios,
    npcModels: eco.npcModels,
    candidates: [],
    candidatesRefreshDay: 1,
    pendingEvent: null,
    eventCooldownDay: 0,
    log: [
      {
        id: "log0",
        minute: startMin,
        type: "milestone",
        title: "公司成立！",
        detail: `${companyName.trim() || "星火智算 AI"}（${diffCfg.label}模式 · 启动资金 ${fmtMoney(diffCfg.startFunds)}）在车库里插上了第一台服务器电源。`,
        highlight: true,
      },
    ],
    finance: [],
    lastDayNet: 0,
    pendingReport: null,
    awardHistory: [],
    pendingAwards: null,
    lastAwardYear: 1,
    lastPayrollMonthKey: "1-1",
    rngSeed: 987654321,
    nextId: 20,
    flags: {},
    dataGB: 0,
    stock: createInitialStockState(false, 1),
    toasts: [],
  };

  state.candidates = makeCandidatePool(state, 6);
  return state;
}

function grantXp(s: GameState, e: Employee, amount: number): void {
  e.xp += amount;
  while (e.xp >= XP_PER_LEVEL(e.level) && e.level < 10) {
    e.xp -= XP_PER_LEVEL(e.level);
    e.level += 1;
    e.stats.algorithm = Math.min(99, e.stats.algorithm + 3);
    e.stats.data = Math.min(99, e.stats.data + 3);
    e.stats.engineering = Math.min(99, e.stats.engineering + 3);
    e.stats.product = Math.min(99, e.stats.product + 3);
    e.stats.safety = Math.min(99, e.stats.safety + 3);
    e.stats.creativity = Math.min(99, e.stats.creativity + 3);
    toast(s, `${e.name} 升至 Lv.${e.level}！`, "good");
  }
}

export function trainingTflops(s: GameState): number {
  return s.projects
    .filter((p) => p.phase === "data" || p.phase === "training")
    .reduce((sum, p) => sum + p.allocatedTflops, 0);
}

export function servingTflops(s: GameState): number {
  return s.releasedModels
    .filter((m) => m.status !== "retired")
    .reduce((sum, m) => sum + (m.servingTflops ?? 0), 0);
}

export function usedTflops(s: GameState): number {
  return trainingTflops(s) + servingTflops(s);
}

export function freeTflops(s: GameState): number {
  return Math.max(0, totalTflops(s) - usedTflops(s));
}

function maybeSpeak(s: GameState, e: Employee): void {
  if (e.speechUntil && s.totalMinutes < e.speechUntil) return;
  if (rnd(s) > 0.012) return;
  let pool = SPEECH.work;
  if (e.energy < 25) pool = SPEECH.tired;
  else if (e.morale < 30) pool = SPEECH.upset;
  else if (e.activity === "paper") pool = SPEECH.paper;
  else if (e.activity === "conference") pool = SPEECH.conference;
  else if (e.activity === "share") pool = SPEECH.share;
  else if (e.activity === "slack") pool = SPEECH.slack;
  else if (e.morale > 85 && rnd(s) < 0.4) pool = SPEECH.happy;
  e.speech = pickOne(s, pool);
  e.speechUntil = s.totalMinutes + 18;
}

function stepEmployees(s: GameState, hour: number, weekday: number): void {
  const onDuty = isOnDutyHour(s, hour, weekday);
  const workedToday =
    s.schedule.startHour === 0 && s.schedule.endHour === 24 ? 10 + (hour % 14) : Math.max(0, hour - s.schedule.startHour);

  for (const e of s.employees) {
    if (e.vacationUntil && s.totalMinutes < e.vacationUntil) {
      e.activity = "offduty";
      e.energy = clamp(e.energy + RECOVER_SLEEP, 0, 100);
      continue;
    }

    if (!onDuty) {
      e.activity = "offduty";
      e.energy = clamp(e.energy + (isSleepHour(hour) ? RECOVER_SLEEP : RECOVER_AWAKE), 0, 100);
      continue;
    }

    // Personal timed tasks
    if (e.activityTicksLeft > 0 && (e.activity === "paper" || e.activity === "conference" || e.activity === "share" || e.activity === "slack")) {
      e.activityTicksLeft -= 1;
      if (e.activity === "slack") {
        e.energy = clamp(e.energy + 0.16, 0, 100);
        e.morale = clamp(e.morale + 0.06, 0, 100);
      } else {
        e.energy = clamp(e.energy - drainRate(workedToday, false), 0, 100);
      }

      if (e.activityTicksLeft === 0) {
        if (e.activity === "paper") {
          e.stats.algorithm = Math.min(99, e.stats.algorithm + 2);
          e.stats.creativity = Math.min(99, e.stats.creativity + 1);
          s.techCommunityRep += 0.5;
          grantXp(s, e, 120);
          toast(s, `${e.name} 精读论文完成，算法 +2`, "good");
        } else if (e.activity === "conference") {
          s.reputation += 2;
          s.techCommunityRep += 2;
          e.stats.creativity = Math.min(99, e.stats.creativity + 2);
          e.stats.product = Math.min(99, e.stats.product + 1);
          grantXp(s, e, 160);
          toast(s, `${e.name} 参会归来，公司声望 +2`, "good");
        } else if (e.activity === "share") {
          for (const mate of s.employees) {
            grantXp(s, mate, 65);
            mate.morale = clamp(mate.morale + 3, 0, 100);
          }
          toast(s, `${e.name} 举办内部分享，全员收获经验`, "good");
          // Chance to spark paper-vs-engineering debate if both exist
          const a = s.employees.find((x) => x.faction === "academic");
          const b = s.employees.find((x) => x.faction === "engineering");
          if (a && b && !s.pendingEvent && rnd(s) < 0.25) {
            s.pendingEvent = createPendingEvent(s, "ev_fight", { a: a.id, b: b.id });
          }
        } else if (e.activity === "slack") {
          toast(s, `${e.name} 摸鱼结束，精神恢复`, "info");
        }
        e.activity = "idle";
      } else {
        maybeSpeak(s, e);
      }
      continue;
    }

    const p = getProject(s, e.assignedProjectId);
    if (p && (p.phase === "data" || p.phase === "training")) {
      e.activity = "work";
      const syn = mergeEffects(activeSynergies(projectTeam(s, p)));
      const drain = drainRate(workedToday, true) * (1 + syn.energyDrain);
      e.energy = clamp(e.energy - drain, 0, 100);
      if (syn.moraleRegen > 0) e.morale = clamp(e.morale + syn.moraleRegen, 0, 100);
      grantXp(s, e, 0.55);
      maybeSpeak(s, e);
    } else {
      e.activity = "idle";
      e.energy = clamp(e.energy - drainRate(workedToday, false) * 0.4, 0, 100);
      maybeSpeak(s, e);
    }
  }
}

function stepProjects(s: GameState, hour: number, weekday: number): void {
  const onDuty = isOnDutyHour(s, hour, weekday);
  const route = ROUTES.find((r) => r.id === s.techRoute);

  for (const p of s.projects) {
    if (p.phase === "eval_ready" || p.phase === "benchmarked") continue;
    const bp = getBlueprint(p.blueprintId);
    const team = projectTeam(s, p);
    const activeTeam = onDuty
      ? team.filter((e) => e.activity === "work" && !(e.vacationUntil && s.totalMinutes < e.vacationUntil))
      : [];
    const syn = mergeEffects(activeSynergies(team));

    if (p.phase === "data") {
      // Human-driven data collection & cleaning (diminishing returns for large teams)
      let rawPower = 0;
      for (const e of activeTeam) {
        const power = (0.5 * e.stats.data + 0.3 * e.stats.engineering + 0.2 * e.stats.algorithm) / 48;
        rawPower += power * empEfficiency(e);
      }
      const effectivePower = rawPower <= 1.8 ? rawPower : 1.8 + Math.pow(rawPower - 1.8, 0.65) * 0.9;
      const work = effectivePower * (1 + syn.output * 0.7 + syn.dataQuality * 0.35);
      const prev = p.progress;
      p.progress = clamp(prev + (work / Math.max(1, p.dataWork)) * 100, 0, 100);
      if (p.progress >= 100) {
        p.phase = "training";
        p.progress = 0;
        p.lossHistory.push({ step: 0, ...lossAt(0, p.seed, p.dataScore, p.overfit) });
        p.sampleOutputs.push(sampleFor(p.focus, 5, p.seed));
        toast(s, `${p.codename} 数据准备完成，正式开始训练`, "info");
      }
    } else if (p.phase === "training") {
      const cf = computeFactor(p.allocatedTflops, bp.minTflops);
      p.cfSum += cf;
      p.cfN += 1;
      let activePower = 0;
      for (const e of activeTeam) {
        const power = (0.5 * e.stats.algorithm + 0.35 * e.stats.engineering + 0.15 * e.stats.safety) / 42;
        activePower += power * empEfficiency(e);
      }
      const humanBoost = 0.72 + 0.78 * clamp(activePower / 2.0, 0, 1.35);
      const speedMult = clamp(1 + syn.trainSpeed + syn.output * 0.4 + (route?.mods.trainSpeed ?? 0), 0.4, 2.4);
      const work = cf * humanBoost * speedMult;
      const prev = p.progress;
      p.progress = clamp(prev + (work / Math.max(1, p.trainWork)) * 100, 0, 100);

      // Update loss curve every 2%
      if (Math.floor(p.progress / 2) > Math.floor(prev / 2) || p.progress >= 100) {
        p.lossHistory.push({ step: Math.round(p.progress), ...lossAt(p.progress, p.seed, p.dataScore, p.overfit) });
        if (p.lossHistory.length > 55) p.lossHistory.shift();
      }
      // Update evolving sample outputs at checkpoints
      for (const cp of [15, 35, 55, 75, 92]) {
        if (prev < cp && p.progress >= cp) {
          p.sampleOutputs.push(sampleFor(p.focus, p.progress, p.seed));
          if (p.sampleOutputs.length > 6) p.sampleOutputs.shift();
        }
      }

      // Training incidents (if no event currently blocking)
      if (!s.pendingEvent && p.progress > 15 && p.progress < 95 && Math.floor(p.progress / 18) > Math.floor(prev / 18)) {
        const avgEnergy = team.length ? team.reduce((a, b) => a + b.energy, 0) / team.length : 70;
        const fatigueRisk = avgEnergy < 35 ? 0.08 : 0;
        const routeDis = route?.mods.disaster ?? 0;
        const incMult = DIFFICULTY_INFO[s.difficulty ?? "normal"].incidentMult;
        const disProb = clamp((0.12 + fatigueRisk) * (1 - syn.disasterReduction) * (1 + routeDis) * incMult, 0.02, 0.4);
        const r = rnd(s);
        if (r < disProb) {
          const kind = rnd(s);
          if (kind < 0.35) {
            p.overfit += 2;
            s.pendingEvent = createPendingEvent(s, "ev_overfit", { projectId: p.id });
          } else if (kind < 0.7) {
            s.pendingEvent = createPendingEvent(s, "ev_forget", { projectId: p.id });
          } else {
            s.pendingEvent = createPendingEvent(s, "ev_align", { projectId: p.id });
          }
        } else if (r > 0.93) {
          s.pendingEvent = createPendingEvent(s, "ev_emerge", { projectId: p.id });
        }
      }

      if (p.progress >= 100) {
        p.phase = "eval_ready";
        p.progress = 100;
        toast(s, `${p.codename} 训练完成，可开启全球基准跑分`, "good");
        addLog(s, "milestone", `${p.codename} 训练完成`, "模型已就绪，等待开启跑分评估。");
      }
    }

    // Update live visualized model attribute growth
    const ratio = p.phase === "data" ? (p.progress / 100) * 0.35 : p.phase === "training" ? 0.35 + (p.progress / 100) * 0.65 : 1;
    const target = estimateProjectStats(s, p);
    const prevStats: ProjectLiveStats = p.liveStats ?? {
      coding: 0,
      art: 0,
      agi: 0,
      knowledge: 0,
      usability: 0,
      safety: 0,
      speed: 0,
      value: 0,
    };
    const keys: (keyof ProjectLiveStats)[] = ["coding", "art", "agi", "knowledge", "usability", "safety", "speed", "value"];
    const nextStats: ProjectLiveStats = { ...prevStats };
    let bestKey: keyof ProjectLiveStats | null = null;
    let bestDiff = 0;
    for (const k of keys) {
      const val = Math.min(100, Math.max(prevStats[k], Math.round(target[k] * ratio)));
      if (val > prevStats[k]) {
        const diff = val - prevStats[k];
        if (diff > bestDiff) {
          bestDiff = diff;
          bestKey = k;
        }
      }
      nextStats[k] = val;
    }
    p.liveStats = nextStats;
    if (bestKey && bestDiff > 0) {
      p.lastStatGain = { key: bestKey, amount: bestDiff, minute: s.totalMinutes };
    }
  }
}

function evaluateAnnualAwards(s: GameState, ceremonyYear: number): AnnualAwardsRecord {
  const targetYear = ceremonyYear - 1;
  const theme = getAnnualTheme(targetYear);
  const playerEntries: AnnualRankingEntry[] = s.releasedModels
    .filter((m) => calendarOf(m.releasedAtMinute).year === targetYear)
    .map((m) => ({
      name: m.name,
      studio: s.companyName,
      isPlayer: true,
      modelId: m.id,
      overall: m.metrics.overall,
      coding: m.metrics.coding,
      art: m.metrics.art,
      agi: m.metrics.agi,
      safety: m.metrics.safety,
      speed: m.metrics.speed,
      value: m.metrics.value,
      strategy: m.releaseStrategy,
    }));

  const yearNpcModels = (s.npcModels ?? []).filter((m) => m.releasedYear === targetYear);
  // Keep each rival studio's strongest model of the year for annual awards so multi-release studios don't flood Top 3
  const bestByStudio = new Map<string, AnnualRankingEntry>();
  for (const m of yearNpcModels) {
    const entry: AnnualRankingEntry = {
      name: m.name,
      studio: m.studio,
      isPlayer: false,
      overall: m.overall,
      coding: m.coding,
      art: m.art,
      agi: m.agi,
      safety: m.safety,
      speed: m.speed,
      value: m.value,
      strategy: m.strategy,
    };
    const prev = bestByStudio.get(m.studio);
    if (!prev || entry.overall > prev.overall) {
      bestByStudio.set(m.studio, entry);
    }
  }
  const rivals: AnnualRankingEntry[] = Array.from(bestByStudio.values());

  // Top up missing studios only if legacy save lacked full year coverage
  if (new Set(rivals.map((r) => r.studio)).size < 6) {
    const existingStudios = new Set(rivals.map((r) => r.studio));
    for (const fallback of generateAnnualRivals(ceremonyYear)) {
      if (!existingStudios.has(fallback.studio)) {
        rivals.push(fallback);
      }
    }
  }

  const all: AnnualRankingEntry[] = [...playerEntries, ...rivals];
  const topRanking = [...all].sort((a, b) => b.overall - a.overall).slice(0, 10);

  const specs: {
    id: string;
    title: string;
    icon: string;
    score: (e: AnnualRankingEntry) => number;
    winCash: number;
    nomCash: number;
    winRep: number;
    nomRep: number;
    winTechRep?: number;
    nomTechRep?: number;
    winRegDelta?: number;
    nomRegDelta?: number;
    nomLimit: number;
  }[] = [
    {
      id: "best_overall",
      title: "年度最佳模型",
      icon: "trophy",
      score: (e) => e.overall,
      winCash: 120000,
      nomCash: 20000,
      winRep: 35,
      nomRep: 8,
      nomLimit: 5,
    },
    {
      id: "best_coding",
      title: "最佳编程模型",
      icon: "code",
      score: (e) => e.coding,
      winCash: 60000,
      nomCash: 10000,
      winRep: 18,
      nomRep: 4,
      nomLimit: 3,
    },
    {
      id: "best_art",
      title: "最佳创意艺术",
      icon: "art",
      score: (e) => e.art,
      winCash: 60000,
      nomCash: 10000,
      winRep: 18,
      nomRep: 4,
      nomLimit: 3,
    },
    {
      id: "best_agi",
      title: "AGI 推理突破奖",
      icon: "brain",
      score: (e) => e.agi,
      winCash: 80000,
      nomCash: 12000,
      winRep: 25,
      nomRep: 5,
      nomLimit: 3,
    },
    {
      id: "best_safety",
      title: "可信与安全奖",
      icon: "shield",
      score: (e) => e.safety,
      winCash: 50000,
      nomCash: 8000,
      winRep: 20,
      nomRep: 4,
      winRegDelta: -8,
      nomRegDelta: -2,
      nomLimit: 3,
    },
    {
      id: "best_speed",
      title: "极速推理之星",
      icon: "speed",
      score: (e) => e.speed,
      winCash: 50000,
      nomCash: 8000,
      winRep: 16,
      nomRep: 4,
      nomLimit: 3,
    },
    {
      id: "best_value",
      title: "极致性价比奖",
      icon: "money",
      score: (e) => e.value,
      winCash: 55000,
      nomCash: 9000,
      winRep: 18,
      nomRep: 4,
      nomLimit: 3,
    },
    {
      id: "best_oss",
      title: "开源生态先锋",
      icon: "bolt",
      score: (e) =>
        Math.round(0.5 * e.overall + 0.5 * e.value) + (e.strategy === "open" || e.strategy === "academic" ? 12 : 0),
      winCash: 50000,
      nomCash: 8000,
      winRep: 12,
      nomRep: 3,
      winTechRep: 25,
      nomTechRep: 6,
      nomLimit: 3,
    },
  ];

  const awards: AwardResult[] = [];
  let totalCash = 0;
  let totalRep = 0;
  let totalTechRep = 0;
  let totalRegDelta = 0;
  let winCount = 0;
  let nomCount = 0;

  for (const spec of specs) {
    const sorted = [...all].sort((a, b) => spec.score(b) - spec.score(a));
    const winner = sorted[0];
    const pIdx = sorted.findIndex((e) => e.isPlayer);
    const playerEntry = pIdx >= 0 ? sorted[pIdx] : undefined;
    const playerRank = pIdx >= 0 ? pIdx + 1 : undefined;
    const outcome: AwardResult["playerOutcome"] =
      pIdx === 0 ? "winner" : pIdx > 0 && pIdx < spec.nomLimit ? "nominee" : "none";

    const cashBonus = outcome === "winner" ? spec.winCash : outcome === "nominee" ? spec.nomCash : 0;
    const repBonus = outcome === "winner" ? spec.winRep : outcome === "nominee" ? spec.nomRep : 0;
    const techRepBonus = outcome === "winner" ? (spec.winTechRep ?? 0) : outcome === "nominee" ? (spec.nomTechRep ?? 0) : 0;
    const regDelta = outcome === "winner" ? (spec.winRegDelta ?? 0) : outcome === "nominee" ? (spec.nomRegDelta ?? 0) : 0;

    if (outcome === "winner") winCount += 1;
    else if (outcome === "nominee") nomCount += 1;

    totalCash += cashBonus;
    totalRep += repBonus;
    totalTechRep += techRepBonus;
    totalRegDelta += regDelta;

    awards.push({
      id: spec.id,
      title: spec.title,
      icon: spec.icon,
      winnerName: winner.name,
      winnerStudio: winner.studio,
      winnerScore: Math.round(spec.score(winner)),
      playerOutcome: outcome,
      playerModelName: playerEntry?.name,
      playerRank,
      cashBonus,
      repBonus,
      techRepBonus: techRepBonus || undefined,
      regDelta: regDelta || undefined,
    });
  }

  s.funds += totalCash;
  s.reputation += totalRep;
  s.techCommunityRep += totalTechRep;
  if (totalRegDelta !== 0) {
    s.regulatoryRisk = clamp(s.regulatoryRisk + totalRegDelta, 0, 100);
  }

  let summary =
    playerEntries.length === 0
      ? `第 ${targetYear} 年公司暂无发布模型，只能遗憾观礼。`
      : winCount > 0
        ? `斩获 ${winCount} 项年度大奖、${nomCount} 项提名！获得奖金 ${fmtMoney(totalCash)}，声望 +${totalRep}。`
        : nomCount > 0
          ? `获得 ${nomCount} 项年度提名！奖金 ${fmtMoney(totalCash)}，声望 +${totalRep}，明年继续冲击桂冠！`
          : `第 ${targetYear} 年参赛模型暂未进入奖项前茅，继续提升算力与数据吧！`;

  if (s.stock?.listed) {
    const wonBestOverall = awards.some((a) => a.id === "best_overall" && a.playerOutcome === "winner");
    let stockPct = 0;
    let stockTitle = "";
    if (winCount > 0) {
      stockPct = clamp(0.08 + winCount * 0.045 + (wonBestOverall ? 0.06 : 0), 0.08, 0.28);
      stockTitle = `年度大赏斩获 ${winCount} 项大奖，股价飙升`;
    } else if (nomCount > 0) {
      stockPct = clamp(0.03 + nomCount * 0.01, 0.03, 0.07);
      stockTitle = `年度大赏收获 ${nomCount} 项提名，市场温和看多`;
    } else {
      stockPct = playerEntries.length === 0 ? -0.13 : -0.1;
      stockTitle = "年度大赏颗粒无收，股价承压下跌";
    }
    const applied = applyStockShock(s, stockPct, stockTitle, undefined, true);
    const sign = applied >= 0 ? "+" : "";
    summary += ` 股价${applied >= 0 ? "上涨" : "下跌"} ${sign}${(applied * 100).toFixed(1)}%。`;
  }

  return { year: ceremonyYear, themeTitle: theme.title, topRanking, awards, totalCash, totalRep, summary };
}

function stepMidnight(s: GameState): void {
  const day = dayOf(s.totalMinutes);

  // 1. Deliver pending hardware orders
  const remainingOrders = [];
  for (const ord of s.compute.pendingOrders) {
    if (ord.deliverAtMinute <= s.totalMinutes) {
      const hw = getHardware(ord.hwId);
      s.compute.ownedRacks.push({
        id: newId(s, "rk"),
        hwId: hw.id,
        name: hw.name,
        tflops: hw.tflops,
        storageTB: hw.storageTB,
        powerPerDay: hw.power,
      });
      toast(s, `采购的 ${hw.name} 已送达并接入机房`, "good");
      const capDesc = [hw.tflops > 0 ? `+${hw.tflops} TF` : "", `+${hw.storageTB} TB`].filter(Boolean).join(" · ");
      addLog(s, "business", "设备入库", `${hw.name} (${capDesc}) 上线运行`);
    } else {
      remainingOrders.push(ord);
    }
  }
  s.compute.pendingOrders = remainingOrders;

  // 2. Released models daily revenue & decay
  let revA = 0, revB = 0, revC = 0;
  for (const m of s.releasedModels) {
    if (m.status === "retired") {
      m.revenue = { a: 0, b: 0, c: 0 };
      continue;
    }

    const daysOut = Math.max(0, (s.totalMinutes - m.releasedAtMinute) / 1440);
    if (m.releaseStrategy === "open_then_closed" && !m.converted && daysOut >= 30) {
      m.converted = true;
      m.baseRevenue = {
        a: Math.round(m.baseRevenue.a * 1.9),
        b: Math.round(m.baseRevenue.b * 2.2),
        c: Math.round(m.baseRevenue.c * 2.0),
      };
      s.techCommunityRep -= 6;
      addLog(s, "business", `${m.name} 闭源商业化`, "30天窗口期结束，切换为闭源收费，社区略有怨言。");
      if (s.stock?.listed) {
        applyStockShock(s, 0.025, `${m.name} 转闭源商业化，营收预期提升`);
      }
    }

    if (m.suspendedUntil && s.totalMinutes < m.suspendedUntil) {
      m.revenue = { a: 0, b: 0, c: 0 };
      continue;
    }

    const freshness = modelFreshness(daysOut, m.lifeDays);
    m.decay = freshness;
    const ra = Math.round(m.baseRevenue.a * freshness);
    const rb = Math.round(m.baseRevenue.b * freshness);
    const rc = Math.round(m.baseRevenue.c * freshness);
    m.revenue = { a: ra, b: rb, c: rc };
    m.totalEarned += ra + rb + rc;
    revA += ra;
    revB += rb;
    revC += rc;

    if (m.releaseStrategy === "open" && freshness > 0.2) {
      s.dataGB += 2;
    } else if (freshness > 0.2) {
      s.dataGB += 0.8;
    }
  }

  // Convert accumulated user feedback data into an actual dataset every 120 GB (if storage permits)
  if (s.dataGB >= 120) {
    if (freeStorageTB(s) >= 1.0) {
      s.dataGB -= 120;
      s.flags.storageWarned = false;
      const n = s.datasets.filter((d) => d.source === "feedback").length + 1;
      s.datasets.push({
        id: newId(s, "ds"),
        name: `线上用户回流数据 #${n}`,
        source: "feedback",
        sizeTB: 1.0,
        quality: 78,
        diversity: 68,
        bias: 26,
        freshness: 96,
        legalRisk: 6,
        domain: "mixed",
      });
      toast(s, `线上模型沉淀出一批高质量用户反馈数据集 #${n}`, "good");
    } else {
      s.dataGB = 120;
      if (!s.flags.storageWarned) {
        s.flags.storageWarned = true;
        toast(s, "存储空间已满，线上用户反馈数据无法归档，请扩容存储", "bad");
      }
    }
  }

  // 3. Monthly payroll warning (30th) & monthly deduction (1st), daily cloud + power
  const cal = calendarOf(s.totalMinutes);
  const monthKey = `${cal.year}-${cal.month}`;
  if (cal.dayOfMonth === 30) {
    const estPayroll = Math.round(monthlyPayroll(s));
    const nextMonth = (cal.month % 12) + 1;
    toast(
      s,
      `明日 (${nextMonth}月1日) 将扣除员工月薪，预计 ${fmtMoney(estPayroll)}`,
      s.funds < estPayroll ? "bad" : "info",
    );
  }

  let payroll = 0;
  if (cal.dayOfMonth === 1 && monthKey !== s.lastPayrollMonthKey) {
    s.lastPayrollMonthKey = monthKey;
    payroll = Math.round(monthlyPayroll(s));
    addLog(s, "business", `${cal.month}月薪资结算`, `发放本月员工薪资 ${fmtMoney(payroll)}`);
    toast(s, `本月员工薪资已扣除 ${fmtMoney(payroll)}`, payroll > s.funds ? "bad" : "info");
  }

  const cloud = Math.round(dailyCloud(s));
  const power = Math.round(dailyPower(s));
  const net = revA + revB + revC - payroll - cloud - power;
  s.funds += net;
  s.lastDayNet = net;
  s.finance.unshift({ day, revenueA: revA, revenueB: revB, revenueC: revC, payroll, cloud, power, net });
  if (s.finance.length > 30) s.finance.length = 30;

  // 4. Morale drift from work schedule
  const hours = scheduleHours(s);
  const mDelta = dailyMoraleDelta(hours, s.schedule.workWeekends);
  for (const e of [...s.employees]) {
    e.morale = clamp(e.morale + mDelta, 0, 100);
    if (e.morale <= 8 && e.energy < 20 && s.employees.length > 1 && rnd(s) < 0.25) {
      removeEmployee(s, e.id);
      toast(s, `${e.name} 因长期高压离职了`, "bad");
      addLog(s, "team", "员工离职", `${e.name} 无法忍受工作强度选择离开。`, true);
    }
  }

  // 5. Weekly market & candidate refresh
  if (day % 7 === 0) {
    s.candidates = makeCandidatePool(s, 6);
    s.candidatesRefreshDay = day;
    const roll = rnd(s);
    const mult = clamp(0.75 + roll * 0.7, 0.75, 1.45);
    s.compute.marketPriceMultiplier = Number(mult.toFixed(2));
    s.compute.marketQueueDays = mult > 1.15 ? 2 + Math.floor(rnd(s) * 4) : mult < 0.9 ? 0 : 1 + Math.floor(rnd(s) * 2);
    const newsPool = mult > 1.12 ? MARKET_NEWS_UP : mult < 0.92 ? MARKET_NEWS_DOWN : MARKET_NEWS_FLAT;
    s.compute.marketNews = pickOne(s, newsPool);
  }

  // 5.5 Dynamic NPC Rival Model Iteration
  const difficulty = s.difficulty ?? "normal";
  if (!Array.isArray(s.rivalStudios) || s.rivalStudios.length === 0) {
    const eco = createInitialRivalEcosystem(mulberry32(s.rngSeed ^ 0x51f23a), difficulty, day);
    s.rivalStudios = eco.rivalStudios;
    s.npcModels = eco.npcModels;
  }
  const playerBestOverall = s.releasedModels.reduce((mx, m) => Math.max(mx, m.metrics.overall), 0);
  let topNpcScore = s.npcModels.reduce((mx, m) => Math.max(mx, m.overall), 0);
  for (const studio of s.rivalStudios) {
    while (day >= studio.nextReleaseDay) {
      const releaseDay = studio.nextReleaseDay;
      const releaseCal = calendarOf((releaseDay - 1) * 1440);
      const res = generateNpcModelRelease(
        studio,
        releaseDay,
        releaseCal.year,
        difficulty,
        playerBestOverall,
        () => rnd(s),
      );
      s.npcModels.push(res.model);
      studio.iteration += 1;
      studio.lastOverall = res.model.overall;
      studio.nextReleaseDay = releaseDay + res.nextIntervalDays;
      const beatLeader = res.model.overall > topNpcScore;
      if (beatLeader) topNpcScore = res.model.overall;
      addLog(
        s,
        "business",
        `竞品发布：${res.model.name} (${res.model.overall}分)`,
        `${res.model.studio} 推出新一代模型（速度 ${res.model.speed} · 性价比 ${res.model.value}${res.model.highlight ? ` · ${res.model.highlight}` : ""}）`,
        res.isBreakthrough || beatLeader,
      );
      if (res.isBreakthrough || beatLeader) {
        toast(s, `行业快讯：${res.model.studio} 发布 ${res.model.name} (${res.model.overall}分)`, "info");
        if (s.stock?.listed) {
          applyStockShock(
            s,
            beatLeader ? -0.04 : -0.025,
            `竞品 ${res.model.studio} 发布 ${res.model.name}，竞争加剧`,
            undefined,
            true,
          );
        }
      }
    }
  }
  if (s.npcModels.length > 48) {
    s.npcModels = s.npcModels.filter((m) => m.releasedYear >= cal.year - 1).slice(-48);
  }

  // 6. Jan 1 Global AI Model Annual Ranking & Awards (Year >= 2)
  if (cal.month === 1 && cal.dayOfMonth === 1 && cal.year >= 2 && s.lastAwardYear < cal.year) {
    s.lastAwardYear = cal.year;
    const record = evaluateAnnualAwards(s, cal.year);
    s.awardHistory.unshift(record);
    if (s.awardHistory.length > 20) s.awardHistory.length = 20;
    s.pendingAwards = record;
    addLog(s, "milestone", `第${cal.year}年 全球AI模型颁奖典礼`, record.summary, true);
  }

  // 7. Random events (with 3-day cooldown)
  if (!s.pendingEvent && !s.pendingAwards && day - s.eventCooldownDay >= 3 && rnd(s) < 0.28) {
    const ev = rollRandomEvent(s);
    if (ev) s.pendingEvent = ev;
  }

  // 8. Gentle natural decay of regulatory risk if low-risk
  if (s.regulatoryRisk > 0 && rnd(s) < 0.35) {
    s.regulatoryRisk = Math.max(0, s.regulatoryRisk - 0.5);
  }

  // 9. Daily stock market close (when listed at Lv.5)
  stepDailyStockMarket(s);
}

function tickOneInPlace(s: GameState): void {
  if (s.pendingEvent || s.pendingReport || s.pendingAwards) return;
  s.totalMinutes += 1;
  const hour = hourOf(s.totalMinutes);
  const min = minuteOfHour(s.totalMinutes);
  const wd = weekdayOf(s.totalMinutes);

  stepEmployees(s, hour, wd);
  stepProjects(s, hour, wd);

  if (hour === 0 && min === 0) {
    stepMidnight(s);
  }
}

export function tickGameMinute(state: GameState): GameState {
  const s = cloneState(state);
  tickOneInPlace(s);
  return s;
}

export function advanceMinutes(state: GameState, count: number): GameState {
  const s = cloneState(state);
  for (let i = 0; i < count; i++) {
    if (s.pendingEvent || s.pendingReport || s.pendingAwards) break;
    tickOneInPlace(s);
  }
  return s;
}

export function canSkipNight(state: GameState): boolean {
  if (state.pendingEvent || state.pendingReport || state.pendingAwards || state.employees.length === 0) return false;
  const onDuty = isOnDutyHour(state, hourOf(state.totalMinutes), weekdayOf(state.totalMinutes));
  return !onDuty && state.employees.every((e) => e.activity === "offduty");
}

export function skipNight(state: GameState): GameState {
  if (!canSkipNight(state)) return state;
  const s = cloneState(state);
  for (let i = 0; i < 4 * 1440; i++) {
    if (s.pendingEvent || s.pendingReport || s.pendingAwards) break;
    tickOneInPlace(s);
    if (isOnDutyHour(s, hourOf(s.totalMinutes), weekdayOf(s.totalMinutes))) break;
  }
  if (!s.pendingEvent && !s.pendingReport && !s.pendingAwards) {
    toast(s, "已跳过夜晚，开启新的一天", "info");
  }
  return s;
}

// ------------------------------------------------------------------ Player Actions
export function startProject(
  state: GameState,
  opts: {
    blueprintId: string;
    codename: string;
    architecture: Architecture;
    employeeIds: string[];
    datasetIds: string[];
    allocatedTflops: number;
  },
): GameState {
  const s = cloneState(state);
  const bp = getBlueprint(opts.blueprintId);
  const activeCount = s.projects.filter((p) => p.phase !== "benchmarked").length;
  if (activeCount >= maxSlots(s.level)) {
    toast(s, "并行项目槽位已满，请先完成项目或升级公司！", "bad");
    return s;
  }
  if (s.level < bp.unlockLevel) {
    toast(s, `需要公司 Lv.${bp.unlockLevel} 才能开启此项目`, "bad");
    return s;
  }
  if (freeTflops(s) < 20) {
    toast(s, "可用算力不足（需至少 20 TFLOPs），请先扩容或下架旧模型", "bad");
    return s;
  }
  const alloc = clamp(opts.allocatedTflops, 20, freeTflops(s) || 20);
  const team = opts.employeeIds.map((id) => getEmployee(s, id)).filter((e): e is Employee => !!e);
  const datasets = s.datasets.filter((d) => opts.datasetIds.includes(d.id));
  const budget = estimateProjectBudget(bp, team, datasets, alloc, s.difficulty ?? "normal");

  if (s.funds < budget.total) {
    toast(s, `预算不足，需 ${fmtMoney(budget.total)}`, "bad");
    return s;
  }

  s.funds -= budget.total;
  const pid = newId(s, "proj");

  // Reassign selected employees to this project
  for (const empId of opts.employeeIds) {
    const emp = getEmployee(s, empId);
    if (!emp) continue;
    for (const prevP of s.projects) {
      prevP.assignedEmployeeIds = prevP.assignedEmployeeIds.filter((id) => id !== empId);
    }
    emp.assignedProjectId = pid;
  }

  const syn = mergeEffects(activeSynergies(team));
  const ds = dataScoreOf(datasets, bp.focus, bp.minTflops, syn.dataQuality);

  const proj: Project = {
    id: pid,
    track: bp.track,
    blueprintId: bp.id,
    name: bp.name,
    codename: opts.codename.trim() || bp.name.split(" ")[0],
    architecture: opts.architecture,
    focus: bp.focus,
    phase: "data",
    progress: 0,
    dataWork: Math.round(bp.days * 0.38 * 1050),
    trainWork: Math.round(bp.days * 0.62 * 760),
    assignedEmployeeIds: [...opts.employeeIds],
    datasetIds: [...opts.datasetIds],
    allocatedTflops: alloc,
    lossHistory: [],
    sampleOutputs: [],
    incidents: [],
    startedAtMinute: s.totalMinutes,
    qualityAccum: 0,
    dataScore: ds.score,
    safetyAccum: 0,
    overfit: 0,
    cfSum: 0,
    cfN: 0,
    liveStats: { coding: 0, art: 0, agi: 0, knowledge: 0, usability: 0, safety: 0, speed: 0, value: 0 },
    seed: Math.floor(rnd(s) * 0x7fffffff),
  };

  if (ds.legalRisk >= 50) {
    s.regulatoryRisk = clamp(s.regulatoryRisk + 4, 0, 100);
  }

  s.projects.push(proj);
  addLog(s, "milestone", `立项：${proj.codename}`, `启动 ${bp.name}（预算 ${fmtMoney(budget.total)}，算力 ${alloc} TF）`);
  toast(s, `「${proj.codename}」已开始研发`, "good");
  return s;
}

export function assignEmployeeToProject(state: GameState, empId: string, projectId: string | null): GameState {
  const s = cloneState(state);
  const e = getEmployee(s, empId);
  if (!e) return s;
  for (const p of s.projects) {
    p.assignedEmployeeIds = p.assignedEmployeeIds.filter((x) => x !== empId);
  }
  if (projectId) {
    const target = getProject(s, projectId);
    if (target && target.phase !== "benchmarked") {
      target.assignedEmployeeIds.push(empId);
      e.assignedProjectId = projectId;
      e.activityTicksLeft = 0;
      toast(s, `${e.name} 已加入「${target.codename}」`, "info");
      return s;
    }
  }
  e.assignedProjectId = null;
  e.activity = "idle";
  return s;
}

export function triggerEmployeeAction(
  state: GameState,
  empId: string,
  action: "paper" | "conference" | "share" | "slack",
): GameState {
  const s = cloneState(state);
  const e = getEmployee(s, empId);
  if (!e) return s;
  if (action === "conference") {
    if (s.funds < 1500) {
      toast(s, "资金不足 $1,500，无法报销参会差旅费", "bad");
      return s;
    }
    s.funds -= 1500;
  }
  e.activity = action;
  e.activityTicksLeft = action === "conference" ? 240 : action === "paper" ? 180 : 120;
  const label = action === "paper" ? "去读论文" : action === "conference" ? "去参加会议" : action === "share" ? "准备内部分享" : "带薪摸鱼";
  toast(s, `${e.name} 开始「${label}」`, "info");
  return s;
}

export function runProjectBenchmark(state: GameState, projectId: string): GameState {
  const s = cloneState(state);
  const p = getProject(s, projectId);
  if (!p || p.phase !== "eval_ready") return s;
  const result = computeBenchmark(s, p, () => rnd(s));
  p.benchmarkResult = result;
  p.phase = "benchmarked";
  return s;
}

export function publishProjectModel(
  state: GameState,
  projectId: string,
  finalName: string,
  strategy: ReleaseStrategy,
): GameState {
  const s = cloneState(state);
  const p = getProject(s, projectId);
  if (!p || !p.benchmarkResult) return s;

  const bp = getBlueprint(p.blueprintId);
  const req = modelServingRequirements(bp, strategy);
  if (freeTflops(s) < req.servingTflops) {
    toast(s, `上线算力不足：需要空闲 ${req.servingTflops} TF（当前空闲 ${freeTflops(s)} TF），请扩容机房或下架旧模型`, "bad");
    return s;
  }
  if (freeStorageTB(s) < req.storageTB) {
    toast(s, `存储空间不足：需要 ${req.storageTB.toFixed(1)} TB（当前剩余 ${freeStorageTB(s).toFixed(1)} TB）`, "bad");
    return s;
  }

  const team = projectTeam(s, p);
  const syn = mergeEffects(activeSynergies(team));
  const route = ROUTES.find((r) => r.id === s.techRoute);
  const mt = p.benchmarkResult;
  const name = finalName.trim() || p.codename;
  const techScore = techScoreOf(s, mt, strategy, syn.techScore);
  const userScore = userScoreOf(mt, mt.hallucination, syn.usabilityBonus);
  const { headlines, comments } = generateHeadlines(name, mt, strategy, mt.hallucination, p.seed);
  const baseRev = computeRevenue(
    s,
    { metrics: mt, track: p.track, techScore, userScore, hallucinationRate: mt.hallucination, releaseStrategy: strategy },
    { cRevenue: syn.cRevenue },
  );

  let regDelta = 0;
  if (p.track === "hidden") regDelta -= 10;
  if (mt.safety < 45) regDelta += 8;
  else if (mt.safety >= 78) regDelta -= 3;
  if (mt.hallucination >= 32) regDelta += 4;
  regDelta = Math.round(regDelta * (regDelta > 0 ? (route?.mods.regGain ?? 1) : 1));
  s.regulatoryRisk = clamp(s.regulatoryRisk + regDelta, 0, 100);

  // Reputation updates
  const repGain = Math.max(-5, Math.round((mt.overall - 38) * (p.track === "flagship" ? 0.85 : p.track === "hidden" ? 0.65 : 0.4)));
  s.reputation = Math.max(0, s.reputation + repGain);

  let techRepGain = Math.round((techScore - 42) * 0.3);
  if (strategy === "open" || strategy === "academic") techRepGain += Math.round(8 * (1 + syn.ossRep + (route?.mods.techRep ?? 0)));
  if (p.track === "hidden") techRepGain += 6;
  s.techCommunityRep += techRepGain;

  const userRepGain = Math.round((userScore - 45) * 0.25);
  s.userRep = clamp(s.userRep + userRepGain, -30, 100);

  const modelId = newId(s, "mdl");
  const model: ReleasedModel = {
    id: modelId,
    name,
    track: p.track,
    architecture: p.architecture,
    focus: p.focus,
    releaseStrategy: strategy,
    releasedAtMinute: s.totalMinutes,
    status: "active",
    servingTflops: req.servingTflops,
    storageTB: req.storageTB,
    metrics: mt,
    tier: mt.tier,
    techScore,
    userScore,
    hallucinationRate: mt.hallucination,
    regulatoryImpact: regDelta,
    headlines,
    userComments: comments,
    revenue: { ...baseRev },
    baseRevenue: { ...baseRev },
    lifeDays: TRACK_LIFE[p.track],
    totalEarned: 0,
    decay: 1,
  };

  s.releasedModels.unshift(model);
  s.projects = s.projects.filter((x) => x.id !== projectId);
  for (const e of s.employees) {
    if (e.assignedProjectId === projectId) {
      e.assignedProjectId = null;
      e.activity = "idle";
      grantXp(s, e, p.track === "flagship" ? 260 : 150);
    }
  }

  // Open-source or high-tier releases unlock fresh community feedback data if storage allows
  if (strategy === "open") {
    if (freeStorageTB(s) >= 1.5) {
      s.datasets.push({
        id: newId(s, "ds"),
        name: `${name} 开源社区反馈`,
        source: "feedback",
        sizeTB: 1.5,
        quality: clamp(68 + Math.round(mt.overall * 0.18), 65, 92),
        diversity: 74,
        bias: 22,
        freshness: 98,
        legalRisk: 4,
        domain: p.focus === "safety" ? "safety" : "mixed",
      });
    } else {
      toast(s, "存储空间已满，无法接收开源社区反馈数据集", "bad");
    }
  }

  if (s.stock?.listed) {
    const isFlagship = p.track === "flagship";
    let stockPct = 0;
    if (mt.tier === "S+") stockPct = isFlagship ? 0.22 : 0.18;
    else if (mt.tier === "S") stockPct = isFlagship ? 0.15 : 0.12;
    else if (mt.tier === "A") stockPct = isFlagship ? 0.08 : 0.06;
    else if (mt.tier === "B") stockPct = isFlagship ? -0.015 : 0.015;
    else if (mt.tier === "C") stockPct = isFlagship ? -0.09 : -0.06;
    else stockPct = isFlagship ? -0.16 : -0.12;

    if (mt.hallucination >= 30) stockPct -= 0.03;
    if (strategy === "closed" && (mt.tier === "S+" || mt.tier === "S" || mt.tier === "A")) stockPct += 0.02;
    if (strategy === "open" && (mt.tier === "S+" || mt.tier === "S")) stockPct += 0.01;

    applyStockShock(s, stockPct, `发布新品「${name}」（${mt.tier}级 · ${mt.overall}分）`);
  }

  s.pendingReport = { modelId };
  addLog(
    s,
    mt.tier === "D" ? "disaster" : "release",
    `发布：${name} (${mt.tier}级 · ${mt.overall}分)`,
    `策略：${strategy}，首日预估收入 ${fmtMoney(baseRev.a + baseRev.b + baseRev.c)}/天（占用 ${req.servingTflops} TF · ${req.storageTB} TB）`,
    mt.tier === "S" || mt.tier === "S+",
  );
  return s;
}

export function retireModel(state: GameState, modelId: string): GameState {
  const s = cloneState(state);
  const m = s.releasedModels.find((x) => x.id === modelId);
  if (!m || m.status === "retired") return s;
  const dailyRev = m.revenue.a + m.revenue.b + m.revenue.c;
  m.status = "retired";
  m.retiredAtMinute = s.totalMinutes;
  m.revenue = { a: 0, b: 0, c: 0 };
  addLog(s, "business", `下架模型：${m.name}`, `释放部署算力 ${m.servingTflops} TFLOPs 与 ${m.storageTB} TB 存储空间`);
  toast(s, `已下架「${m.name}」，释放 ${m.servingTflops} TF 算力与 ${m.storageTB} TB 存储`, "good");
  if (s.stock?.listed) {
    let pct = -0.025;
    let title = `下架产品「${m.name}」，市场关注后续接棒`;
    if (m.decay > 0.45 && dailyRev > 2000) {
      pct = m.track === "flagship" ? -0.08 : -0.05;
      title = `下架主力模型「${m.name}」，营收预期承压`;
    } else if (m.decay <= 0.25) {
      pct = 0.015;
      title = `淘汰老旧模型「${m.name}」，释放算力提振效率`;
    }
    applyStockShock(s, pct, title);
  }
  return s;
}

export function scrapProject(state: GameState, projectId: string): GameState {
  const s = cloneState(state);
  const p = getProject(s, projectId);
  if (!p) return s;
  s.projects = s.projects.filter((x) => x.id !== projectId);
  for (const e of s.employees) {
    if (e.assignedProjectId === projectId) {
      e.assignedProjectId = null;
      e.activity = "idle";
      grantXp(s, e, 80);
    }
  }
  addLog(s, "milestone", `终止项目：${p.codename}`, "及时止损，团队积累了经验教训。");
  toast(s, `已放弃「${p.codename}」，团队与算力已释放`, "info");
  return s;
}

export function hireEmployee(state: GameState, candidateId: string): GameState {
  const s = cloneState(state);
  if (s.employees.length >= maxTeam(s.level)) {
    toast(s, `公司人数已达上限 (${maxTeam(s.level)}人)，请先升级公司规模！`, "bad");
    return s;
  }
  const cand = s.candidates.find((c) => c.id === candidateId);
  if (!cand) return s;
  const signBonus = Math.round(cand.salaryMonthly * 0.5);
  if (s.funds < signBonus) {
    toast(s, `资金不足签约费 ${fmtMoney(signBonus)}`, "bad");
    return s;
  }
  s.funds -= signBonus;
  s.candidates = s.candidates.filter((c) => c.id !== candidateId);
  cand.id = newId(s, "emp");
  cand.hiredAtMinute = s.totalMinutes;
  s.employees.push(cand);
  addLog(s, "team", `入职：${cand.name}`, `签约费 ${fmtMoney(signBonus)}，月薪 ${fmtMoney(cand.salaryMonthly)}`);
  toast(s, `欢迎新同学 ${cand.name} 加入团队`, "good");
  return s;
}

export function fireEmployee(state: GameState, empId: string): GameState {
  const s = cloneState(state);
  if (s.employees.length <= 1) {
    toast(s, "公司至少得留一名核心成员！", "bad");
    return s;
  }
  const e = getEmployee(s, empId);
  if (!e) return s;
  removeEmployee(s, empId);
  addLog(s, "team", `解约：${e.name}`, "挥泪告别。");
  toast(s, `${e.name} 已离职`, "info");
  return s;
}

export function buyHardware(state: GameState, hwId: string): GameState {
  const s = cloneState(state);
  const hw = getHardware(hwId);
  if (hw.kind !== "own" && hw.kind !== "storage") return s;
  if (s.level < hw.unlockLevel) {
    toast(s, `需公司 Lv.${hw.unlockLevel} 才可采购此设备`, "bad");
    return s;
  }
  const mult = hw.kind === "storage" ? 1 : s.compute.marketPriceMultiplier;
  const price = Math.round(hw.price * mult);
  if (s.funds < price) {
    toast(s, `资金不足，当前价格 ${fmtMoney(price)}`, "bad");
    return s;
  }
  s.funds -= price;
  const queueDays = hw.kind === "storage" ? 0 : s.compute.marketQueueDays;
  if (queueDays <= 0) {
    s.compute.ownedRacks.push({
      id: newId(s, "rk"),
      hwId: hw.id,
      name: hw.name,
      tflops: hw.tflops,
      storageTB: hw.storageTB,
      powerPerDay: hw.power,
    });
    const capText = [hw.tflops > 0 ? `+${hw.tflops} TF` : "", `+${hw.storageTB} TB`].filter(Boolean).join(" · ");
    toast(s, `${hw.name} (${capText}) 现货已装入机房`, "good");
    addLog(s, "business", "机房扩容", `采购 ${hw.name} (${capText})`);
  } else {
    s.compute.pendingOrders.push({
      id: newId(s, "ord"),
      hwId: hw.id,
      name: hw.name,
      price,
      deliverAtMinute: s.totalMinutes + queueDays * 1440,
    });
    toast(s, `已下单 ${hw.name}（${fmtMoney(price)}），预计 ${queueDays} 天交付`, "info");
  }
  return s;
}

export function rentCloud(state: GameState, hwId: string): GameState {
  const s = cloneState(state);
  const hw = getHardware(hwId);
  if (hw.kind !== "cloud") return s;
  if (s.level < hw.unlockLevel) {
    toast(s, `需公司 Lv.${hw.unlockLevel} 解锁此云算力`, "bad");
    return s;
  }
  const diffCostMult = DIFFICULTY_INFO[s.difficulty ?? "normal"].costMult;
  const rate = Math.round(hw.price * (0.5 + 0.5 * s.compute.marketPriceMultiplier) * diffCostMult);
  s.compute.cloudRentals.push({
    id: newId(s, "cld"),
    hwId: hw.id,
    name: hw.name,
    tflops: hw.tflops,
    storageTB: hw.storageTB,
    ratePerDay: rate,
  });
  toast(s, `已租用 ${hw.name} (+${hw.tflops} TF · +${hw.storageTB} TB, ${fmtMoney(rate)}/天)`, "good");
  return s;
}

export function cancelCloud(state: GameState, rentalId: string): GameState {
  const s = cloneState(state);
  const target = s.compute.cloudRentals.find((c) => c.id === rentalId);
  if (!target) return s;
  if (totalTflops(s) - target.tflops < usedTflops(s)) {
    toast(s, "退订后可用算力将低于当前在研与在线模型占用，请先完成项目或下架旧模型", "bad");
    return s;
  }
  if (totalStorageTB(s) - target.storageTB < usedStorageTB(s)) {
    toast(s, "退订后存储空间不足以容纳现有数据与模型，请先清理数据集或扩容", "bad");
    return s;
  }
  s.compute.cloudRentals = s.compute.cloudRentals.filter((c) => c.id !== rentalId);
  toast(s, "已退订云节点", "info");
  return s;
}

export function acquireDataset(state: GameState, offerId: string): GameState {
  const s = cloneState(state);
  const offer = DATASET_OFFERS.find((d) => d.offerId === offerId);
  if (!offer) return s;
  if (s.level < offer.unlockLevel) {
    toast(s, `需公司 Lv.${offer.unlockLevel} 解锁`, "bad");
    return s;
  }
  if (!offer.repeatable && s.datasets.some((d) => d.name === offer.name)) {
    toast(s, "你已经拥有该数据集了", "info");
    return s;
  }
  if (freeStorageTB(s) < offer.sizeTB) {
    toast(s, `机房存储空间不足！需要 ${offer.sizeTB} TB（当前剩余 ${freeStorageTB(s).toFixed(1)} TB），请前往算力机房扩容存储`, "bad");
    return s;
  }
  if (s.funds < offer.price) {
    toast(s, `资金不足 ${fmtMoney(offer.price)}`, "bad");
    return s;
  }
  s.funds -= offer.price;
  s.flags.storageWarned = false;
  const suffix = offer.repeatable ? ` #${s.datasets.filter((d) => d.name.startsWith(offer.name)).length + 1}` : "";
  s.datasets.push({
    id: newId(s, "ds"),
    name: offer.name + suffix,
    source: offer.source,
    sizeTB: offer.sizeTB,
    quality: offer.quality,
    diversity: offer.diversity,
    bias: offer.bias,
    freshness: offer.freshness,
    legalRisk: offer.legalRisk,
    domain: offer.domain,
  });
  toast(s, `已入库数据集「${offer.name + suffix}」`, "good");
  return s;
}

export function deleteDataset(state: GameState, datasetId: string): GameState {
  const s = cloneState(state);
  if (s.datasets.length <= 1) {
    toast(s, "至少需保留一份基础数据集！", "bad");
    return s;
  }
  if (s.projects.some((p) => p.datasetIds.includes(datasetId))) {
    toast(s, "该数据集正在被研发中的项目使用，无法清理", "bad");
    return s;
  }
  const target = s.datasets.find((d) => d.id === datasetId);
  if (!target) return s;
  s.datasets = s.datasets.filter((d) => d.id !== datasetId);
  s.flags.storageWarned = false;
  toast(s, `已清理「${target.name}」，释放 ${target.sizeTB} TB 存储`, "info");
  return s;
}

export function upgradeCompany(state: GameState): GameState {
  const s = cloneState(state);
  const next = LEVELS.find((l) => l.level === s.level + 1);
  if (!next) return s;
  if (s.reputation < next.repReq) {
    toast(s, `需要声望达到 ${next.repReq}`, "bad");
    return s;
  }
  if (s.funds < next.cost) {
    toast(s, `需要升级资金 ${fmtMoney(next.cost)}`, "bad");
    return s;
  }
  s.funds -= next.cost;
  s.level = next.level;
  addLog(s, "milestone", `公司晋升：${next.name} (Lv.${next.level})`, `解锁：${next.unlocks}`, true);
  toast(s, `恭喜晋升为「${next.name}」`, "good");
  if (s.level === 5 && !s.stock?.listed) {
    listCompanyStock(s);
  }
  return s;
}

export function selectTechRoute(state: GameState, route: TechRoute): GameState {
  const s = cloneState(state);
  if (s.level < 2) {
    toast(s, "公司达到 Lv.2 后才能确定技术路线", "bad");
    return s;
  }
  s.techRoute = route;
  const def = ROUTES.find((r) => r.id === route)!;
  addLog(s, "milestone", `确立技术路线：${def.name}`, def.desc, true);
  toast(s, `公司确立技术路线：${def.name}`, "good");
  return s;
}

export function acceptFunding(state: GameState): GameState {
  const s = cloneState(state);
  const round = FUNDING[s.fundingRound];
  if (!round) return s;
  if (s.reputation < round.repReq) {
    toast(s, `融资需要声望 ${round.repReq}`, "bad");
    return s;
  }
  const scaledAmount = Math.round((round.amount * DIFFICULTY_INFO[s.difficulty ?? "normal"].fundingMult) / 10_000) * 10_000;
  s.funds += scaledAmount;
  s.fundingRound += 1;
  addLog(s, "business", `完成 ${round.name} 融资`, `获得 ${fmtMoney(scaledAmount)} 投资！`, true);
  toast(s, `恭喜完成 ${round.name}，到账 ${fmtMoney(scaledAmount)}`, "good");
  return s;
}

export function updateSchedule(state: GameState, schedule: { startHour: number; endHour: number; workWeekends: boolean }): GameState {
  const s = cloneState(state);
  const start = clamp(Math.round(schedule.startHour), 0, 23);
  const end = clamp(Math.round(schedule.endHour), start === 0 ? 1 : start + 1, 24);
  s.schedule = { startHour: start, endHour: end, workWeekends: schedule.workWeekends };
  return s;
}

export function setSpeed(state: GameState, speed: number): GameState {
  const s = cloneState(state);
  s.speed = speed;
  return s;
}

export function toggleNightFastForward(state: GameState): GameState {
  const s = cloneState(state);
  s.nightFastForward = !s.nightFastForward;
  return s;
}

export function handleEventChoice(state: GameState, choiceId: string): GameState {
  const s = cloneState(state);
  resolveEvent(s, choiceId);
  return s;
}

export function dismissReport(state: GameState): GameState {
  const s = cloneState(state);
  s.pendingReport = null;
  return s;
}

export function dismissAwards(state: GameState): GameState {
  const s = cloneState(state);
  s.pendingAwards = null;
  return s;
}

export function buyStock(state: GameState, shares: number): GameState {
  const s = cloneState(state);
  if (s.level < 5 || !s.stock?.listed) {
    toast(s, "需公司达到 Lv.5 解锁上市股票系统后才可交易", "bad");
    return s;
  }
  const qty = Math.floor(shares);
  if (!Number.isFinite(qty) || qty < 1) {
    toast(s, "买入股数需为正整数", "bad");
    return s;
  }
  const available = Math.max(0, s.stock.totalShares - s.stock.ownedShares);
  if (qty > available) {
    toast(s, `超出可流通股数上限（剩余可买 ${available.toLocaleString("en-US")} 股）`, "bad");
    return s;
  }
  const gross = round2(qty * s.stock.price);
  const fee = Math.max(1, Math.round(gross * STOCK_FEE_RATE));
  const totalCost = round2(gross + fee);
  if (s.funds < totalCost) {
    toast(s, `资金不足，需 ${fmtMoney(totalCost)}（含手续费 ${fmtMoney(fee)}）`, "bad");
    return s;
  }
  const prevShares = s.stock.ownedShares;
  const newShares = prevShares + qty;
  const totalBook = prevShares * s.stock.avgBuyPrice + gross + fee;
  s.stock.avgBuyPrice = round2(totalBook / newShares);
  s.stock.ownedShares = newShares;
  s.funds = round2(s.funds - totalCost);
  addLog(s, "business", `买入股票 ${qty} 股`, `成交价 $${s.stock.price.toFixed(2)}，支出 ${fmtMoney(totalCost)}（含手续费 ${fmtMoney(fee)}）`);
  toast(s, `成功买入 ${qty.toLocaleString("en-US")} 股 $${s.stock.ticker}，成交价 $${s.stock.price.toFixed(2)}`, "good");
  return s;
}

export function sellStock(state: GameState, shares: number): GameState {
  const s = cloneState(state);
  if (s.level < 5 || !s.stock?.listed) {
    toast(s, "需公司达到 Lv.5 解锁上市股票系统后才可交易", "bad");
    return s;
  }
  if (s.stock.ownedShares <= 0) {
    toast(s, "当前未持有任何股票", "bad");
    return s;
  }
  const qty = Math.min(s.stock.ownedShares, Math.floor(shares));
  if (!Number.isFinite(qty) || qty < 1) {
    toast(s, "卖出股数需为正整数", "bad");
    return s;
  }
  const gross = round2(qty * s.stock.price);
  const fee = Math.max(1, Math.round(gross * STOCK_FEE_RATE));
  const proceeds = round2(gross - fee);
  const pnl = round2((s.stock.price - s.stock.avgBuyPrice) * qty - fee);

  s.funds = round2(s.funds + proceeds);
  s.stock.ownedShares -= qty;
  if (s.stock.ownedShares <= 0) {
    s.stock.ownedShares = 0;
    s.stock.avgBuyPrice = 0;
  }
  s.stock.realizedPnl = round2(s.stock.realizedPnl + pnl);
  const pnlLabel = `${pnl >= 0 ? "+" : ""}${fmtMoney(pnl)}`;
  addLog(s, "business", `卖出股票 ${qty} 股`, `成交价 $${s.stock.price.toFixed(2)}，回笼 ${fmtMoney(proceeds)}，盈亏 ${pnlLabel}`);
  toast(s, `卖出 ${qty.toLocaleString("en-US")} 股 $${s.stock.ticker}，实现盈亏 ${pnlLabel}`, pnl >= 0 ? "good" : "bad");
  return s;
}

export function dismissToast(state: GameState, id: string): GameState {
  if (!state.toasts.some((t) => t.id === id)) return state;
  return { ...state, toasts: state.toasts.filter((t) => t.id !== id) };
}

export function dismissToasts(state: GameState, ids: string[]): GameState {
  if (ids.length === 0) return state;
  const set = new Set(ids);
  if (!state.toasts.some((t) => set.has(t.id))) return state;
  return { ...state, toasts: state.toasts.filter((t) => !set.has(t.id)) };
}

export function refreshCandidatesNow(state: GameState): GameState {
  const s = cloneState(state);
  if (s.funds < 1000) {
    toast(s, "猎头刷新需要 $1,000", "bad");
    return s;
  }
  s.funds -= 1000;
  s.candidates = makeCandidatePool(s, 6);
  toast(s, "猎头送来一批新简历", "info");
  return s;
}
