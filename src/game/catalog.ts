import type {
  AnnualRankingEntry,
  Architecture,
  Dataset,
  Difficulty,
  Employee,
  Faction,
  Focus,
  NpcModel,
  ReleaseStrategy,
  RivalStudioState,
  Role,
  Stats,
  TechRoute,
  Track,
} from "./types";
import { clamp, computeOverallScore } from "./util";

// ---------------------------------------------------------------- RNG
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- Roles / traits
export const ROLE_INFO: Record<Role, { label: string; color: string; icon: string }> = {
  algorithm: { label: "算法", color: "#7c6cff", icon: "∑" },
  data: { label: "数据", color: "#2bb6a3", icon: "▤" },
  engineering: { label: "工程", color: "#f2a33a", icon: "</>" },
  product: { label: "产品", color: "#ee6c9a", icon: "◈" },
  safety: { label: "安全", color: "#4aa3ff", icon: "SF" },
  ops: { label: "运营", color: "#8bc34a", icon: "OP" },
};

export const FACTION_LABEL: Record<Faction, string> = {
  academic: "论文党",
  engineering: "工程党",
  safety: "安全派",
  neutral: "中立",
};

export interface TraitInfo {
  id: string;
  label: string;
  desc: string;
}

export const TRAITS: Record<string, TraitInfo> = {
  theory: { id: "theory", label: "理论派", desc: "公式比代码亲" },
  engineer: { id: "engineer", label: "工程派", desc: "能跑就别问为什么" },
  datacleaner: { id: "datacleaner", label: "数据洁癖", desc: "脏数据一条都不能留" },
  labeler: { id: "labeler", label: "标注狂人", desc: "一天标三千条面不改色" },
  paperfan: { id: "paperfan", label: "论文党", desc: "每天刷arXiv三遍" },
  grind: { id: "grind", label: "卷王", desc: "下班是什么？" },
  coffee: { id: "coffee", label: "咖啡续命", desc: "血液含咖啡因" },
  slacker: { id: "slacker", label: "摸鱼大师", desc: "摸鱼也能出成果" },
  idealist: { id: "idealist", label: "理想主义", desc: "要做改变世界的模型" },
  oss: { id: "oss", label: "开源原教旨", desc: "闭源就是原罪" },
  safetyfirst: { id: "safetyfirst", label: "安全强迫症", desc: "红队测试永不嫌多" },
  hustler: { id: "hustler", label: "增长黑客", desc: "天生会讲故事" },
};

export interface SynergyEffects {
  trainSpeed?: number; // +fraction
  dataQuality?: number; // +fraction
  disasterReduction?: number; // fraction
  safetyBonus?: number; // +points
  cRevenue?: number; // +fraction
  usabilityBonus?: number;
  techScore?: number; // +fraction
  output?: number; // +fraction
  energyDrain?: number; // +fraction
  artBonus?: number; // points
  moraleRegen?: number; // per-min bonus
  ossRep?: number; // +fraction
}

export interface SynergyDef {
  id: string;
  name: string;
  desc: string;
  effects: SynergyEffects;
  /** returns true if team activates this synergy */
  test: (team: Employee[]) => boolean;
}

const has = (e: Employee, t: string) => e.traits.includes(t);
const count = (team: Employee[], t: string) => team.filter((e) => has(e, t)).length;

export const SYNERGIES: SynergyDef[] = [
  {
    id: "syn_acad_eng",
    name: "产学研融合",
    desc: "理论派 + 工程派：训练效率 +22%",
    effects: { trainSpeed: 0.22 },
    test: (t) => count(t, "theory") > 0 && count(t, "engineer") > 0,
  },
  {
    id: "syn_data_gold",
    name: "黄金语料",
    desc: "数据洁癖 + 标注狂人：数据质量 +25%",
    effects: { dataQuality: 0.25 },
    test: (t) => count(t, "datacleaner") > 0 && count(t, "labeler") > 0,
  },
  {
    id: "syn_trust_align",
    name: "可信对齐",
    desc: "安全 + 算法：灾难概率 -35%，安全分 +12",
    effects: { disasterReduction: 0.35, safetyBonus: 12 },
    test: (t) => t.some((e) => e.role === "safety") && t.some((e) => e.role === "algorithm"),
  },
  {
    id: "syn_hit",
    name: "破圈爆款",
    desc: "产品 + 运营：C端收入 +25%，易用分 +6",
    effects: { cRevenue: 0.25, usabilityBonus: 6 },
    test: (t) => t.some((e) => e.role === "product") && t.some((e) => e.role === "ops"),
  },
  {
    id: "syn_paper",
    name: "顶会收割机",
    desc: "2名论文党：技术圈评分 +20%",
    effects: { techScore: 0.2 },
    test: (t) => count(t, "paperfan") >= 2,
  },
  {
    id: "syn_night",
    name: "深夜飙车",
    desc: "卷王 + 咖啡续命：产出 +18%，精力消耗 +15%",
    effects: { output: 0.18, energyDrain: 0.15 },
    test: (t) => count(t, "grind") > 0 && count(t, "coffee") > 0,
  },
  {
    id: "syn_chill",
    name: "松弛感创意",
    desc: "摸鱼大师 + 理想主义：艺术分 +15，士气持续回复",
    effects: { artBonus: 15, moraleRegen: 0.03 },
    test: (t) => count(t, "slacker") > 0 && count(t, "idealist") > 0,
  },
  {
    id: "syn_community",
    name: "社区领袖",
    desc: "开源原教旨 + 数据/算法：开源声望与人才吸引 +30%",
    effects: { ossRep: 0.3 },
    test: (t) => count(t, "oss") > 0 && t.length >= 2,
  },
];

export function activeSynergies(team: Employee[]): SynergyDef[] {
  if (team.length === 0) return [];
  return SYNERGIES.filter((s) => s.test(team));
}

export function mergeEffects(syns: SynergyDef[]): Required<SynergyEffects> {
  const out: Required<SynergyEffects> = {
    trainSpeed: 0,
    dataQuality: 0,
    disasterReduction: 0,
    safetyBonus: 0,
    cRevenue: 0,
    usabilityBonus: 0,
    techScore: 0,
    output: 0,
    energyDrain: 0,
    artBonus: 0,
    moraleRegen: 0,
    ossRep: 0,
  };
  for (const s of syns) for (const k of Object.keys(s.effects) as (keyof SynergyEffects)[]) out[k] += s.effects[k] ?? 0;
  out.disasterReduction = Math.min(0.7, out.disasterReduction);
  return out;
}

// ---------------------------------------------------------------- Architectures
export const ARCH_INFO: Record<Architecture, { label: string; unlockLevel: number; desc: string }> = {
  transformer: { label: "Transformer", unlockLevel: 1, desc: "稳妥可靠的经典架构" },
  diffusion: { label: "Diffusion", unlockLevel: 2, desc: "擅长图像与艺术生成" },
  moe: { label: "MoE 稀疏专家", unlockLevel: 2, desc: "参数多、推理便宜" },
  multimodal: { label: "多模态", unlockLevel: 3, desc: "视听文全都要" },
  agent: { label: "AI Agent", unlockLevel: 4, desc: "会调用工具、自己干活" },
  embodied: { label: "具身智能", unlockLevel: 5, desc: "让模型长出手脚" },
};

export const FOCUS_LABEL: Record<Focus, string> = {
  coding: "编程",
  art: "艺术",
  agi: "AGI推理",
  general: "通用",
  enterprise: "企业垂直",
  safety: "安全对齐",
};

// ---------------------------------------------------------------- Blueprints
export interface Blueprint {
  id: string;
  track: Track;
  name: string;
  desc: string;
  architecture: Architecture;
  focus: Focus;
  /** nominal days with reference team + minTflops */
  days: number;
  minTflops: number;
  cost: number;
  unlockLevel: number;
  minTeam: number;
  /** base quality ceiling 0-100 */
  ceiling: number;
}

export const BLUEPRINTS: Blueprint[] = [
  // flagship
  { id: "f_llm", track: "flagship", name: "Foundation LLM 通用基座", desc: "公司的第一颗旗舰：从零预训练通用大模型", architecture: "transformer", focus: "general", days: 14, minTflops: 500, cost: 30000, unlockLevel: 1, minTeam: 3, ceiling: 78 },
  { id: "f_moe", track: "flagship", name: "MoE 稀疏旗舰", desc: "更多专家、更便宜的推理", architecture: "moe", focus: "general", days: 16, minTflops: 1400, cost: 90000, unlockLevel: 2, minTeam: 4, ceiling: 86 },
  { id: "f_reason", track: "flagship", name: "Reasoning o-Model 推理模型", desc: "慢思考与强化学习，刷爆 ARC", architecture: "transformer", focus: "agi", days: 18, minTflops: 1800, cost: 120000, unlockLevel: 3, minTeam: 5, ceiling: 92 },
  { id: "f_omni", track: "flagship", name: "Omni 多模态全能", desc: "文字、图像、音频、视频一网打尽", architecture: "multimodal", focus: "art", days: 18, minTflops: 2500, cost: 200000, unlockLevel: 3, minTeam: 6, ceiling: 92 },
  { id: "f_agent", track: "flagship", name: "Autonomous Agent Core", desc: "能自己写代码、上线、值班的 Agent", architecture: "agent", focus: "coding", days: 20, minTflops: 3000, cost: 300000, unlockLevel: 4, minTeam: 7, ceiling: 96 },
  { id: "f_embodied", track: "flagship", name: "具身世界模型", desc: "让机器人理解物理世界", architecture: "embodied", focus: "agi", days: 21, minTflops: 4000, cost: 500000, unlockLevel: 5, minTeam: 8, ceiling: 98 },
  { id: "f_agi", track: "flagship", name: "Proto-AGI 原型", desc: "传说中的终极目标，高风险高回报", architecture: "agent", focus: "agi", days: 21, minTflops: 6000, cost: 1000000, unlockLevel: 5, minTeam: 10, ceiling: 100 },
  // side
  { id: "s_code", track: "side", name: "Code Copilot Mini 代码助手", desc: "小而美的补全工具，程序员最爱", architecture: "transformer", focus: "coding", days: 5, minTflops: 150, cost: 4000, unlockLevel: 1, minTeam: 2, ceiling: 66 },
  { id: "s_edge", track: "side", name: "Edge-3B 端侧量化模型", desc: "手机也能跑，企业客户很喜欢", architecture: "transformer", focus: "enterprise", days: 6, minTflops: 100, cost: 4000, unlockLevel: 1, minTeam: 2, ceiling: 62 },
  { id: "s_rag", track: "side", name: "Enterprise RAG 企业知识库", desc: "把公司文档变成会说话的知识库", architecture: "transformer", focus: "enterprise", days: 6, minTflops: 120, cost: 5000, unlockLevel: 1, minTeam: 2, ceiling: 66 },
  { id: "s_voice", track: "side", name: "Voice-TTS 语音引擎", desc: "让 AI 开口说话，客服行业刚需", architecture: "transformer", focus: "general", days: 7, minTflops: 180, cost: 5000, unlockLevel: 1, minTeam: 2, ceiling: 68 },
  { id: "s_pixel", track: "side", name: "Pixel Diffusion 像素绘图", desc: "一键生成像素风素材，独游开发者狂喜", architecture: "diffusion", focus: "art", days: 7, minTflops: 200, cost: 6000, unlockLevel: 2, minTeam: 2, ceiling: 74 },
  { id: "s_med", track: "side", name: "Med-Legal 垂直专家", desc: "医疗法律垂直领域，数据贵但客单价高", architecture: "transformer", focus: "enterprise", days: 9, minTflops: 300, cost: 20000, unlockLevel: 2, minTeam: 3, ceiling: 80 },
  { id: "s_bot", track: "side", name: "客服 Agent 机器人", desc: "7x24 在线，不会跳槽的客服", architecture: "agent", focus: "enterprise", days: 8, minTflops: 400, cost: 25000, unlockLevel: 4, minTeam: 3, ceiling: 84 },
  // hidden
  { id: "h_eval", track: "hidden", name: "开源评测集 Open-Eval", desc: "做一套公正的评测，圈内口碑拉满", architecture: "transformer", focus: "safety", days: 6, minTflops: 80, cost: 3000, unlockLevel: 2, minTeam: 2, ceiling: 60 },
  { id: "h_const", track: "hidden", name: "宪法对齐 Constitutional AI", desc: "用原则约束模型，显著降低监管风险", architecture: "transformer", focus: "safety", days: 8, minTflops: 200, cost: 10000, unlockLevel: 2, minTeam: 3, ceiling: 72 },
  { id: "h_red", track: "hidden", name: "红队护盾 Red-Team Shield", desc: "专门收集越狱样本、加固防线", architecture: "transformer", focus: "safety", days: 7, minTflops: 150, cost: 8000, unlockLevel: 2, minTeam: 2, ceiling: 70 },
  { id: "h_corpus", track: "hidden", name: "开源洁净语料 Clean Corpus", desc: "把干净的数据送给全世界", architecture: "transformer", focus: "general", days: 10, minTflops: 100, cost: 15000, unlockLevel: 2, minTeam: 3, ceiling: 64 },
  { id: "h_interp", track: "hidden", name: "可解释性研究 Interpretability", desc: "打开黑盒，发顶会论文", architecture: "transformer", focus: "agi", days: 9, minTflops: 250, cost: 12000, unlockLevel: 3, minTeam: 3, ceiling: 76 },
];

export const TRACK_INFO: Record<Track, { label: string; shortLabel: string; color: string; desc: string }> = {
  flagship: { label: "旗舰模型", shortLabel: "旗舰", color: "#e5484d", desc: "高投入高回报" },
  side: { label: "垂直应用", shortLabel: "轻量", color: "#2bb6a3", desc: "轻量快出" },
  hidden: { label: "前沿研究", shortLabel: "研究", color: "#8e6cff", desc: "安全与开源" },
};

export function getBlueprint(id: string): Blueprint {
  const b = BLUEPRINTS.find((x) => x.id === id);
  if (!b) throw new Error("unknown blueprint " + id);
  return b;
}

// ---------------------------------------------------------------- Hardware
export interface Hardware {
  id: string;
  name: string;
  kind: "cloud" | "own" | "storage";
  tflops: number;
  storageTB: number;
  /** own/storage: purchase price; cloud: rent per day */
  price: number;
  /** own/storage: power per day */
  power: number;
  unlockLevel: number;
  desc: string;
}

export const HARDWARE: Hardware[] = [
  { id: "c_4090", name: "RTX 4090 云节点", kind: "cloud", tflops: 80, storageTB: 1, price: 180, power: 0, unlockLevel: 1, desc: "消费级显卡租用，便宜好用" },
  { id: "c_a100", name: "8×A100 Pod", kind: "cloud", tflops: 400, storageTB: 3, price: 1100, power: 0, unlockLevel: 1, desc: "经典训练卡集群" },
  { id: "c_h100", name: "8×H100 HGX", kind: "cloud", tflops: 1200, storageTB: 6, price: 3200, power: 0, unlockLevel: 2, desc: "大模型训练主力" },
  { id: "c_gb200", name: "GB200 NVL72 分片", kind: "cloud", tflops: 3600, storageTB: 14, price: 9200, power: 0, unlockLevel: 3, desc: "新一代旗舰算力" },
  { id: "o_4090", name: "4×RTX 4090 工作站", kind: "own", tflops: 280, storageTB: 4, price: 14000, power: 25, unlockLevel: 1, desc: "放在办公室的小钢炮" },
  { id: "o_a100", name: "8×A100 机柜", kind: "own", tflops: 420, storageTB: 8, price: 95000, power: 90, unlockLevel: 2, desc: "自建机房基础款" },
  { id: "o_h100", name: "8×H100 旗舰机柜", kind: "own", tflops: 1300, storageTB: 16, price: 280000, power: 220, unlockLevel: 3, desc: "有排队、有溢价、有面子" },
  { id: "o_b200", name: "B200 液冷超算", kind: "own", tflops: 4200, storageTB: 32, price: 980000, power: 620, unlockLevel: 4, desc: "科技树顶端的暴力美学" },
  { id: "s_nas_20", name: "企业级 NAS 存储柜", kind: "storage", tflops: 0, storageTB: 12, price: 4500, power: 10, unlockLevel: 1, desc: "高性价比数据存储扩容" },
  { id: "s_nvme_80", name: "全闪存 NVMe 阵列", kind: "storage", tflops: 0, storageTB: 36, price: 16000, power: 28, unlockLevel: 2, desc: "高速读写大型语料库" },
  { id: "s_lake_300", name: "分布式数据湖机柜", kind: "storage", tflops: 0, storageTB: 100, price: 55000, power: 90, unlockLevel: 3, desc: "海量多模态数据底座" },
];

export function getHardware(id: string): Hardware {
  const h = HARDWARE.find((x) => x.id === id);
  if (!h) throw new Error("unknown hardware " + id);
  return h;
}

export const MARKET_NEWS_UP = [
  "芯片出口新规出台，高端显卡价格飙升",
  "某大厂包下全部 H100 产能，现货告急",
  "挖矿热潮重现，显卡被黄牛扫空",
  "台积电产能吃紧，交货周期延长",
];
export const MARKET_NEWS_DOWN = [
  "新一代显卡发布，上代价格下跌",
  "云厂商打价格战，算力租金下调",
  "二手 A100 大量涌入市场，价格走低",
  "供应链恢复，GPU 供货宽松",
];
export const MARKET_NEWS_FLAT = ["算力市场平稳运行", "显卡行情波澜不惊", "今天没有新的显卡八卦"];

// ---------------------------------------------------------------- Datasets
export interface DatasetOffer extends Omit<Dataset, "id"> {
  offerId: string;
  price: number;
  unlockLevel: number;
  repeatable?: boolean;
  desc: string;
}

export const DATASET_OFFERS: DatasetOffer[] = [
  { offerId: "d_wiki", name: "维基+公版书籍", source: "public", sizeTB: 2, quality: 72, diversity: 50, bias: 38, freshness: 45, legalRisk: 3, domain: "general", price: 500, unlockLevel: 1, desc: "免费公开数据里的优等生" },
  { offerId: "d_crawl", name: "Common Crawl 精选", source: "public", sizeTB: 14, quality: 45, diversity: 72, bias: 62, freshness: 40, legalRisk: 18, domain: "mixed", price: 1000, unlockLevel: 1, desc: "量大管饱，但偏见和噪声也管饱" },
  { offerId: "d_github", name: "开源代码仓库", source: "public", sizeTB: 6, quality: 62, diversity: 40, bias: 30, freshness: 55, legalRisk: 14, domain: "coding", price: 2000, unlockLevel: 1, desc: "程序员们留下的宝藏" },
  { offerId: "d_synth", name: "合成数据流水线", source: "self", sizeTB: 2.5, quality: 58, diversity: 66, bias: 40, freshness: 80, legalRisk: 4, domain: "mixed", price: 3000, unlockLevel: 1, repeatable: true, desc: "用大模型教小模型，便宜但会自我循环" },
  { offerId: "d_crowd", name: "众包标注任务", source: "self", sizeTB: 1.5, quality: 76, diversity: 55, bias: 26, freshness: 85, legalRisk: 4, domain: "mixed", price: 5000, unlockLevel: 1, repeatable: true, desc: "花钱请人一条条标，质量高" },
  { offerId: "d_code_lic", name: "授权代码语料库", source: "purchased", sizeTB: 5, quality: 88, diversity: 55, bias: 22, freshness: 75, legalRisk: 4, domain: "coding", price: 30000, unlockLevel: 1, desc: "已清洗、带授权，编程分必备" },
  { offerId: "d_art_lic", name: "授权图文美术数据", source: "purchased", sizeTB: 9, quality: 88, diversity: 62, bias: 28, freshness: 70, legalRisk: 6, domain: "art", price: 35000, unlockLevel: 2, desc: "画师们授权的高品质作品" },
  { offerId: "d_med_lic", name: "医疗/法律专业语料", source: "purchased", sizeTB: 4, quality: 92, diversity: 38, bias: 20, freshness: 78, legalRisk: 5, domain: "enterprise", price: 40000, unlockLevel: 2, desc: "垂直领域的高客单价门票" },
  { offerId: "d_reason_lic", name: "数学/推理思维链数据", source: "purchased", sizeTB: 3.5, quality: 94, diversity: 48, bias: 18, freshness: 82, legalRisk: 3, domain: "agi", price: 50000, unlockLevel: 3, desc: "让模型学会慢慢想" },
  { offerId: "d_safety", name: "红队对抗样本集", source: "purchased", sizeTB: 1.5, quality: 90, diversity: 50, bias: 14, freshness: 90, legalRisk: 2, domain: "safety", price: 18000, unlockLevel: 2, desc: "刀枪不入的第一步" },
  { offerId: "d_multimodal", name: "多模态视频语料", source: "purchased", sizeTB: 28, quality: 82, diversity: 85, bias: 34, freshness: 85, legalRisk: 10, domain: "art", price: 120000, unlockLevel: 3, desc: "海量视频文本对齐数据" },
];

export const SHADY_DATASET: Omit<Dataset, "id"> = {
  name: "神秘爬取全网语料(灰)",
  source: "purchased",
  sizeTB: 24,
  quality: 90,
  diversity: 92,
  bias: 45,
  freshness: 88,
  legalRisk: 72,
  domain: "mixed",
};

// ---------------------------------------------------------------- Company
export interface LevelDef {
  level: number;
  name: string;
  maxTeam: number;
  slots: number;
  repReq: number;
  cost: number;
  unlocks: string;
}

export const LEVELS: LevelDef[] = [
  { level: 1, name: "车库工作室", maxTeam: 4, slots: 2, repReq: 0, cost: 0, unlocks: "Transformer 架构 · 轻量应用" },
  { level: 2, name: "初创实验室", maxTeam: 7, slots: 3, repReq: 40, cost: 60000, unlocks: "Diffusion/MoE · 前沿研究 · 技术路线 · H100 云" },
  { level: 3, name: "AI 研究院", maxTeam: 10, slots: 4, repReq: 180, cost: 250000, unlocks: "多模态 · 自建 H100 · GB200 · 推理旗舰" },
  { level: 4, name: "独角兽公司", maxTeam: 14, slots: 5, repReq: 480, cost: 1000000, unlocks: "AI Agent · B200 超算 · 客服 Agent" },
  { level: 5, name: "AI 巨头", maxTeam: 20, slots: 6, repReq: 1000, cost: 4000000, unlocks: "具身智能 · Proto-AGI · 上市股票系统 (IPO)" },
];

export const STOCK_NEWS_BULL = [
  "科技板块集体走强，机构上调 AI 赛道目标价",
  "多路主力资金涌入人工智能板块，算力与应用齐涨",
  "宏观政策释放算力基建利好，市场情绪高涨",
  "开发者社区口碑持续发酵，客户付费意愿提升",
  "权威研报称公司技术护城河稳固，建议增持",
];

export const STOCK_NEWS_BEAR = [
  "AI 估值泡沫讨论再起，科技成长股普遍回调",
  "监管风声收紧，市场对行业合规成本表示担忧",
  "算力供应链波动引发市场避险情绪",
  "社交媒体出现模型同质化质疑，资金短暂流出",
  "美债收益率攀升压制高成长科技股估值",
];

export interface RouteDef {
  id: TechRoute;
  name: string;
  desc: string;
  mods: { trainSpeed: number; safety: number; techRep: number; sideRevenue: number; flagshipScore: number; disaster: number; regGain: number; openRevenue: number };
}

export const ROUTES: RouteDef[] = [
  { id: "scaling", name: "大力出奇迹", desc: "训练速度 +12%，旗舰分 +4；但监管关注度更高、灾难更常见", mods: { trainSpeed: 0.12, safety: -4, techRep: 0, sideRevenue: 0, flagshipScore: 4, disaster: 0.15, regGain: 1.4, openRevenue: 0 } },
  { id: "alignment", name: "精细对齐", desc: "安全分 +10，灾难 -30%，监管风险增速减半；训练稍慢", mods: { trainSpeed: -0.06, safety: 10, techRep: 0.1, sideRevenue: 0, flagshipScore: 0, disaster: -0.3, regGain: 0.5, openRevenue: 0 } },
  { id: "opensource", name: "开源生态", desc: "技术圈声望 +30%，开源发布收入 +40%；闭源变现变弱", mods: { trainSpeed: 0, safety: 0, techRep: 0.3, sideRevenue: -0.05, flagshipScore: 0, disaster: 0, regGain: 1, openRevenue: 0.4 } },
  { id: "vertical", name: "垂直落地", desc: "垂直应用收入 +25%，数据质量更高；旗舰天花板略低", mods: { trainSpeed: 0.03, safety: 2, techRep: 0, sideRevenue: 0.25, flagshipScore: -3, disaster: 0, regGain: 1, openRevenue: 0 } },
];

export const FUNDING: { name: string; repReq: number; amount: number; desc: string }[] = [
  { name: "天使轮", repReq: 20, amount: 300000, desc: "几位看好你的天使投资人" },
  { name: "A 轮", repReq: 140, amount: 1500000, desc: "知名 VC 领投" },
  { name: "B 轮", repReq: 480, amount: 6000000, desc: "估值翻几倍，压力也翻几倍" },
  { name: "C 轮", repReq: 1200, amount: 20000000, desc: "为 AGI 梦想冲刺" },
];

export const SCHEDULE_PRESETS: { id: string; label: string; start: number; end: number; weekends: boolean; desc: string }[] = [
  { id: "955", label: "955", start: 9, end: 17, weekends: false, desc: "标准朝九晚五（8h）" },
  { id: "965", label: "965", start: 9, end: 18, weekends: false, desc: "朝九晚六（9h，默认）" },
  { id: "1095", label: "10-9-5", start: 10, end: 19, weekends: false, desc: "弹性上班（9h）" },
  { id: "996", label: "996", start: 9, end: 21, weekends: true, desc: "朝九晚九，周六也上（12h）" },
  { id: "007", label: "007", start: 0, end: 24, weekends: true, desc: "全天候、无休（24h）" },
  { id: "chill", label: "躺平", start: 11, end: 16, weekends: false, desc: "只上5小时" },
];

// ---------------------------------------------------------------- Difficulty & Annual Themes
export interface DifficultyConfig {
  id: Difficulty;
  label: string;
  startFunds: number;
  revenueMult: number;
  costMult: number;
  fundingMult: number;
  rivalScale: number;
  rivalCadenceMult: number;
  incidentMult: number;
  desc: string;
}

export const DIFFICULTY_INFO: Record<Difficulty, DifficultyConfig> = {
  easy: {
    id: "easy",
    label: "简单",
    startFunds: 300_000,
    revenueMult: 1.05,
    costMult: 0.9,
    fundingMult: 1.0,
    rivalScale: 0.92,
    rivalCadenceMult: 1.15,
    incidentMult: 0.8,
    desc: "初始资金 $300K，对手迭代较缓，适合轻松经营",
  },
  normal: {
    id: "normal",
    label: "普通",
    startFunds: 150_000,
    revenueMult: 0.85,
    costMult: 1.0,
    fundingMult: 0.8,
    rivalScale: 1.0,
    rivalCadenceMult: 1.0,
    incidentMult: 1.0,
    desc: "初始资金 $150K，标准市场竞争与模型迭代节奏",
  },
  hard: {
    id: "hard",
    label: "困难",
    startFunds: 100_000,
    revenueMult: 0.72,
    costMult: 1.15,
    fundingMult: 0.6,
    rivalScale: 1.08,
    rivalCadenceMult: 0.84,
    incidentMult: 1.25,
    desc: "初始资金 $100K，成本压力更大，竞品迭代激进",
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTY_INFO.easy,
  DIFFICULTY_INFO.normal,
  DIFFICULTY_INFO.hard,
];

export interface AnnualThemeDef {
  title: string;
  desc: string;
  boosts: Partial<Record<"coding" | "art" | "agi" | "safety" | "speed" | "value", number>>;
}

export const ANNUAL_THEMES: AnnualThemeDef[] = [
  {
    title: "大模型军备竞赛",
    desc: "基座参数与推理能力全面跃升，综合榜竞争白热化",
    boosts: { agi: 3, coding: 2 },
  },
  {
    title: "极速推理与价格战",
    desc: "低延迟与高性价比成为主流，推理速度与性价比赛道全面爆发",
    boosts: { speed: 5, value: 5 },
  },
  {
    title: "多模态与 Agent 爆发",
    desc: "视觉创作、代码智能体与工具调用成为年度关键词",
    boosts: { art: 4, coding: 4 },
  },
  {
    title: "可信安全与 AGI 冲刺",
    desc: "安全对齐与深层推理齐头并进，监管与顶尖实验室同台竞逐",
    boosts: { safety: 4, agi: 4 },
  },
];

export function getAnnualTheme(year: number): AnnualThemeDef {
  const idx = Math.max(0, year - 1) % ANNUAL_THEMES.length;
  return ANNUAL_THEMES[idx];
}

// ---------------------------------------------------------------- Rivals
interface RivalStudioDef {
  id: string;
  studio: string;
  strategy: ReleaseStrategy;
  cadenceDays: number;
  baseOffset: number;
  breakthroughRate: number;
  weights: {
    coding: number;
    art: number;
    agi: number;
    knowledge: number;
    usability: number;
    safety: number;
    speed: number;
    value: number;
  };
  names: string[];
}

export const RIVAL_STUDIOS: RivalStudioDef[] = [
  {
    id: "openminds",
    studio: "OpenMinds",
    strategy: "closed",
    cadenceDays: 58,
    baseOffset: 5,
    breakthroughRate: 0.22,
    weights: { coding: 1.03, art: 0.88, agi: 1.08, knowledge: 1.05, usability: 1.02, safety: 0.96, speed: 0.9, value: 0.86 },
    names: ["GPT-4o", "o3-Mini", "GPT-4.5", "o3-Pro", "GPT-5", "GPT-5 Turbo", "o4-Max", "GPT-5.5", "o5-Core"],
  },
  {
    id: "anthropoid",
    studio: "Anthropoid",
    strategy: "closed",
    cadenceDays: 62,
    baseOffset: 4,
    breakthroughRate: 0.18,
    weights: { coding: 1.09, art: 0.82, agi: 1.04, knowledge: 1.02, usability: 1.04, safety: 1.08, speed: 0.92, value: 0.88 },
    names: ["Claudia 3.5 Sonnet", "Claudia 3.7", "Claudia 4 Sonnet", "Claudia 4 Opus", "Claudia 4.5", "Claudia 5 Haiku", "Claudia 5 Opus", "Claudia 5.5"],
  },
  {
    id: "gogol",
    studio: "Gogol Deep",
    strategy: "closed",
    cadenceDays: 54,
    baseOffset: 3,
    breakthroughRate: 0.17,
    weights: { coding: 0.98, art: 1.05, agi: 1.0, knowledge: 1.06, usability: 1.0, safety: 0.98, speed: 1.07, value: 0.96 },
    names: ["Gemina 2.0 Flash", "Gemina 2.5 Pro", "Gemina 3 Ultra", "Gemina 3.5 Flash", "Gemina 4 Pro", "Gemina 4 Neon", "Gemina 4.5", "Gemina 5 Ultra"],
  },
  {
    id: "deepseekr",
    studio: "DeepSeekr Lab",
    strategy: "open",
    cadenceDays: 56,
    baseOffset: 3,
    breakthroughRate: 0.22,
    weights: { coding: 1.07, art: 0.68, agi: 1.06, knowledge: 1.01, usability: 0.94, safety: 0.91, speed: 1.02, value: 1.14 },
    names: ["DeepSeekr-V3", "DeepSeekr-R1", "DeepSeekr-R2", "DeepSeekr-V4", "DeepSeekr-Coder X", "DeepSeekr-R3", "DeepSeekr-V5", "DeepSeekr-AGI"],
  },
  {
    id: "qwenstar",
    studio: "QwenStar Lab",
    strategy: "open",
    cadenceDays: 58,
    baseOffset: 2,
    breakthroughRate: 0.16,
    weights: { coding: 1.05, art: 0.86, agi: 0.99, knowledge: 1.02, usability: 0.98, safety: 0.94, speed: 1.06, value: 1.11 },
    names: ["QwenStar-2.5 Max", "QwenStar-Coder32B", "QwenStar-3 Omni", "QwenStar-3.5", "QwenStar-4 Max", "QwenStar-4 Turbo", "QwenStar-5", "QwenStar-5 Pro"],
  },
  {
    id: "metawind",
    studio: "MetaWind AI",
    strategy: "open",
    cadenceDays: 66,
    baseOffset: 1,
    breakthroughRate: 0.14,
    weights: { coding: 0.96, art: 0.84, agi: 0.95, knowledge: 0.99, usability: 0.95, safety: 0.9, speed: 1.04, value: 1.1 },
    names: ["Lamma-3.3 70B", "Lamma-4 Scout", "Lamma-4 Maverick", "Lamma-4 Behemoth", "Lamma-5 405B", "Lamma-5 Turbo", "Lamma-6 Open"],
  },
  {
    id: "midpixel",
    studio: "MidPixel",
    strategy: "closed",
    cadenceDays: 74,
    baseOffset: -1,
    breakthroughRate: 0.15,
    weights: { coding: 0.56, art: 1.18, agi: 0.72, knowledge: 0.78, usability: 1.08, safety: 0.94, speed: 0.95, value: 0.92 },
    names: ["MidPixel v6.5", "MidPixel Video-1", "MidPixel v7", "MidPixel OmniArt", "MidPixel v8", "MidPixel Director", "MidPixel v9"],
  },
  {
    id: "groqflash",
    studio: "FlashLPU AI",
    strategy: "closed",
    cadenceDays: 64,
    baseOffset: 0,
    breakthroughRate: 0.16,
    weights: { coding: 0.94, art: 0.72, agi: 0.89, knowledge: 0.93, usability: 1.02, safety: 0.92, speed: 1.2, value: 1.12 },
    names: ["FlashLPU-8B", "FlashLPU-70B", "FlashLPU-2.0", "FlashLPU-Sonic", "FlashLPU-3.0", "FlashLPU-Hyper", "FlashLPU-4.0"],
  },
  {
    id: "xnova",
    studio: "xNova Labs",
    strategy: "closed",
    cadenceDays: 60,
    baseOffset: 2,
    breakthroughRate: 0.25,
    weights: { coding: 1.01, art: 0.92, agi: 1.05, knowledge: 1.02, usability: 0.97, safety: 0.85, speed: 0.98, value: 0.95 },
    names: ["GrokNova-2", "GrokNova-3", "GrokNova-3 Mini", "GrokNova-4", "GrokNova-4 Heavy", "GrokNova-5", "GrokNova-5 Ultra"],
  },
];

function rivalModelName(def: RivalStudioDef, iteration: number): string {
  if (iteration < def.names.length) return def.names[iteration];
  const extra = iteration - def.names.length + 1;
  return `${def.names[def.names.length - 1]} Mk.${extra + 1}`;
}

function buildNpcMetrics(
  def: RivalStudioDef,
  tierLevel: number,
  year: number,
  rng: () => number,
): Omit<NpcModel, "id" | "name" | "studio" | "releasedAtDay" | "releasedYear" | "strategy" | "highlight"> {
  const theme = getAnnualTheme(year);
  const jitter = () => (rng() - 0.5) * 5;
  const calc = (w: number, themeBoost = 0) => {
    const specOffset = (w - 1) * 42;
    return clamp(Math.round(tierLevel + specOffset + themeBoost + jitter()), 25, 99);
  };

  const coding = calc(def.weights.coding, theme.boosts.coding ?? 0);
  const art = calc(def.weights.art, theme.boosts.art ?? 0);
  const agi = calc(def.weights.agi, theme.boosts.agi ?? 0);
  const knowledge = calc(def.weights.knowledge, 0);
  const usability = calc(def.weights.usability, 0);
  const safety = calc(def.weights.safety, theme.boosts.safety ?? 0);
  const speed = calc(def.weights.speed, theme.boosts.speed ?? 0);
  const value = calc(def.weights.value, theme.boosts.value ?? 0);
  const overall = computeOverallScore({ coding, art, agi, knowledge, usability, safety, speed, value });
  return { coding, art, agi, knowledge, usability, safety, speed, value, overall };
}

export function createInitialRivalEcosystem(
  rng: () => number,
  difficulty: Difficulty,
  startDay = 1,
): { rivalStudios: RivalStudioState[]; npcModels: NpcModel[] } {
  const cfg = DIFFICULTY_INFO[difficulty];
  const scaleDiff = difficulty === "easy" ? -4 : difficulty === "hard" ? 4.5 : 0;
  const rivalStudios: RivalStudioState[] = [];
  const npcModels: NpcModel[] = [];

  RIVAL_STUDIOS.forEach((def, idx) => {
    const firstInterval = Math.round((16 + ((idx * 11) % 40)) * cfg.rivalCadenceMult);
    const seedBaseline = idx < 6;
    let lastOverall = 55;

    if (seedBaseline) {
      const baseLevel = 61 + def.baseOffset + scaleDiff;
      const metrics = buildNpcMetrics(def, baseLevel, 1, rng);
      lastOverall = metrics.overall;
      npcModels.push({
        id: `npc_init_${def.id}`,
        name: rivalModelName(def, 0),
        studio: def.studio,
        releasedAtDay: startDay,
        releasedYear: 1,
        strategy: def.strategy,
        ...metrics,
      });
    }

    rivalStudios.push({
      id: def.id,
      studio: def.studio,
      iteration: seedBaseline ? 1 : 0,
      nextReleaseDay: startDay + firstInterval,
      lastOverall,
    });
  });

  return { rivalStudios, npcModels };
}

export function generateNpcModelRelease(
  studioState: RivalStudioState,
  day: number,
  year: number,
  difficulty: Difficulty,
  playerBestOverall: number,
  rng: () => number,
): { model: NpcModel; nextIntervalDays: number; isBreakthrough: boolean } {
  const def = RIVAL_STUDIOS.find((r) => r.id === studioState.id) ?? RIVAL_STUDIOS[0];
  const cfg = DIFFICULTY_INFO[difficulty];
  const scaleDiff = difficulty === "easy" ? -4 : difficulty === "hard" ? 4.5 : 0;

  // Dynamic industry frontier grows briskly over time
  const frontierBase = 63 + Math.min(31, Math.pow(Math.max(1, day) / 360, 0.82) * 16.5) + scaleDiff;
  // Adaptive catch-up prevents player from coasting far ahead without competition
  const catchUp = playerBestOverall > frontierBase + 2 ? Math.min(10, (playerBestOverall - frontierBase) * 0.52) : 0;
  const isBreakthrough = rng() < def.breakthroughRate;
  const breakthroughBonus = isBreakthrough ? 3.5 + rng() * 2.8 : 0;

  const targetLevel = Math.max(
    studioState.lastOverall + 0.5,
    frontierBase + catchUp + def.baseOffset + breakthroughBonus,
  );
  const metrics = buildNpcMetrics(def, targetLevel, year, rng);

  let highlight: string | undefined;
  if (isBreakthrough) highlight = "技术突破";
  else if (metrics.speed >= 86 && metrics.speed >= metrics.value) highlight = "极速推理";
  else if (metrics.value >= 86) highlight = "性价比黑马";

  const model: NpcModel = {
    id: `npc_${def.id}_d${day}_i${studioState.iteration}`,
    name: rivalModelName(def, studioState.iteration),
    studio: def.studio,
    releasedAtDay: day,
    releasedYear: year,
    strategy: def.strategy,
    ...metrics,
    highlight,
  };

  const playerAheadAccel = playerBestOverall > frontierBase + 4 ? 0.85 : 1;
  const nextIntervalDays = Math.max(
    24,
    Math.round(def.cadenceDays * cfg.rivalCadenceMult * playerAheadAccel * (0.85 + rng() * 0.3)),
  );

  return { model, nextIntervalDays, isBreakthrough };
}

export function topActiveNpcModels(npcModels: NpcModel[], limit = 6): NpcModel[] {
  const latestByStudio = new Map<string, NpcModel>();
  for (const m of npcModels) {
    const prev = latestByStudio.get(m.studio);
    if (!prev || m.releasedAtDay > prev.releasedAtDay || (m.releasedAtDay === prev.releasedAtDay && m.overall > prev.overall)) {
      latestByStudio.set(m.studio, m);
    }
  }
  return Array.from(latestByStudio.values())
    .sort((a, b) => b.overall - a.overall)
    .slice(0, limit);
}

export const RIVALS: { name: string; base: number; growth: number }[] = [
  { name: "Mistrial", base: 28, growth: 0.1 },
  { name: "Lamma(Meta风)", base: 34, growth: 0.11 },
  { name: "DeepSeekr", base: 40, growth: 0.12 },
  { name: "Gogol Gemina", base: 46, growth: 0.12 },
  { name: "Anthropoid Claudia", base: 50, growth: 0.13 },
  { name: "OpenMinds GPT-N", base: 54, growth: 0.14 },
];

export function rivalScores(day: number): { name: string; score: number }[] {
  return RIVALS.map((r) => ({ name: r.name, score: Math.min(97, r.base + r.growth * day) }));
}

export function generateAnnualRivals(ceremonyYear: number): AnnualRankingEntry[] {
  const yearIndex = Math.max(0, ceremonyYear - 2);
  const bump = Math.min(14, yearIndex * 3.5);
  const season = ceremonyYear - 1;
  const templates = [
    { name: `OpenMinds GPT-Y${season}`, studio: "OpenMinds", overall: 80, coding: 79, art: 66, agi: 83, safety: 76, speed: 70, value: 68, strategy: "closed" as const },
    { name: `Claudia-${season}.5 Opus`, studio: "Anthropoid", overall: 79, coding: 82, art: 62, agi: 80, safety: 85, speed: 72, value: 70, strategy: "closed" as const },
    { name: `Gemina-${season} Ultra`, studio: "Gogol Deep", overall: 77, coding: 75, art: 81, agi: 76, safety: 75, speed: 80, value: 74, strategy: "closed" as const },
    { name: `DeepSeekr-R${season}`, studio: "DeepSeekr Lab", overall: 76, coding: 81, art: 50, agi: 79, safety: 70, speed: 78, value: 88, strategy: "open" as const },
    { name: `MidPixel Diffusion v${season}`, studio: "MidPixel", overall: 74, coding: 40, art: 84, agi: 55, safety: 72, speed: 74, value: 76, strategy: "closed" as const },
    { name: `Lamma-${season * 7 + 70}B`, studio: "MetaWind AI", overall: 72, coding: 70, art: 58, agi: 69, safety: 68, speed: 78, value: 84, strategy: "open" as const },
  ];
  return templates.map((t) => ({
    name: t.name,
    studio: t.studio,
    isPlayer: false,
    overall: Math.min(96, Math.round(t.overall + bump)),
    coding: Math.min(97, Math.round(t.coding + bump)),
    art: Math.min(97, Math.round(t.art + bump)),
    agi: Math.min(97, Math.round(t.agi + bump)),
    safety: Math.min(97, Math.round(t.safety + bump)),
    speed: Math.min(97, Math.round(t.speed + bump * 0.8)),
    value: Math.min(97, Math.round(t.value + bump * 0.8)),
    strategy: t.strategy,
  }));
}

// ---------------------------------------------------------------- Employees
export const SURNAMES = ["王", "李", "张", "刘", "陈", "杨", "赵", "黄", "周", "吴", "徐", "孙", "胡", "朱", "高", "林", "何", "郭", "马", "罗", "梁", "宋", "郑", "谢", "韩", "唐", "冯", "于", "董", "萧"];
export const GIVEN = ["小明", "子墨", "雨桐", "嘉怡", "浩然", "思远", "若曦", "天宇", "梓萱", "晨曦", "明哲", "佳琪", "俊杰", "一鸣", "诗涵", "博文", "欣怡", "宇航", "雅婷", "志强", "文轩", "梦琪", "泽宇", "婉清", "云飞"];

export const PERSONALITIES = ["乐天派", "毒舌", "社恐", "热血", "佛系", "完美主义", "话痨", "冷静"];
export const QUIRKS = ["桌上养了三盆仙人掌", "只喝冰美式", "键盘必须是机械轴", "总在白板上画猫", "自带小音箱放 lo-fi", "吃饭必拍照", "口头禅是『理论上可行』", "随身携带 arXiv 打印稿", "养了一只机器人宠物", "开会必带 iPad", "怕 bug 怕得烧香", "能在地铁上调参"];

const ROLE_SPECS: Record<Role, { primary: keyof Stats; secondary: keyof Stats; traits: string[]; faction: Faction[]; specialties: string[] }> = {
  algorithm: { primary: "algorithm", secondary: "creativity", traits: ["theory", "paperfan", "idealist", "grind"], faction: ["academic", "academic", "neutral"], specialties: ["预训练", "强化学习", "优化器", "架构设计"] },
  data: { primary: "data", secondary: "engineering", traits: ["datacleaner", "labeler", "coffee", "grind"], faction: ["neutral", "engineering"], specialties: ["数据清洗", "合成数据", "众包管理", "数据去重"] },
  engineering: { primary: "engineering", secondary: "algorithm", traits: ["engineer", "coffee", "grind", "slacker"], faction: ["engineering", "engineering", "neutral"], specialties: ["分布式训练", "推理加速", "CUDA 算子", "MLOps"] },
  product: { primary: "product", secondary: "creativity", traits: ["hustler", "idealist", "slacker"], faction: ["neutral"], specialties: ["用户研究", "产品定义", "交互设计", "商业化"] },
  safety: { primary: "safety", secondary: "algorithm", traits: ["safetyfirst", "theory", "oss", "paperfan"], faction: ["safety", "safety", "academic"], specialties: ["红队测试", "对齐训练", "偏见审计", "合规"] },
  ops: { primary: "product", secondary: "creativity", traits: ["hustler", "coffee", "oss", "slacker"], faction: ["neutral"], specialties: ["社区运营", "增长投放", "客户成功", "公关危机"] },
};

export function salaryFor(level: number, role: Role): number {
  const base = role === "algorithm" ? 9000 : role === "engineering" ? 8200 : role === "safety" ? 8000 : role === "data" ? 6500 : role === "product" ? 7000 : 5800;
  return Math.round((base * (1 + (level - 1) * 0.35)) / 100) * 100;
}

export function generateEmployee(rng: () => number, id: string, role: Role, level: number, minute: number): Employee {
  const spec = ROLE_SPECS[role];
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const base = 28 + level * 9;
  const s = (v = 0) => Math.max(5, Math.min(99, Math.round(base + v + (rng() - 0.5) * 18)));
  const stats: Stats = {
    algorithm: s(role === "algorithm" ? 14 : -8),
    data: s(role === "data" ? 14 : -8),
    engineering: s(role === "engineering" ? 14 : -4),
    product: s(role === "product" || role === "ops" ? 14 : -10),
    safety: s(role === "safety" ? 16 : -12),
    creativity: s(0),
  };
  stats[spec.primary] = Math.min(99, stats[spec.primary] + 6);
  const t1 = pick(spec.traits);
  let t2 = pick(Object.keys(TRAITS));
  if (t2 === t1) t2 = pick(spec.traits);
  const traits = t1 === t2 ? [t1] : [t1, t2];
  return {
    id,
    name: pick(SURNAMES) + pick(GIVEN),
    role,
    stats,
    level,
    xp: 0,
    energy: 90,
    morale: 75 + Math.round(rng() * 15),
    salaryMonthly: salaryFor(level, role),
    specialty: pick(spec.specialties),
    traits,
    personality: pick(PERSONALITIES),
    quirk: pick(QUIRKS),
    faction: pick(spec.faction),
    assignedProjectId: null,
    activity: "idle",
    activityTicksLeft: 0,
    avatar: { hair: Math.floor(rng() * 6), skin: Math.floor(rng() * 5), shirt: Math.floor(rng() * 6), accessory: Math.floor(rng() * 4) },
    hiredAtMinute: minute,
  };
}

export const XP_PER_LEVEL = (level: number) => 400 + level * 350;

// ---------------------------------------------------------------- Speech
export const SPEECH: Record<string, string[]> = {
  work: ["loss 又降了一点点…", "这个 bug 昨天还不存在", "再跑一个 epoch 就下班", "显存要爆了！", "数据又脏了？！", "理论上可行。", "先 commit 再说"],
  paper: ["这篇论文太妙了！", "又一个 SOTA？", "引用量爆炸…", "我要复现一下"],
  conference: ["我在 NeurIPS 排队合影", "认识了个大佬！", "会场咖啡真难喝"],
  share: ["大家听我讲两句…", "这个技巧超好用", "PPT 终于做完了"],
  slack: ["摸鱼使我快乐", "老板不在，嘿嘿", "刷会儿推特", "咖啡续命中…", "研究一下猫咪视频"],
  tired: ["好困…", "让我睡会…", "我已经三天没回家了", "眼前出现了 loss 曲线…"],
  upset: ["我想辞职…", "又加班？", "工资够买一张显卡吗", "猎头在私聊我了"],
  happy: ["今天状态爆棚！", "公司前途无量！", "这模型有戏！"],
};

export const MODEL_NAME_PARTS = {
  prefix: ["Nova", "Aether", "Pixel", "Orion", "Luna", "Atlas", "Zeta", "Echo", "Mochi", "Kiwi", "Helix", "Quark", "Sakura", "Titan", "Neko"],
  suffix: ["GPT", "Mind", "Net", "Forge", "-7B", "-72B", "Pro", "Ultra", "Lite", "Ω", "-X", "Chat", "Coder"],
};
