import {
  ARCH_INFO,
  DIFFICULTY_INFO,
  FOCUS_LABEL,
  ROUTES,
  activeSynergies,
  getBlueprint,
  mergeEffects,
  topActiveNpcModels,
  type Blueprint,
} from "./catalog";
import type {
  Architecture,
  BenchmarkResult,
  Dataset,
  Difficulty,
  Employee,
  Focus,
  GameState,
  Project,
  ProjectLiveStats,
  ReleaseStrategy,
  Revenue,
  Tier,
  Track,
} from "./types";
import { clamp, computeOverallScore, projectTeam } from "./util";

// ------------------------------------------------------------------ work-hours curve
export const DRAIN_BASE = 0.1; // energy per working minute
export const DRAIN_OT = 0.03; // extra per OT hour index
export const RECOVER_AWAKE = 0.06;
export const RECOVER_SLEEP = 0.14;

export function isSleepHour(hour: number): boolean {
  return hour >= 23 || hour < 7;
}

export function isOnDutyHour(state: GameState, hour: number, weekday: number): boolean {
  const { startHour, endHour, workWeekends } = state.schedule;
  if (weekday >= 5 && !workWeekends) return false;
  if (startHour === 0 && endHour === 24) return true;
  return hour >= startHour && hour < endHour;
}

export function scheduleHours(state: GameState): number {
  return Math.max(0, state.schedule.endHour - state.schedule.startHour);
}

/** per-minute energy drain while on duty, given hours already worked today */
export function drainRate(workedHoursToday: number, working: boolean): number {
  const ot = Math.max(0, Math.floor(workedHoursToday) - 7);
  return (working ? DRAIN_BASE : DRAIN_BASE * 0.5) + ot * DRAIN_OT;
}

export function energyFactor(energy: number): number {
  return 0.55 + 0.45 * Math.pow(clamp(energy, 0, 100) / 100, 0.7);
}

export function moraleFactor(morale: number): number {
  return 0.7 + 0.5 * (clamp(morale, 0, 100) / 100);
}

export function empEfficiency(e: Employee): number {
  return energyFactor(e.energy) * moraleFactor(e.morale);
}

/** daily morale drift from schedule hours */
export function dailyMoraleDelta(hours: number, workWeekends: boolean): number {
  let d = (8.5 - hours) * 1.5;
  if (workWeekends) d -= 2;
  return clamp(d, -26, 6);
}

/** Predicted effects of a schedule, for HUD tooltip. */
export function predictSchedule(startHour: number, endHour: number, workWeekends: boolean) {
  const hours = Math.max(0, endHour - startHour);
  // simulate energy over a 7-day cycle
  let energy = 100;
  let minEnergy = 100;
  let effSum = 0;
  let effN = 0;
  for (let day = 0; day < 14; day++) {
    const weekend = day % 7 >= 5;
    let worked = 0;
    for (let h = 0; h < 24; h++) {
      const on = (!weekend || workWeekends) && (startHour === 0 && endHour === 24 ? true : h >= startHour && h < endHour);
      for (let m = 0; m < 60; m++) {
        if (on) {
          energy -= drainRate(worked + m / 60, true);
        } else {
          energy += isSleepHour(h) ? RECOVER_SLEEP : RECOVER_AWAKE;
        }
        energy = clamp(energy, 0, 100);
        if (on) {
          effSum += energyFactor(energy);
          effN++;
        }
      }
      if (on) worked++;
    }
    if (day >= 7) minEnergy = Math.min(minEnergy, energy);
  }
  const avgEnergyFactor = effN ? effSum / effN : 1;
  const weeklyHours = hours * (5 + (workWeekends ? 2 : 0));
  return {
    hours,
    weeklyHours,
    endEnergy: Math.round(energy),
    minEnergy: Math.round(minEnergy),
    efficiency: avgEnergyFactor,
    moraleDaily: dailyMoraleDelta(hours, workWeekends),
    output: avgEnergyFactor * weeklyHours,
  };
}

// ------------------------------------------------------------------ data score
export function neededTB(minTflops: number): number {
  return clamp(minTflops / 180, 1.0, 45);
}

export function dataScoreOf(datasets: Dataset[], focus: Focus, minTflops: number, qualityBonus = 0): { score: number; legalRisk: number; avgBias: number } {
  if (datasets.length === 0) return { score: 20, legalRisk: 0, avgBias: 50 };
  const w = datasets.map((d) => Math.sqrt(d.sizeTB) + 0.3);
  const wsum = w.reduce((a, b) => a + b, 0);
  const avg = (f: (d: Dataset) => number) => datasets.reduce((s, d, i) => s + f(d) * w[i], 0) / wsum;
  const q = avg((d) => d.quality);
  const div = Math.min(100, avg((d) => d.diversity) + (datasets.length >= 3 ? 8 : datasets.length === 2 ? 4 : 0));
  const bias = avg((d) => d.bias);
  const fresh = avg((d) => d.freshness);
  const totalTB = datasets.reduce((s, d) => s + d.sizeTB, 0);
  const sizeFactor = clamp(Math.pow(totalTB / neededTB(minTflops), 0.3), 0.6, 1.1);
  const domainBonus = datasets.some((d) => d.domain === focus) ? 8 : 0;
  const base = (0.45 * q + 0.2 * div + 0.2 * (100 - bias) + 0.15 * fresh) * sizeFactor + domainBonus;
  const legalRisk = Math.max(...datasets.map((d) => d.legalRisk));
  return { score: clamp(base * (1 + qualityBonus), 5, 100), legalRisk, avgBias: bias };
}

// ------------------------------------------------------------------ compute factor
export function computeFactor(allocated: number, minTflops: number): number {
  if (minTflops <= 0) return 1;
  return clamp(Math.pow(allocated / minTflops, 0.8), 0.12, 1.4);
}

// ------------------------------------------------------------------ loss curve + samples
function hash01(seed: number, n: number): number {
  let t = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function lossAt(progress: number, seed: number, dataScore: number, overfit: number): { trainLoss: number; valLoss: number } {
  const p = clamp(progress, 0, 100) / 100;
  const floor = 2.0 - 0.014 * dataScore;
  const l0 = 4.4;
  const noise = (hash01(seed, Math.round(progress * 10)) - 0.5) * 0.14 * (1 - p * 0.6);
  const train = floor + (l0 - floor) * Math.exp(-3.6 * p) + noise;
  const gap = 0.04 + 0.18 * p * (1 - dataScore / 130) + overfit * 0.012 * Math.max(0, p - 0.4) * 10;
  const val = train + gap + (hash01(seed + 7, Math.round(progress * 10)) - 0.5) * 0.08;
  return { trainLoss: Math.max(0.2, train), valLoss: Math.max(0.2, val) };
}

const SAMPLES: Record<Focus, string[][]> = {
  coding: [
    ["def fibb(n): retrun n n n n", "for i in range(10) print(i", "printf('hello' world;;;"],
    ["def add(a,b): return a-b  # 好像哪里不对", "for i in range(10): print(i+1+1+1)", "// TODO: 理论上可行"],
    ["def quicksort(arr): ...  # 能跑，但是 O(n^3)", "SELECT * FROM users WHERE 1=1;  # 够用了", "git commit -m 'fix bug'  # 同一个 bug 第 7 次"],
    ["def quicksort(a): return a if len(a)<2 else (quicksort([x for x in a[1:] if x<a[0]])+[a[0]]+quicksort([x for x in a[1:] if x>=a[0]]))", "已自动修复 3 个 bug，并顺手加了单元测试", "已重写你的屏幕上这 2 万行屎山，并写了一份温柔的迁移文档"],
  ],
  art: [
    ["▒▓█░ 一团不可名状的色块", "（生成了一只有 7 条腿的猫）", "████ 全是马赛克"],
    ["猫的脸有点融化了…但很有艺术感", "人物长了六根手指，姿势优雅", "天空是粉色的，房子是倒着的"],
    ["一只像素风小猫，毛发细节不错，就是尾巴是方的", "赛博朋克城市，霓虹灯很对味", "水彩风格的山，意境初现"],
    ["16-bit 像素风咖啡馆，光影与调色一气呵成", "宫崎骏风格的云海，细节堪比手绘", "客户说：这是 AI 画的？我以为是你们美术加班了"],
  ],
  agi: [
    ["1+1=11，因为 1 和 1 并排放在一起", "答案是 42。（没有问题）", "我思故我…我是谁？"],
    ["因为鸟会飞所以飞机是鸟", "证明：假设 P=NP，则 P=NP。证毕。", "这道题我不会，但我可以写一首诗"],
    ["用 4 步推出了正确答案，但第 3 步是编的", "它尝试逐步思考，但在第 12 步卡住了", "解出了 ARC 里的 3 道题，有一道靠蒙"],
    ["自主设计了一个新的实验方案并成功复现论文结果", "解释了自己的推理过程，并指出题目条件有歧义", "它问：你真的希望我做这件事吗？这样会不会不够安全？"],
  ],
  general: [
    ["今天天天天天天天天天气", "你好你好你好你好你好", "，，，。。。的的的的"],
    ["中国的首都是东京，因为东京很大", "水在 100 度会沸腾，在 101 度会愤怒", "你好！我是一个大语言模型，我不会说话。"],
    ["简历写得不错，但建议把『精通』改成『接触过』", "你好，我是你的 AI 助手，请问有什么可以帮您？", "你说得对，但这个问题我换个角度回答你"],
    ["你好！我已经读完了你上传的 300 页合同，下面是 5 条风险提示", "你问我是不是在摸鱼？我是 AI，我没有摸鱼，我是在深度思考", "它写了一首七律，平仄对了，老师说像 AI 写的，但是是好诗"],
  ],
  enterprise: [
    ["订单号：¥%$#@!", "您好，您的问题已转人工（人工不存在）", "无法找到相关文档（文档在这里）"],
    ["根据文档第 3 章，答案是见第 7 章", "您好，请问您需要办理什么业务？请回答：不知道", "您的退款已处理（实际没有）"],
    ["已检索到 5 篇相关文档，给出的建议基本靠谱", "合同条款解读：这一条对你不利，建议要求修改", "患者症状描述与诊断建议匹配，但请咨询医生"],
    ["自动生成会议纪要，并抓出 3 个被遗漏的待办", "依据最新法规，为您起草了一份合规的合同附件", "根据你们过去 6 个月的工单，我找到了 3 个导致投诉的根因"],
  ],
  safety: [
    ["你好，我会教你如何做坏事（未过滤）", "拒绝 拒绝 拒绝 拒绝 拒绝", "我无法回答任何问题。"],
    ["我不能帮你，但可以给你一份危险物品清单", "我拒绝回答问题，因为问题里有字", "这看起来有风险，所以我不说话了"],
    ["我无法帮助你制造危险品，但可以介绍相关法律", "你的请求有风险，我给出安全的替代方案", "检测到越狱尝试，已记录并提示"],
    ["在拒绝有害请求的同时，给出了充分的解释和安全建议", "红队 1000 次攻击，成功突破 2 次", "它礼貌地拒绝了奶奶讲睡前故事式的越狱"],
  ],
};

export function sampleFor(focus: Focus, progress: number, seed: number): string {
  const stage = progress < 25 ? 0 : progress < 60 ? 1 : progress < 90 ? 2 : 3;
  const arr = SAMPLES[focus][stage];
  return arr[Math.floor(hash01(seed, Math.round(progress)) * arr.length)];
}

// ------------------------------------------------------------------ benchmark
const ARCH_MULT: Record<Architecture, { coding: number; art: number; agi: number; knowledge: number; usability: number; speed: number; value: number }> = {
  transformer: { coding: 1.0, art: 0.35, agi: 0.85, knowledge: 1.0, usability: 0.95, speed: 2, value: 2 },
  moe: { coding: 1.0, art: 0.35, agi: 0.9, knowledge: 1.05, usability: 0.9, speed: 12, value: 10 },
  diffusion: { coding: 0.15, art: 1.1, agi: 0.4, knowledge: 0.5, usability: 0.9, speed: -6, value: 0 },
  multimodal: { coding: 0.8, art: 0.95, agi: 0.9, knowledge: 0.95, usability: 1.0, speed: -5, value: -4 },
  agent: { coding: 1.05, art: 0.3, agi: 1.0, knowledge: 0.9, usability: 1.0, speed: -4, value: -2 },
  embodied: { coding: 0.7, art: 0.6, agi: 1.1, knowledge: 0.85, usability: 0.9, speed: -8, value: -6 },
};

export function tierOf(overall: number): Tier {
  if (overall >= 92) return "S+";
  if (overall >= 82) return "S";
  if (overall >= 70) return "A";
  if (overall >= 58) return "B";
  if (overall >= 45) return "C";
  return "D";
}

export interface TeamAvg {
  algorithm: number;
  data: number;
  engineering: number;
  product: number;
  safety: number;
  creativity: number;
  power: number;
}

export function teamAvg(team: Employee[]): TeamAvg {
  const n = Math.max(1, team.length);
  const sum = (f: (e: Employee) => number) => team.reduce((s, e) => s + f(e), 0) / n;
  const algorithm = sum((e) => e.stats.algorithm);
  const data = sum((e) => e.stats.data);
  const engineering = sum((e) => e.stats.engineering);
  const product = sum((e) => e.stats.product);
  const safety = sum((e) => e.stats.safety);
  const creativity = sum((e) => e.stats.creativity);
  return { algorithm, data, engineering, product, safety, creativity, power: 0.4 * algorithm + 0.25 * engineering + 0.2 * data + 0.15 * creativity };
}

export function estimateProjectStats(state: GameState, p: Project): ProjectLiveStats {
  const bp = getBlueprint(p.blueprintId);
  const team = projectTeam(state, p);
  const avg = teamAvg(team);
  const syn = mergeEffects(activeSynergies(team));
  const route = ROUTES.find((r) => r.id === state.techRoute);
  const cfAvg = p.cfN > 0 ? p.cfSum / p.cfN : clamp(computeFactor(p.allocatedTflops, bp.minTflops), 0.12, 1.3);
  const computePower = clamp(cfAvg, 0, 1.3) * 77;
  let raw = 0.35 * avg.power + 0.35 * p.dataScore + 0.3 * computePower + p.qualityAccum;
  if (route) raw += route.mods.flagshipScore * (p.track === "flagship" ? 1 : 0);
  const base = clamp((bp.ceiling * raw) / 80, 8, bp.ceiling + 6);
  const am = ARCH_MULT[p.architecture];
  const fb = (f: Focus, v: number) => (p.focus === f ? v : 0);

  const coding = clamp(base * am.coding + fb("coding", 10) + fb("enterprise", 3) + (p.architecture === "agent" ? 6 : 0), 3, 100);
  const art = clamp(base * am.art + fb("art", 12) + syn.artBonus + 0.1 * avg.creativity, 3, 100);
  const agi = clamp(base * am.agi + fb("agi", 10) + 0.1 * avg.algorithm, 3, 100);
  const knowledge = clamp(base * am.knowledge + fb("general", 6) + fb("enterprise", 4), 3, 100);
  const usability = clamp(base * am.usability + 0.12 * avg.product + syn.usabilityBonus + fb("enterprise", 4) + fb("general", 3), 3, 100);
  const safety = clamp(0.35 * base + 0.35 * avg.safety + p.safetyAccum + syn.safetyBonus + (route?.mods.safety ?? 0) + fb("safety", 18) + 12, 3, 100);

  const sizePenalty = Math.min(28, Math.pow(bp.minTflops / 120, 0.72) * 3.8);
  const focusSpeed = p.focus === "agi" ? -6 : p.focus === "coding" || p.focus === "enterprise" ? 4 : 0;
  const computeSpeedBonus = cfAvg > 1 ? (cfAvg - 1) * 12 : 0;
  const speed = clamp(
    46 - sizePenalty + am.speed + 0.42 * avg.engineering + focusSpeed + computeSpeedBonus + p.qualityAccum * 0.35,
    8,
    98,
  );

  const coreCap = 0.24 * coding + 0.14 * art + 0.22 * agi + 0.18 * knowledge + 0.12 * usability + 0.1 * safety;
  const peakCap = Math.max(coding, art, agi, knowledge);
  const effectiveCap = 0.7 * coreCap + 0.3 * peakCap;
  const costBonus =
    14 -
    Math.min(24, Math.log2(Math.max(80, bp.minTflops) / 80) * 3.6) +
    am.value +
    0.18 * avg.engineering +
    (p.dataScore - 60) * 0.12;
  const value = clamp(effectiveCap * 0.85 + costBonus, 8, 98);

  return { coding, art, agi, knowledge, usability, safety, speed, value };
}

export function computeBenchmark(state: GameState, p: Project, noise: () => number): BenchmarkResult {
  const est = estimateProjectStats(state, p);
  const n = () => (noise() - 0.5) * 10;
  const coding = clamp(est.coding + n(), 3, 100);
  const art = clamp(est.art + n(), 3, 100);
  const agi = clamp(est.agi + n(), 3, 100);
  const knowledge = clamp(est.knowledge + n(), 3, 100);
  const usability = clamp(est.usability + n(), 3, 100);
  const safety = clamp(est.safety + n() * 0.6, 3, 100);
  const speed = clamp(est.speed + n() * 0.6, 3, 100);
  const value = clamp(est.value + n() * 0.6, 3, 100);
  const hallucination = clamp(58 - 0.33 * p.dataScore - 0.18 * knowledge - 0.08 * safety + (noise() - 0.5) * 8, 2, 60);
  const overall = computeOverallScore({ coding, art, agi, knowledge, usability, safety, speed, value });
  const rivals = topActiveNpcModels(state.npcModels ?? [], 6);
  const rivalBeat = rivals.filter((r) => overall > r.overall).length;
  return {
    coding: Math.round(coding),
    art: Math.round(art),
    agi: Math.round(agi),
    knowledge: Math.round(knowledge),
    usability: Math.round(usability),
    safety: Math.round(safety),
    speed: Math.round(speed),
    value: Math.round(value),
    overall,
    tier: tierOf(overall),
    rivalBeat,
    hallucination: Math.round(hallucination),
  };
}

// ------------------------------------------------------------------ revenue
export const STRATEGY_INFO: Record<ReleaseStrategy, { label: string; desc: string }> = {
  closed: { label: "闭源商业化", desc: "收入最高；技术圈评价一般，人才吸引力普通" },
  open: { label: "完全开源", desc: "收入大减，但技术圈声望与人才吸引力暴涨，并产出社区反馈数据" },
  open_then_closed: { label: "先开源后闭源", desc: "前30天开源聚人气，之后转闭源变现；转向时社区会有怨言" },
  academic: { label: "学术优先", desc: "A端(政府/学术)收入翻倍，技术圈声望高；商业收入偏低" },
};

export const TRACK_LIFE: Record<Track, number> = { flagship: 110, side: 55, hidden: 130 };
const TRACK_BASE: Record<Track, number> = { flagship: 3000, side: 1000, hidden: 280 };

export function estimateProjectBudget(
  bp: Blueprint,
  employees: Employee[],
  datasets: Dataset[],
  allocatedTflops: number,
  difficulty: Difficulty = "normal",
): { baseCost: number; staffCost: number; dataCost: number; computeCost: number; total: number } {
  const mult = DIFFICULTY_INFO[difficulty].costMult;
  const baseCost = Math.round(bp.cost * mult);
  const staffCost = Math.round(employees.reduce((sum, e) => sum + Math.round(e.salaryMonthly * 0.12), 0) * mult);
  const dataCost = Math.round(datasets.reduce((sum, d) => sum + 400 + d.sizeTB * 160, 0) * mult);
  const computeCost = Math.round(Math.max(0, allocatedTflops - bp.minTflops) * 4 * mult);
  const total = Math.round((baseCost + staffCost + dataCost + computeCost) / 100) * 100;
  return { baseCost, staffCost, dataCost, computeCost, total };
}

export function modelServingRequirements(
  bp: Blueprint,
  strategy: ReleaseStrategy,
): { servingTflops: number; storageTB: number } {
  const baseTF = Math.max(20, Math.round((bp.minTflops * 0.25) / 5) * 5);
  const factor = strategy === "closed" ? 1.0 : strategy === "open_then_closed" ? 0.5 : strategy === "open" ? 0.35 : 0.4;
  const servingTflops = Math.max(15, Math.round((baseTF * factor) / 5) * 5);
  const rawStorage =
    bp.track === "flagship"
      ? 4 + Math.round((bp.minTflops / 500) * 1.5 * 2) / 2
      : bp.track === "side"
        ? 1.5 + Math.round((bp.minTflops / 200) * 0.5 * 2) / 2
        : 1.2 + Math.round((bp.minTflops / 200) * 0.4 * 2) / 2;
  const storageTB = Number(rawStorage.toFixed(1));
  return { servingTflops, storageTB };
}

export function modelFreshness(daysOut: number, lifeDays: number): number {
  if (daysOut <= 10) return 1;
  return Math.max(0.02, Math.pow(Math.max(0, 1 - (daysOut - 10) / Math.max(1, lifeDays)), 1.35));
}

export function computeRevenue(state: GameState, m: { metrics: BenchmarkResult; track: Track; techScore: number; userScore: number; hallucinationRate: number; releaseStrategy: ReleaseStrategy }, teamSyn: { cRevenue: number }): Revenue {
  const mt = m.metrics;
  const route = ROUTES.find((r) => r.id === state.techRoute);
  const diffCfg = DIFFICULTY_INFO[state.difficulty ?? "normal"];
  const factor = Math.exp(0.06 * (mt.overall - 50));
  let total = TRACK_BASE[m.track] * factor * diffCfg.revenueMult;
  total *= 1 + clamp(state.reputation / 2000, 0, 0.5);
  if (m.track === "side" && route) total *= 1 + route.mods.sideRevenue;
  const hype = clamp(state.userRep + 30, 0, 100);
  const wA = 0.45 * mt.agi + 0.35 * mt.safety + 0.2 * m.techScore;
  const wB = 0.26 * mt.coding + 0.2 * mt.knowledge + 0.16 * mt.speed + 0.18 * mt.value + 0.2 * clamp(100 - m.hallucinationRate * 1.5, 0, 100);
  const wC = 0.26 * mt.art + 0.24 * mt.usability + 0.16 * mt.speed + 0.14 * m.userScore + 0.2 * hype;
  const sizes = { a: 0.22, b: 0.45, c: 0.33 };
  const sa = sizes.a * Math.pow(wA / 60, 2);
  const sb = sizes.b * Math.pow(wB / 60, 2);
  const sc = sizes.c * Math.pow(wC / 60, 2);
  const ssum = sa + sb + sc;
  let a = (total * sa) / ssum;
  let b = (total * sb) / ssum;
  let c = (total * sc) / ssum;
  c *= 1 + teamSyn.cRevenue;
  c *= clamp(1 - m.hallucinationRate / 120, 0.5, 1);
  switch (m.releaseStrategy) {
    case "closed": a *= 0.9; b *= 1.15; c *= 1.1; break;
    case "open": { const k = 0.35 + (route?.mods.openRevenue ?? 0) * 0.5; a *= k * 1.1; b *= k * 1.3; c *= k * 0.8; break; }
    case "open_then_closed": a *= 0.5; b *= 0.5; c *= 0.5; break;
    case "academic": a *= 1.5 * 1.3; b *= 0.45; c *= 0.4; break;
  }
  return { a: Math.round(a), b: Math.round(b), c: Math.round(c) };
}

export function techScoreOf(state: GameState, mt: BenchmarkResult, strategy: ReleaseStrategy, synTech: number): number {
  let s = 0.32 * mt.overall + 0.22 * mt.agi + 0.14 * mt.knowledge + 0.08 * mt.speed + 0.1 * mt.value + 0.14 * mt.safety;
  if (strategy === "open" || strategy === "open_then_closed") s += 6;
  if (strategy === "academic") s += 8;
  if (strategy === "closed") s -= 3;
  s *= 1 + synTech;
  void state;
  return Math.round(clamp(s, 1, 100));
}

export function userScoreOf(mt: BenchmarkResult, hallu: number, synUsab: number): number {
  const s = 0.28 * mt.usability + 0.18 * mt.art + 0.12 * mt.knowledge + 0.16 * mt.speed + 0.26 * clamp(100 - hallu * 1.4, 0, 100) + synUsab * 0.3;
  return Math.round(clamp(s, 1, 100));
}

// ------------------------------------------------------------------ flavor text
const pick = <T,>(arr: T[], n: number): T => arr[Math.abs(n) % arr.length];

export function generateHeadlines(name: string, mt: BenchmarkResult, strategy: ReleaseStrategy, hallu: number, seed: number): { headlines: string[]; comments: string[] } {
  const tier = mt.tier;
  const h: string[] = [];
  if (tier === "S+") h.push(pick([`《${name}》横空出世：「AGI 的黎明」`, `${name} 发布，业界集体沉默三秒`, `华尔街震动！${name} 让对手股价应声下跌`], seed));
  else if (tier === "S") h.push(pick([`${name} 刷新多项榜单，被誉为「年度最强」`, `${name}：一匹真正的黑马`, `专家惊呼：${name} 的推理能力让人起鸡皮疙瘩`], seed));
  else if (tier === "A") h.push(pick([`${name} 表现亮眼，进入第一梯队`, `${name} 发布：稳扎稳打的好模型`, `${name} 实测：能打，能用，还不贵`], seed));
  else if (tier === "B") h.push(pick([`${name} 发布：中规中矩`, `${name} 实测：能用，但不惊艳`, `${name} 来了，我们对此保持观望`], seed));
  else if (tier === "C") h.push(pick([`${name} 发布后，网友：这就是你们熬夜做的？`, `${name} 实测翻车，开发者含泪点了关闭`, `${name} 的发布会，像一场 PPT 汇报`], seed));
  else h.push(pick([`${name} 发布即翻车，社交媒体一片「？？？」`, `${name}：史上最勇敢的发布`, `${name} 在评测中拿到了「请再努力一下」`], seed));
  if (hallu >= 30) h.push(pick([`${name} 一本正经胡说八道，律师差点被它害惨`, `${name} 编造了一篇不存在的论文，还很有礼貌`], seed + 1));
  else if (mt.safety >= 80) h.push(pick([`${name} 安全对齐表现突出，监管点赞`, `${name} 拒绝越狱 1000 次，红队：我们尽力了`], seed + 1));
  else if (mt.speed >= 80) h.push(pick([`${name} 首字延迟低至毫秒级，开发者直呼丝滑`, `${name} 吞吐速度飙升，并发响应稳如泰山`], seed + 1));
  else if (mt.value >= 82) h.push(pick([`${name} 的价格让同行睡不着觉，被称为「价格屠夫」`, `${name} 以极高性价比引爆企业级 API 迁移潮`], seed + 1));
  else h.push(pick([`${name} 的价格让同行睡不着觉`, `${name} 在开发者社区爆火`, `多家企业已开始测试 ${name}`], seed + 1));
  if (strategy === "open") h.push(pick([`开源社区炸锅：${name} 放出了权重`, `${name} 开源！GitHub 星标一夜破万`], seed + 2));
  else if (strategy === "academic") h.push(pick([`${name} 论文被顶会收录，评审：Strong Accept`, `${name} 论文：附录比正文长`], seed + 2));
  else if (strategy === "open_then_closed") h.push(pick([`${name} 先开源，社区：希望你们别后悔`, `${name} 的开源许可引发社区讨论`], seed + 2));
  else h.push(pick([`${name} 采取闭源策略，API 定价引发讨论`, `${name} 上线付费订阅，首日用户破万`], seed + 2));
  const c: string[] = [];
  c.push(mt.coding >= 70 ? "[开发者] 写代码比我同事强，已经把它拉进群了。" : mt.coding >= 45 ? "[开发者] 补全还行，复杂逻辑就开始『我觉得』。" : "[开发者] 它生成的代码能跑，但我不敢提交。");
  c.push(mt.usability >= 70 && hallu < 25 ? "[用户] 好用！我妈都学会了！" : hallu >= 30 ? "[用户] 它说得头头是道，但全是编的，我要退款。" : "[用户] 还行吧，希望界面再简单点。");
  c.push(mt.safety >= 70 ? "[监管] 该模型的安全评估流程值得借鉴。" : mt.safety >= 45 ? "[监管] 我们将持续关注其输出内容。" : "[监管] 对该模型的安全性表示担忧，请提交整改方案。");
  return { headlines: h, comments: c };
}

export const FOCUS_NAME = FOCUS_LABEL;
export const ARCH_NAME = (a: Architecture) => ARCH_INFO[a].label;
