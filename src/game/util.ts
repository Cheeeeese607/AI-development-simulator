import type { Employee, GameState, Project, ResearchLogEntry } from "./types";

export const MIN_PER_DAY = 1440;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** deterministic RNG stored in state (mutates state.rngSeed) */
export function rnd(state: GameState): number {
  state.rngSeed = (state.rngSeed + 0x6d2b79f5) >>> 0;
  let t = state.rngSeed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rndInt(state: GameState, lo: number, hi: number): number {
  return lo + Math.floor(rnd(state) * (hi - lo + 1));
}

export function pickOne<T>(state: GameState, arr: readonly T[]): T {
  return arr[Math.floor(rnd(state) * arr.length)];
}

export function newId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}${state.nextId}`;
}

export const BASE_STORAGE_TB = 2;

export const dayOf = (minutes: number) => Math.floor(minutes / MIN_PER_DAY) + 1;
export const hourOf = (minutes: number) => Math.floor((minutes % MIN_PER_DAY) / 60);
export const minuteOfHour = (minutes: number) => minutes % 60;
/** 0 = Monday */
export const weekdayOf = (minutes: number) => (dayOf(minutes) - 1) % 7;
export const WEEKDAY_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

export function calendarOf(minutes: number): {
  year: number;
  month: number;
  dayOfMonth: number;
  dayOfYear: number;
  weekday: number;
} {
  const d = Math.max(0, dayOf(minutes) - 1);
  const year = Math.floor(d / 360) + 1;
  const dayOfYear = d % 360;
  const month = Math.floor(dayOfYear / 30) + 1;
  const dayOfMonth = (dayOfYear % 30) + 1;
  const weekday = d % 7;
  return { year, month, dayOfMonth, dayOfYear, weekday };
}

export function formatClock(minutes: number): string {
  const h = hourOf(minutes);
  const m = minuteOfHour(minutes);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDate(minutes: number): string {
  const cal = calendarOf(minutes);
  return `第${cal.year}年 ${cal.month}月${cal.dayOfMonth}日 ${WEEKDAY_NAMES[cal.weekday]}`;
}

export function fmtMoney(n: number): string {
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${Math.round(a).toLocaleString("en-US")}`;
}

export function addLog(state: GameState, type: ResearchLogEntry["type"], title: string, detail: string, highlight = false): void {
  state.log.unshift({ id: newId(state, "log"), minute: state.totalMinutes, type, title, detail, highlight });
  if (state.log.length > 200) state.log.length = 200;
}

export function toast(state: GameState, text: string, kind: "info" | "good" | "bad" = "info"): void {
  state.toasts.push({ id: newId(state, "t"), text, kind });
  if (state.toasts.length > 6) state.toasts.shift();
}

export function getEmployee(state: GameState, id: string | null | undefined): Employee | undefined {
  return id ? state.employees.find((e) => e.id === id) : undefined;
}

export function getProject(state: GameState, id: string | null | undefined): Project | undefined {
  return id ? state.projects.find((p) => p.id === id) : undefined;
}

export function projectTeam(state: GameState, p: Project): Employee[] {
  return p.assignedEmployeeIds.map((id) => getEmployee(state, id)).filter((e): e is Employee => !!e);
}

export function removeEmployee(state: GameState, id: string): void {
  state.employees = state.employees.filter((e) => e.id !== id);
  for (const p of state.projects) p.assignedEmployeeIds = p.assignedEmployeeIds.filter((x) => x !== id);
}

export function totalTflops(state: GameState): number {
  return state.compute.ownedRacks.reduce((s, r) => s + r.tflops, 0) + state.compute.cloudRentals.reduce((s, r) => s + r.tflops, 0);
}

export function maxTeam(level: number): number {
  return [0, 4, 7, 10, 14, 20][level] ?? 20;
}

export function maxSlots(level: number): number {
  return [0, 2, 3, 4, 5, 6][level] ?? 6;
}

export function totalDataTB(state: GameState): number {
  return state.datasets.reduce((s, d) => s + d.sizeTB, 0) + state.dataGB / 1000;
}

export function totalStorageTB(state: GameState): number {
  return (
    BASE_STORAGE_TB +
    state.compute.ownedRacks.reduce((s, r) => s + (r.storageTB ?? 0), 0) +
    state.compute.cloudRentals.reduce((s, r) => s + (r.storageTB ?? 0), 0)
  );
}

export function usedStorageTB(state: GameState): number {
  const modelStorage = state.releasedModels
    .filter((m) => m.status !== "retired")
    .reduce((s, m) => s + (m.storageTB ?? 0), 0);
  return totalDataTB(state) + modelStorage;
}

export function freeStorageTB(state: GameState): number {
  return Math.max(0, totalStorageTB(state) - usedStorageTB(state));
}

export function monthlyPayroll(state: GameState): number {
  return state.employees.reduce((s, e) => s + e.salaryMonthly, 0);
}

export function dailyPayroll(state: GameState): number {
  return monthlyPayroll(state) / 30;
}

export function dailyCloud(state: GameState): number {
  return state.compute.cloudRentals.reduce((s, r) => s + r.ratePerDay, 0);
}

export function dailyPower(state: GameState): number {
  return state.compute.ownedRacks.reduce((s, r) => s + r.powerPerDay, 0);
}

export function dailyRevenueTotal(state: GameState): number {
  return state.releasedModels
    .filter((m) => m.status !== "retired")
    .reduce((s, m) => s + m.revenue.a + m.revenue.b + m.revenue.c, 0);
}

export interface EightMetricsInput {
  coding: number;
  art: number;
  agi: number;
  knowledge: number;
  usability: number;
  safety: number;
  speed: number;
  value: number;
}

/** Shared 8-metric overall score formula used by both player benchmarks and NPC models. */
export function computeOverallScore(m: EightMetricsInput): number {
  const weighted =
    0.18 * m.coding +
    0.1 * m.art +
    0.18 * m.agi +
    0.16 * m.knowledge +
    0.1 * m.usability +
    0.1 * m.safety +
    0.09 * m.speed +
    0.09 * m.value;
  const sorted = [m.coding, m.art, m.agi, m.knowledge, m.usability, m.safety, m.speed, m.value].sort((a, b) => b - a);
  const top2 = (sorted[0] + sorted[1]) / 2;
  return clamp(Math.round(0.7 * weighted + 0.3 * top2), 5, 100);
}
