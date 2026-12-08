export const SAVE_VERSION = 5;

export type Difficulty = "easy" | "normal" | "hard";

export type Role = "algorithm" | "data" | "engineering" | "product" | "safety" | "ops";
export type Faction = "academic" | "engineering" | "safety" | "neutral";
export type Activity = "idle" | "work" | "paper" | "conference" | "share" | "slack" | "offduty";
export type Track = "flagship" | "side" | "hidden";
export type Architecture = "transformer" | "moe" | "diffusion" | "multimodal" | "agent" | "embodied";
export type Focus = "coding" | "art" | "agi" | "general" | "enterprise" | "safety";
export type Phase = "data" | "training" | "eval_ready" | "benchmarked";
export type ReleaseStrategy = "closed" | "open" | "open_then_closed" | "academic";
export type TechRoute = "scaling" | "alignment" | "opensource" | "vertical";
export type DatasetSource = "public" | "self" | "purchased" | "feedback";
export type Tier = "D" | "C" | "B" | "A" | "S" | "S+";

export interface Stats {
  algorithm: number;
  data: number;
  engineering: number;
  product: number;
  safety: number;
  creativity: number;
}

export interface Avatar {
  hair: number;
  skin: number;
  shirt: number;
  accessory: number;
}

export interface Employee {
  id: string;
  name: string;
  role: Role;
  stats: Stats;
  level: number;
  xp: number;
  energy: number;
  morale: number;
  salaryMonthly: number;
  specialty: string;
  /** trait ids from catalog TRAITS, used for synergies */
  traits: string[];
  personality: string;
  quirk: string;
  faction: Faction;
  assignedProjectId: string | null;
  activity: Activity;
  activityTicksLeft: number;
  avatar: Avatar;
  speech?: string;
  speechUntil?: number;
  hiredAtMinute: number;
  vacationUntil?: number;
}

export interface Dataset {
  id: string;
  name: string;
  source: DatasetSource;
  sizeTB: number;
  quality: number;
  diversity: number;
  bias: number;
  freshness: number;
  legalRisk: number;
  domain: Focus | "mixed";
}

export interface OwnedRack {
  id: string;
  hwId: string;
  name: string;
  tflops: number;
  storageTB: number;
  powerPerDay: number;
}

export interface PendingOrder {
  id: string;
  hwId: string;
  name: string;
  price: number;
  deliverAtMinute: number;
}

export interface CloudRental {
  id: string;
  hwId: string;
  name: string;
  tflops: number;
  storageTB: number;
  ratePerDay: number;
}

export interface ComputeState {
  ownedRacks: OwnedRack[];
  pendingOrders: PendingOrder[];
  cloudRentals: CloudRental[];
  marketPriceMultiplier: number;
  marketQueueDays: number;
  marketNews: string;
}

export interface LossPoint {
  step: number;
  trainLoss: number;
  valLoss: number;
}

export interface ProjectLiveStats {
  coding: number;
  art: number;
  agi: number;
  knowledge: number;
  usability: number;
  safety: number;
  speed: number;
  value: number;
}

export interface BenchmarkResult {
  coding: number;
  art: number;
  agi: number;
  knowledge: number;
  usability: number;
  safety: number;
  speed: number;
  value: number;
  overall: number;
  tier: Tier;
  rivalBeat: number;
  hallucination: number;
}

export interface Project {
  id: string;
  track: Track;
  blueprintId: string;
  name: string;
  codename: string;
  architecture: Architecture;
  focus: Focus;
  phase: Phase;
  /** 0-100 within current phase */
  progress: number;
  dataWork: number;
  trainWork: number;
  assignedEmployeeIds: string[];
  datasetIds: string[];
  allocatedTflops: number;
  lossHistory: LossPoint[];
  sampleOutputs: string[];
  incidents: string[];
  startedAtMinute: number;
  qualityAccum: number;
  dataScore: number;
  safetyAccum: number;
  overfit: number;
  speedBoostUntil?: number;
  cfSum: number;
  cfN: number;
  liveStats: ProjectLiveStats;
  lastStatGain?: { key: keyof ProjectLiveStats; amount: number; minute: number };
  benchmarkResult?: BenchmarkResult;
  seed: number;
}

export interface Revenue {
  a: number;
  b: number;
  c: number;
}

export interface ReleasedModel {
  id: string;
  name: string;
  track: Track;
  architecture: Architecture;
  focus: Focus;
  releaseStrategy: ReleaseStrategy;
  releasedAtMinute: number;
  status: "active" | "retired";
  retiredAtMinute?: number;
  servingTflops: number;
  storageTB: number;
  metrics: BenchmarkResult;
  tier: Tier;
  techScore: number;
  userScore: number;
  hallucinationRate: number;
  regulatoryImpact: number;
  headlines: string[];
  userComments: string[];
  revenue: Revenue;
  baseRevenue: Revenue;
  lifeDays: number;
  totalEarned: number;
  /** 0..1 freshness multiplier */
  decay: number;
  suspendedUntil?: number;
  converted?: boolean;
}

export interface AnnualRankingEntry {
  name: string;
  studio: string;
  isPlayer: boolean;
  modelId?: string;
  overall: number;
  coding: number;
  art: number;
  agi: number;
  safety: number;
  speed: number;
  value: number;
  strategy?: ReleaseStrategy;
}

export interface NpcModel {
  id: string;
  name: string;
  studio: string;
  releasedAtDay: number;
  releasedYear: number;
  strategy: ReleaseStrategy;
  coding: number;
  art: number;
  agi: number;
  knowledge: number;
  usability: number;
  safety: number;
  speed: number;
  value: number;
  overall: number;
  highlight?: string;
}

export interface RivalStudioState {
  id: string;
  studio: string;
  iteration: number;
  nextReleaseDay: number;
  lastOverall: number;
}

export interface AwardResult {
  id: string;
  title: string;
  icon: string;
  winnerName: string;
  winnerStudio: string;
  winnerScore: number;
  playerOutcome: "winner" | "nominee" | "none";
  playerModelName?: string;
  playerRank?: number;
  cashBonus: number;
  repBonus: number;
  techRepBonus?: number;
  regDelta?: number;
}

export interface AnnualAwardsRecord {
  year: number;
  themeTitle?: string;
  topRanking: AnnualRankingEntry[];
  awards: AwardResult[];
  totalCash: number;
  totalRep: number;
  summary: string;
}

export interface EventChoice {
  id: string;
  label: string;
  hint: string;
}

export interface PendingEvent {
  id: string;
  eventId: string;
  category: string;
  title: string;
  text: string;
  speaker: string;
  choices: EventChoice[];
  /** context such as employee id / project id */
  ctx: Record<string, string>;
}

export interface ResearchLogEntry {
  id: string;
  minute: number;
  type: "milestone" | "release" | "disaster" | "event" | "team" | "business";
  title: string;
  detail: string;
  highlight?: boolean;
}

export interface DailyFinanceRecord {
  day: number;
  revenueA: number;
  revenueB: number;
  revenueC: number;
  payroll: number;
  cloud: number;
  power: number;
  net: number;
}

export interface ReleaseReport {
  modelId: string;
}

export interface Settings {
  sound: boolean;
}

export interface StockHistoryPoint {
  day: number;
  price: number;
  changePct: number;
  reason?: string;
}

export interface StockNewsItem {
  id: string;
  day: number;
  minute: number;
  title: string;
  impactPct: number;
  kind: "good" | "bad" | "neutral";
}

export interface StockMarketState {
  listed: boolean;
  ticker: string;
  listedAtDay: number;
  price: number;
  prevPrice: number;
  fairValue: number;
  sentiment: number;
  totalShares: number;
  ownedShares: number;
  avgBuyPrice: number;
  realizedPnl: number;
  history: StockHistoryPoint[];
  news: StockNewsItem[];
}

export interface GameState {
  version: number;
  difficulty: Difficulty;
  companyName: string;
  level: number;
  techRoute: TechRoute | null;
  funds: number;
  reputation: number;
  techCommunityRep: number;
  userRep: number;
  regulatoryRisk: number;
  fundingRound: number;
  totalMinutes: number;
  speed: number;
  nightFastForward: boolean;
  schedule: { startHour: number; endHour: number; workWeekends: boolean };
  employees: Employee[];
  datasets: Dataset[];
  compute: ComputeState;
  projects: Project[];
  releasedModels: ReleasedModel[];
  rivalStudios: RivalStudioState[];
  npcModels: NpcModel[];
  candidates: Employee[];
  candidatesRefreshDay: number;
  pendingEvent: PendingEvent | null;
  eventCooldownDay: number;
  log: ResearchLogEntry[];
  finance: DailyFinanceRecord[];
  lastDayNet: number;
  pendingReport: ReleaseReport | null;
  awardHistory: AnnualAwardsRecord[];
  pendingAwards: AnnualAwardsRecord | null;
  lastAwardYear: number;
  lastPayrollMonthKey: string;
  rngSeed: number;
  nextId: number;
  flags: Record<string, boolean>;
  dataGB: number;
  stock: StockMarketState;
  toasts: { id: string; text: string; kind: "info" | "good" | "bad" }[];
}
