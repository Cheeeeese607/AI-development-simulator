import { useRef, useState } from "react";
import { api, type AuthUser, type CloudSaveMeta } from "../api/client";
import { PixelAvatar } from "../canvas/PixelAvatar";
import {
  DATASET_OFFERS,
  DIFFICULTY_INFO,
  FACTION_LABEL,
  FUNDING,
  HARDWARE,
  LEVELS,
  ROLE_INFO,
  ROUTES,
  SCHEDULE_PRESETS,
  SYNERGIES,
  TRACK_INFO,
  TRAITS,
  activeSynergies,
  getAnnualTheme,
} from "../game/catalog";
import { servingTflops, trainingTflops, usedTflops } from "../game/engine";
import { STRATEGY_INFO, predictSchedule } from "../game/formulas";
import { buildSavePayload, validateAndMigrateSave } from "../game/save";
import { STOCK_FEE_RATE } from "../game/stock";
import type { GameState, TechRoute } from "../game/types";
import {
  BASE_STORAGE_TB,
  calendarOf,
  dailyCloud,
  dailyPower,
  dailyRevenueTotal,
  dayOf,
  fmtMoney,
  formatClock,
  formatDate,
  freeStorageTB,
  getProject,
  maxTeam,
  monthlyPayroll,
  totalStorageTB,
  totalTflops,
  usedStorageTB,
} from "../game/util";
import { PxIcon, type PxIconName } from "./PixelIcons";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";

export type FacilityTab =
  | "staff"
  | "recruit"
  | "compute"
  | "data"
  | "models"
  | "ranking"
  | "company"
  | "stock"
  | "log"
  | "settings";

interface FacilityDrawerProps {
  tab: FacilityTab;
  state: GameState;
  user: AuthUser | null;
  googleEnabled: boolean;
  cloudSaves: CloudSaveMeta[];
  saveLabel: string;
  soundOn: boolean;
  pauseOnMenu: boolean;
  onChangeTab: (tab: FacilityTab) => void;
  onClose: () => void;
  onAssignProject: (empId: string, projectId: string | null) => void;
  onTriggerAction: (empId: string, action: "paper" | "conference" | "share" | "slack") => void;
  onUpdateSchedule: (sch: { startHour: number; endHour: number; workWeekends: boolean }) => void;
  onHire: (candId: string) => void;
  onFire: (empId: string) => void;
  onRefreshCandidates: () => void;
  onBuyHardware: (hwId: string) => void;
  onRentCloud: (hwId: string) => void;
  onCancelCloud: (rentalId: string) => void;
  onAcquireDataset: (offerId: string) => void;
  onDeleteDataset: (datasetId: string) => void;
  onRetireModel: (modelId: string) => void;
  onUpgradeCompany: () => void;
  onSelectRoute: (route: TechRoute) => void;
  onAcceptFunding: () => void;
  onBuyStock: (shares: number) => void;
  onSellStock: (shares: number) => void;
  onSetSpeed: (s: number) => void;
  onToggleNightFF: () => void;
  onToggleSound: () => void;
  onTogglePauseOnMenu: () => void;
  onManualSaveLocal: () => void;
  onAuthChange: (user: AuthUser | null) => Promise<void>;
  onSaveToCloud: (slotId: string) => Promise<void>;
  onLoadFromCloud: (slotId: string) => Promise<void>;
  onDeleteCloud: (slotId: string) => Promise<void>;
  onImportState: (st: GameState) => void;
  onReturnToTitle: () => void;
}

const AWARD_ICON: Record<string, PxIconName> = {
  best_overall: "trophy",
  best_coding: "code",
  best_art: "art",
  best_agi: "brain",
  best_safety: "shield",
  best_speed: "speed",
  best_value: "money",
  best_oss: "bolt",
};

type RankSortKey = "overall" | "coding" | "art" | "agi" | "safety" | "speed" | "value";
const RANK_SORT_TABS: { key: RankSortKey; label: string }[] = [
  { key: "overall", label: "综合榜" },
  { key: "coding", label: "编程" },
  { key: "art", label: "艺术" },
  { key: "agi", label: "AGI" },
  { key: "safety", label: "安全" },
  { key: "speed", label: "速度" },
  { key: "value", label: "性价比" },
];

export function FacilityDrawer({
  tab,
  state,
  user,
  googleEnabled,
  cloudSaves,
  saveLabel,
  soundOn,
  pauseOnMenu,
  onChangeTab,
  onClose,
  onAssignProject,
  onTriggerAction,
  onUpdateSchedule,
  onHire,
  onFire,
  onRefreshCandidates,
  onBuyHardware,
  onRentCloud,
  onCancelCloud,
  onAcquireDataset,
  onDeleteDataset,
  onRetireModel,
  onUpgradeCompany,
  onSelectRoute,
  onAcceptFunding,
  onBuyStock,
  onSellStock,
  onSetSpeed,
  onToggleNightFF,
  onToggleSound,
  onTogglePauseOnMenu,
  onManualSaveLocal,
  onAuthChange,
  onSaveToCloud,
  onLoadFromCloud,
  onDeleteCloud,
  onImportState,
  onReturnToTitle,
}: FacilityDrawerProps) {
  const [uname, setUname] = useState("");
  const [pwd, setPwd] = useState("");
  const [authErr, setAuthErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);

  const [showSchedule, setShowSchedule] = useState(false);
  const [rankSort, setRankSort] = useState<RankSortKey>("overall");
  const [tradeShares, setTradeShares] = useState<string>("100");
  const [startH, setStartH] = useState(state.schedule.startHour);
  const [endH, setEndH] = useState(state.schedule.endHour);
  const [weekends, setWeekends] = useState(state.schedule.workWeekends);
  const pred = predictSchedule(startH, endH, weekends);

  const tabs: { id: FacilityTab; icon: PxIconName; label: string }[] = [
    { id: "staff", icon: "staff", label: "员工" },
    { id: "recruit", icon: "recruit", label: "招募" },
    { id: "compute", icon: "compute", label: "机房" },
    { id: "data", icon: "data", label: "数据" },
    { id: "models", icon: "models", label: "模型" },
    { id: "ranking", icon: "ranking", label: "榜单" },
    { id: "company", icon: "company", label: "公司" },
    { id: "stock", icon: "stock", label: "股市" },
    { id: "log", icon: "log", label: "日志" },
    { id: "settings", icon: "settings", label: "设置" },
  ];

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) {
      setAuthErr("请先完成人机验证");
      return;
    }
    setAuthErr(null);
    setBusy(true);
    try {
      const res = await api.login(uname.trim(), pwd, turnstileToken);
      await onAuthChange(res.user);
      setPwd("");
    } catch (err) {
      setAuthErr(err instanceof Error ? err.message : "登录失败");
    } finally {
      turnstileRef.current?.reset();
      setTurnstileToken(null);
      setBusy(false);
    }
  };

  const handleExportJson = () => {
    const payload = buildSavePayload(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.companyName}-day${dayOf(state.totalMinutes)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const migrated = validateAndMigrateSave(parsed);
      onImportState(migrated);
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "导入存档失败");
    }
  };

  const currentTeamSyns = activeSynergies(state.employees);
  const nextLv = LEVELS.find((l) => l.level === state.level + 1);
  const nextFund = FUNDING[state.fundingRound];

  const tflopsAll = totalTflops(state);
  const tflopsTrain = trainingTflops(state);
  const tflopsServe = servingTflops(state);
  const tflopsUsed = usedTflops(state);
  const storageAll = totalStorageTB(state);
  const storageUsed = usedStorageTB(state);
  const storageFree = freeStorageTB(state);

  const activeModels = state.releasedModels.filter((m) => m.status !== "retired");
  const retiredModels = state.releasedModels.filter((m) => m.status === "retired");
  const currentCal = calendarOf(state.totalMinutes);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-1.5 sm:p-4">
      <div className="px-box bg-[#fdf6e3] w-full max-w-5xl h-[92dvh] sm:h-[88dvh] flex flex-col overflow-hidden">
        {/* Single-Row Scrollable Tabs Header */}
        <div className="border-b-2 border-[#1e1b2e] bg-[#f4ebd0] p-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-nowrap min-w-0">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={`px-btn px-2.5 py-1 text-xs shrink-0 flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.id ? "bg-amber-400" : "bg-white"
                }`}
              >
                <PxIcon name={t.icon} size={13} />
                <span>{t.label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} className="px-btn px-2.5 py-1 text-xs bg-rose-500 text-white shrink-0 flex items-center gap-1">
            <PxIcon name="close" size={11} />
            <span className="hidden sm:inline">返回</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-3.5 space-y-3.5">
          {/* 1. STAFF MANAGEMENT */}
          {tab === "staff" && (
            <>
              <div className="border-2 border-[#1e1b2e] bg-white p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <h3 className="font-black text-sm sm:text-base">
                    在职团队 ({state.employees.length}/{maxTeam(state.level)} 人)
                  </h3>
                  <div className="text-[#5b5570] tabular-nums mt-0.5">
                    每月 1 日发薪 · 下月预计：<b>{fmtMoney(monthlyPayroll(state))}</b>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStartH(state.schedule.startHour);
                      setEndH(state.schedule.endHour);
                      setWeekends(state.schedule.workWeekends);
                      setShowSchedule((v) => !v);
                    }}
                    className="px-btn px-2.5 py-1.5 bg-amber-200 tabular-nums flex items-center gap-1.5"
                  >
                    <PxIcon name="clock" size={13} />
                    <span>
                      考勤 {String(state.schedule.startHour).padStart(2, "0")}:00-{String(state.schedule.endHour).padStart(2, "0")}:00
                      {state.schedule.workWeekends ? " 无休" : ""}
                    </span>
                  </button>
                  <button type="button" onClick={() => onChangeTab("recruit")} className="px-btn px-2.5 py-1.5 bg-emerald-400 flex items-center gap-1">
                    <PxIcon name="plus" size={11} />
                    <span>招募</span>
                  </button>
                </div>
              </div>

              {showSchedule && (
                <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-3 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm flex items-center gap-1.5">
                      <PxIcon name="clock" size={14} />
                      <span>上下班考勤设置</span>
                    </span>
                    <button type="button" onClick={() => setShowSchedule(false)} className="px-btn px-2 py-0.5 bg-white">
                      收起
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {SCHEDULE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setStartH(p.start);
                          setEndH(p.end);
                          setWeekends(p.weekends);
                        }}
                        className="px-btn py-1 bg-white hover:bg-amber-200"
                        title={p.desc}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white border-2 border-[#1e1b2e] p-2.5">
                    <label className="flex items-center justify-between gap-2">
                      <span>上班 {String(startH).padStart(2, "0")}:00</span>
                      <input
                        type="range"
                        min={0}
                        max={22}
                        value={startH}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setStartH(v);
                          if (endH <= v) setEndH(Math.min(24, v + 1));
                        }}
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2">
                      <span>下班 {String(endH).padStart(2, "0")}:00</span>
                      <input
                        type="range"
                        min={startH + 1}
                        max={24}
                        value={endH}
                        onChange={(e) => setEndH(Number(e.target.value))}
                      />
                    </label>
                    <label className="flex items-center gap-2 font-bold">
                      <input type="checkbox" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} />
                      <span>周末加班</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <div>
                      每天 {pred.hours}h · 周 {pred.weeklyHours}h · 最低精力{" "}
                      <b className={pred.minEnergy < 25 ? "text-red-600" : "text-emerald-700"}>{pred.minEnergy}%</b> · 效率{" "}
                      <b>{(pred.efficiency * 100).toFixed(0)}%</b> · 日士气{" "}
                      <b className={pred.moraleDaily < 0 ? "text-red-600" : "text-emerald-700"}>
                        {pred.moraleDaily >= 0 ? "+" : ""}
                        {pred.moraleDaily.toFixed(1)}
                      </b>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateSchedule({ startHour: startH, endHour: endH, workWeekends: weekends });
                        setShowSchedule(false);
                      }}
                      className="px-btn px-4 py-1.5 bg-emerald-400"
                    >
                      应用考勤制度
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {state.employees.map((e) => {
                  const role = ROLE_INFO[e.role];
                  const proj = getProject(state, e.assignedProjectId);
                  return (
                    <div key={e.id} className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-2 text-xs">
                      <div className="flex items-start gap-2.5">
                        <PixelAvatar employee={e} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-black text-sm">{e.name}</span>
                              <span className="text-[10px] px-1.5 text-white border border-[#1e1b2e]" style={{ backgroundColor: role.color }}>
                                {role.label} Lv.{e.level}
                              </span>
                              <span className="text-[10px] px-1 border border-[#1e1b2e] bg-slate-100">{FACTION_LABEL[e.faction]}</span>
                            </div>
                            <button
                              type="button"
                              disabled={state.employees.length <= 1}
                              onClick={() => onFire(e.id)}
                              className="px-btn px-2 py-0.5 bg-rose-100 text-rose-800 text-[11px]"
                            >
                              辞退
                            </button>
                          </div>
                          <div className="text-[11px] text-[#5b5570] mt-0.5">
                            {e.personality} · {e.specialty} · 月薪 {fmtMoney(e.salaryMonthly)}
                          </div>
                          <div className="text-[11px] font-bold text-indigo-800">
                            特性：{e.traits.map((t) => TRAITS[t]?.label ?? t).join(" + ")}
                          </div>
                          <div className="text-[11px] tabular-nums mt-0.5 text-[#1e1b2e]">
                            算{e.stats.algorithm} · 数{e.stats.data} · 工{e.stats.engineering} · 产{e.stats.product} · 安{e.stats.safety} · 创{e.stats.creativity}
                          </div>
                          <div className="grid grid-cols-2 gap-2 mt-1.5 tabular-nums text-[11px]">
                            <div>
                              <div className="flex justify-between"><span>精力</span><span>{Math.round(e.energy)}%</span></div>
                              <div className="h-1.5 bg-slate-200 border border-[#1e1b2e]">
                                <div className={`h-full ${e.energy < 25 ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.round(e.energy)}%` }} />
                              </div>
                            </div>
                            <div>
                              <div className="flex justify-between"><span>士气</span><span>{Math.round(e.morale)}%</span></div>
                              <div className="h-1.5 bg-slate-200 border border-[#1e1b2e]">
                                <div className={`h-full ${e.morale < 30 ? "bg-orange-500" : "bg-sky-500"}`} style={{ width: `${Math.round(e.morale)}%` }} />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-1.5 border-t border-slate-200 flex flex-wrap items-center gap-1">
                        {state.projects
                          .filter((p) => p.phase === "data" || p.phase === "training")
                          .map((p) => {
                            const active = proj?.id === p.id;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => onAssignProject(e.id, active ? null : p.id)}
                                className={`px-btn px-2 py-0.5 text-[11px] flex items-center gap-1 ${active ? "bg-emerald-400" : "bg-slate-50"}`}
                              >
                                {active && <PxIcon name="check" size={10} />}
                                <span>{p.codename}</span>
                              </button>
                            );
                          })}
                        <button type="button" onClick={() => onTriggerAction(e.id, "paper")} className="px-btn px-2 py-0.5 text-[11px] bg-indigo-100">
                          读论文
                        </button>
                        <button type="button" onClick={() => onTriggerAction(e.id, "conference")} className="px-btn px-2 py-0.5 text-[11px] bg-pink-100">
                          参会($1.5K)
                        </button>
                        <button type="button" onClick={() => onTriggerAction(e.id, "share")} className="px-btn px-2 py-0.5 text-[11px] bg-amber-100">
                          内部分享
                        </button>
                        <button type="button" onClick={() => onTriggerAction(e.id, "slack")} className="px-btn px-2 py-0.5 text-[11px] bg-sky-100">
                          摸鱼
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* 2. EMPLOYEE RECRUITMENT */}
          {tab === "recruit" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-base">
                    人才招募 ({state.employees.length}/{maxTeam(state.level)} 人)
                  </h3>
                  <p className="text-xs text-[#5b5570]">每周一自动刷新简历，高声望可吸引高等级专家。</p>
                </div>
                <button type="button" onClick={onRefreshCandidates} className="px-btn px-3 py-1.5 text-xs bg-amber-300 flex items-center gap-1.5">
                  <PxIcon name="recruit" size={13} />
                  <span>猎头急招 ($1,000)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {state.candidates.map((c) => {
                  const signFee = Math.round(c.salaryMonthly * 0.5);
                  const role = ROLE_INFO[c.role];
                  return (
                    <div key={c.id} className="border-2 border-[#1e1b2e] bg-white p-2.5 flex flex-col justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <PixelAvatar employee={c} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-sm">{c.name}</span>
                            <span className="text-[10px] px-1.5 text-white border border-[#1e1b2e]" style={{ backgroundColor: role.color }}>
                              {role.label} Lv.{c.level}
                            </span>
                            <span className="text-[10px] px-1 border border-[#1e1b2e] bg-slate-100">{FACTION_LABEL[c.faction]}</span>
                          </div>
                          <div className="text-[11px] text-[#5b5570] mt-0.5">{c.personality} · {c.specialty} · {c.quirk}</div>
                          <div className="text-[11px] font-bold text-indigo-800 mt-0.5">
                            特性：{c.traits.map((t) => TRAITS[t]?.label ?? t).join(" + ")}
                          </div>
                          <div className="text-[11px] tabular-nums mt-1 text-[#1e1b2e]">
                            算{c.stats.algorithm} / 数{c.stats.data} / 工{c.stats.engineering} / 产{c.stats.product} / 安{c.stats.safety} / 创{c.stats.creativity}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-200 text-xs tabular-nums">
                        <span>签约费 <b>{fmtMoney(signFee)}</b> · 月薪 {fmtMoney(c.salaryMonthly)}</span>
                        <button
                          type="button"
                          onClick={() => onHire(c.id)}
                          disabled={state.employees.length >= maxTeam(state.level) || state.funds < signFee}
                          className="px-btn px-3 py-1 bg-emerald-400 text-xs"
                        >
                          录用
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-3 space-y-2">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name="bolt" size={14} />
                  <span>团队组合加成</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {SYNERGIES.map((s) => {
                    const wholeTeamHas = currentTeamSyns.some((x) => x.id === s.id);
                    return (
                      <div key={s.id} className={`border border-[#1e1b2e] p-1.5 ${wholeTeamHas ? "bg-amber-200" : "bg-white"}`}>
                        <span className="font-black">{s.name}：</span>
                        <span>{s.desc}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* 3. COMPUTE & STORAGE SERVER ROOM */}
          {tab === "compute" && (
            <>
              <div className="border-2 border-[#1e1b2e] bg-[#141222] text-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div>
                  <div className="text-amber-300 font-black text-sm flex items-center gap-1.5">
                    <PxIcon name="compute" size={15} />
                    <span>算力与存储机房</span>
                  </div>
                  <div className="text-slate-300 mt-1 flex items-center gap-1.5">
                    <PxIcon name="news" size={12} />
                    <span>{state.compute.marketNews}</span>
                  </div>
                </div>
                <div className="text-right space-y-0.5">
                  <div>
                    算力：<b>{tflopsUsed}/{tflopsAll} TF</b> <span className="text-slate-400">(研发 {tflopsTrain} + 模型服务 {tflopsServe})</span>
                  </div>
                  <div>
                    存储：<b>{storageUsed.toFixed(1)}/{storageAll} TB</b> <span className="text-slate-400">(含内置 {BASE_STORAGE_TB}TB)</span> · 倍率 <b>{state.compute.marketPriceMultiplier}x</b>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-1.5 text-xs">
                  <div className="font-black flex items-center gap-1.5">
                    <PxIcon name="company" size={13} />
                    <span>自建机柜 ({state.compute.ownedRacks.length} 台 · 电费 {fmtMoney(dailyPower(state))}/天)</span>
                  </div>
                  {state.compute.ownedRacks.map((r) => (
                    <div key={r.id} className="bg-slate-50 border border-slate-200 px-2 py-1 flex justify-between tabular-nums">
                      <span>{r.name}</span>
                      <span>
                        {r.tflops > 0 ? `${r.tflops} TF · ` : ""}+{r.storageTB} TB · ${r.powerPerDay}/天
                      </span>
                    </div>
                  ))}
                  {state.compute.pendingOrders.map((o) => (
                    <div key={o.id} className="bg-amber-50 border border-amber-400 px-2 py-1 flex justify-between tabular-nums">
                      <span className="flex items-center gap-1"><PxIcon name="truck" size={12} /> 运输中：{o.name}</span>
                      <span>第{dayOf(o.deliverAtMinute)}天送达</span>
                    </div>
                  ))}
                </div>

                <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-1.5 text-xs">
                  <div className="font-black flex items-center gap-1.5">
                    <PxIcon name="cloud" size={13} />
                    <span>云节点租用 ({state.compute.cloudRentals.length} · 租金 {fmtMoney(dailyCloud(state))}/天)</span>
                  </div>
                  {state.compute.cloudRentals.length === 0 ? (
                    <div className="text-[#5b5570] py-2">暂无云租用节点</div>
                  ) : (
                    state.compute.cloudRentals.map((c) => (
                      <div key={c.id} className="bg-sky-50 border border-sky-300 px-2 py-1 flex items-center justify-between tabular-nums">
                        <span>{c.name} ({c.tflops} TF · +{c.storageTB} TB · {fmtMoney(c.ratePerDay)}/天)</span>
                        <button type="button" onClick={() => onCancelCloud(c.id)} className="px-btn px-2 py-0.5 bg-white text-[11px]">
                          退订
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {(["own", "storage", "cloud"] as const).map((group) => {
                const list = HARDWARE.filter((h) => h.kind === group);
                const icon: PxIconName = group === "own" ? "compute" : group === "storage" ? "storage" : "cloud";
                const title = group === "own" ? "采购自建 GPU 机柜" : group === "storage" ? "扩容机房存储阵列" : "租用弹性云算力";
                return (
                  <div key={group} className="space-y-2">
                    <h4 className="font-black text-sm flex items-center gap-1.5">
                      <PxIcon name={icon} size={14} />
                      <span>{title}</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {list.map((hw) => {
                        const locked = state.level < hw.unlockLevel;
                        const mult = hw.kind === "storage" ? 1 : hw.kind === "own" ? state.compute.marketPriceMultiplier : 0.5 + 0.5 * state.compute.marketPriceMultiplier;
                        const price = Math.round(hw.price * mult);
                        const isPurchase = hw.kind !== "cloud";
                        return (
                          <div key={hw.id} className="border-2 border-[#1e1b2e] bg-white p-2.5 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-black">{hw.name}</div>
                              <div className="text-[11px] text-[#5b5570]">{hw.desc}</div>
                              <div className="font-bold mt-1 tabular-nums">
                                {hw.tflops > 0 ? `+${hw.tflops} TF · ` : ""}+{hw.storageTB} TB ·{" "}
                                {isPurchase ? `采购 ${fmtMoney(price)} (电费$${hw.power}/天)` : `租金 ${fmtMoney(price)}/天`}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={locked || (isPurchase && state.funds < price)}
                              onClick={() => (isPurchase ? onBuyHardware(hw.id) : onRentCloud(hw.id))}
                              className={`px-btn px-3 py-1.5 shrink-0 ${hw.kind === "cloud" ? "bg-sky-400" : hw.kind === "storage" ? "bg-teal-400" : "bg-amber-400"}`}
                            >
                              {locked ? `Lv.${hw.unlockLevel}` : isPurchase ? "采购" : "租用"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {/* 4. DATA WAREHOUSE */}
          {tab === "data" && (
            <>
              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-base">数据仓库 ({state.datasets.length} 份语料)</h3>
                    <div className="text-[#5b5570] tabular-nums">
                      总存储已用 <b>{storageUsed.toFixed(1)} / {storageAll} TB</b>（可用 {storageFree.toFixed(1)} TB）
                    </div>
                  </div>
                  <button type="button" onClick={() => onChangeTab("compute")} className="px-btn px-3 py-1.5 bg-teal-300 flex items-center gap-1">
                    <PxIcon name="plus" size={11} />
                    <span>扩容存储</span>
                  </button>
                </div>
                <div className="w-full h-2.5 bg-slate-200 border border-[#1e1b2e] overflow-hidden">
                  <div
                    className={`h-full ${storageFree < 2 ? "bg-rose-500" : "bg-teal-500"}`}
                    style={{ width: `${Math.min(100, Math.round((storageUsed / Math.max(1, storageAll)) * 100))}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {state.datasets.map((d) => {
                  const inUse = state.projects.some((p) => p.datasetIds.includes(d.id));
                  return (
                    <div key={d.id} className="border-2 border-[#1e1b2e] bg-white p-2.5 text-xs space-y-1 tabular-nums">
                      <div className="flex items-center justify-between gap-2 font-black">
                        <span className="truncate">{d.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 bg-slate-100 border border-[#1e1b2e]">{d.sizeTB} TB</span>
                          <button
                            type="button"
                            disabled={state.datasets.length <= 1 || inUse}
                            onClick={() => onDeleteDataset(d.id)}
                            title={inUse ? "研发项目使用中" : "清理以释放存储"}
                            className="px-btn px-1.5 py-0.5 bg-rose-100 text-rose-800 text-[11px]"
                          >
                            {inUse ? "占用" : "清理"}
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
                        <span>质量：{d.quality}</span>
                        <span>多样性：{d.diversity}</span>
                        <span>偏见(低佳)：{d.bias}</span>
                        <span>时效性：{d.freshness}</span>
                      </div>
                      {d.legalRisk >= 30 && (
                        <div className="text-[11px] font-bold text-red-700 flex items-center gap-1">
                          <PxIcon name="warning" size={11} />
                          <span>法务风险：{d.legalRisk}%</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <h3 className="font-black text-base pt-2">采购与自采数据集</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DATASET_OFFERS.map((o) => {
                  const owned = !o.repeatable && state.datasets.some((d) => d.name === o.name);
                  const locked = state.level < o.unlockLevel;
                  const noSpace = storageFree < o.sizeTB;
                  return (
                    <div key={o.offerId} className="border-2 border-[#1e1b2e] bg-white p-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-black">{o.name} ({o.sizeTB} TB)</div>
                        <div className="text-[11px] text-[#5b5570]">{o.desc}</div>
                        <div className="text-[11px] tabular-nums mt-0.5">
                          质量 {o.quality} · 多样 {o.diversity} · 偏见 {o.bias} · 时效 {o.freshness}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={owned || locked || noSpace || state.funds < o.price}
                        onClick={() => onAcquireDataset(o.offerId)}
                        className="px-btn px-2.5 py-1.5 bg-emerald-400 shrink-0 tabular-nums"
                      >
                        {owned ? "已拥有" : locked ? `Lv.${o.unlockLevel}` : noSpace ? "空间不足" : fmtMoney(o.price)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* 5. RELEASED MODELS & DECOMMISSION */}
          {tab === "models" && (
            <>
              <div className="border-2 border-[#1e1b2e] bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <div>
                  <h3 className="font-black text-base">模型运营 ({activeModels.length} 在线 · {retiredModels.length} 已下架)</h3>
                  <div className="text-[#5b5570] flex items-center gap-2 mt-0.5">
                    <span className="inline-flex items-center gap-1"><PxIcon name="bolt" size={12} /> {tflopsServe} TF</span>
                    <span className="inline-flex items-center gap-1"><PxIcon name="storage" size={12} /> {activeModels.reduce((s, m) => s + m.storageTB, 0).toFixed(1)} TB</span>
                  </div>
                </div>
                <div className="font-black text-emerald-700 text-sm">今日营收：{fmtMoney(dailyRevenueTotal(state))}/天</div>
              </div>

              {state.releasedModels.length === 0 ? (
                <div className="border-2 border-dashed border-[#1e1b2e]/40 p-6 text-center text-xs text-[#5b5570]">
                  暂无已发布模型
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeModels.map((m) => (
                    <div key={m.id} className="border-2 border-[#1e1b2e] bg-white p-3 text-xs space-y-2 tabular-nums">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="px-1.5 py-0.5 font-black text-white border border-[#1e1b2e]"
                            style={{ backgroundColor: TRACK_INFO[m.track].color }}
                          >
                            {TRACK_INFO[m.track].shortLabel}
                          </span>
                          <span className="font-black text-sm">{m.name}</span>
                          <span className="text-[11px] text-[#5b5570]">
                            ({m.tier}级 · {STRATEGY_INFO[m.releaseStrategy].label})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-emerald-700">
                            {fmtMoney(m.revenue.a + m.revenue.b + m.revenue.c)}/天 (累计 {fmtMoney(m.totalEarned)})
                          </span>
                          <button
                            type="button"
                            onClick={() => onRetireModel(m.id)}
                            className="px-btn px-2.5 py-1 bg-rose-100 text-rose-800 text-[11px]"
                          >
                            下架释放算力
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 text-[11px] bg-[#f4ebd0] p-1.5 border border-[#1e1b2e]/30">
                        <span>综合 {m.metrics.overall}</span>
                        <span>编程 {m.metrics.coding}</span>
                        <span>艺术 {m.metrics.art}</span>
                        <span>AGI {m.metrics.agi}</span>
                        <span>安全 {m.metrics.safety}</span>
                        <span>速度 {m.metrics.speed}</span>
                        <span>性价比 {m.metrics.value}</span>
                        <span>{m.servingTflops}TF/{m.storageTB}TB</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5b5570]">
                        <span>A端 {fmtMoney(m.revenue.a)} · B端 {fmtMoney(m.revenue.b)} · C端 {fmtMoney(m.revenue.c)}</span>
                        <span className={m.decay <= 0.3 ? "text-rose-700 font-bold" : ""}>
                          市场新鲜度 {Math.round(m.decay * 100)}%
                        </span>
                      </div>
                    </div>
                  ))}

                  {retiredModels.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <div className="font-black text-xs text-[#5b5570]">已下架归档 ({retiredModels.length})</div>
                      {retiredModels.map((m) => (
                        <div key={m.id} className="border border-[#1e1b2e]/50 bg-slate-100 px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#5b5570] tabular-nums">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="px-1 py-0.5 font-bold text-[10px] text-white border border-[#1e1b2e] shrink-0"
                              style={{ backgroundColor: TRACK_INFO[m.track].color }}
                            >
                              {TRACK_INFO[m.track].shortLabel}
                            </span>
                            <b className="truncate">{m.name}</b>
                            <span className="shrink-0">({m.tier}级 · {m.metrics.overall}分)</span>
                          </span>
                          <span className="shrink-0">历史累计营收 {fmtMoney(m.totalEarned)} · 已释放资源</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* 6. GLOBAL ANNUAL RANKING & AWARDS */}
          {tab === "ranking" && (
            <div className="space-y-4">
              {(() => {
                const theme = getAnnualTheme(currentCal.year);
                const playerThisYear = state.releasedModels
                  .filter((m) => calendarOf(m.releasedAtMinute).year === currentCal.year)
                  .map((m) => ({
                    name: m.name,
                    studio: state.companyName,
                    isPlayer: true,
                    overall: m.metrics.overall,
                    coding: m.metrics.coding,
                    art: m.metrics.art,
                    agi: m.metrics.agi,
                    safety: m.metrics.safety,
                    speed: m.metrics.speed,
                    value: m.metrics.value,
                    highlight: undefined as string | undefined,
                  }));
                const npcLatestByStudio = new Map<string, (typeof state.npcModels)[number]>();
                for (const m of state.npcModels ?? []) {
                  if (m.releasedYear !== currentCal.year) continue;
                  const prev = npcLatestByStudio.get(m.studio);
                  if (!prev || m[rankSort] > prev[rankSort]) {
                    npcLatestByStudio.set(m.studio, m);
                  }
                }
                const npcThisYear = Array.from(npcLatestByStudio.values()).map((m) => ({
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
                  highlight: m.highlight,
                }));
                const previewList = [...playerThisYear, ...npcThisYear]
                  .sort((a, b) => b[rankSort] - a[rankSort])
                  .slice(0, 12);
                const latestNpcFeed = [...(state.npcModels ?? [])]
                  .sort((a, b) => b.releasedAtDay - a.releasedAtDay)
                  .slice(0, 6);

                return (
                  <>
                    <div className="border-2 border-[#1e1b2e] bg-[#141222] text-white p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-amber-300 font-black text-sm flex items-center gap-1.5">
                          <PxIcon name="trophy" size={15} />
                          <span>全球 AI 模型年度排名</span>
                        </div>
                        <div className="text-slate-300 mt-0.5">
                          年度主题：<b className="text-cyan-300">{theme.title}</b> — {theme.desc}
                        </div>
                      </div>
                      <span className="px-2 py-1 bg-indigo-600 font-bold tabular-nums">
                        第 {currentCal.year} 年 {currentCal.month} 月
                      </span>
                    </div>

                    <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2.5 text-xs tabular-nums">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-black text-sm flex items-center gap-1.5">
                          <PxIcon name="chart" size={14} />
                          <span>第 {currentCal.year} 年全球实时竞争榜</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {RANK_SORT_TABS.map((rt) => (
                            <button
                              key={rt.key}
                              type="button"
                              onClick={() => setRankSort(rt.key)}
                              className={`px-btn px-2 py-0.5 text-[11px] ${
                                rankSort === rt.key ? "bg-amber-400" : "bg-slate-50"
                              }`}
                            >
                              {rt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b-2 border-[#1e1b2e] text-[11px] text-[#5b5570]">
                              <th className="py-1 pr-2">#</th>
                              <th className="py-1 pr-2">模型</th>
                              <th className="py-1 pr-2">机构</th>
                              <th className="py-1 pr-2">综合</th>
                              <th className="py-1 pr-2">编程</th>
                              <th className="py-1 pr-2">艺术</th>
                              <th className="py-1 pr-2">AGI</th>
                              <th className="py-1 pr-2">安全</th>
                              <th className="py-1 pr-2">速度</th>
                              <th className="py-1">性价比</th>
                            </tr>
                          </thead>
                          <tbody>
                            {previewList.map((r, i) => (
                              <tr key={`${r.studio}-${r.name}-${i}`} className={`border-b border-slate-200 ${r.isPlayer ? "bg-amber-100 font-black" : ""}`}>
                                <td className="py-1 pr-2">{i + 1}</td>
                                <td className="py-1 pr-2 whitespace-nowrap">
                                  <span>{r.name}</span>
                                  {r.highlight && (
                                    <span className="ml-1 px-1 py-0.5 text-[9px] bg-indigo-100 text-indigo-800 border border-indigo-400 font-bold">
                                      {r.highlight}
                                    </span>
                                  )}
                                </td>
                                <td className="py-1 pr-2 text-[#5b5570] whitespace-nowrap">{r.studio}</td>
                                <td className="py-1 pr-2 text-indigo-800 font-bold">{r.overall}</td>
                                <td className="py-1 pr-2">{r.coding}</td>
                                <td className="py-1 pr-2">{r.art}</td>
                                <td className="py-1 pr-2">{r.agi}</td>
                                <td className="py-1 pr-2">{r.safety}</td>
                                <td className="py-1 pr-2 text-sky-700 font-bold">{r.speed}</td>
                                <td className="py-1 text-emerald-700 font-bold">{r.value}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-3 space-y-2 text-xs tabular-nums">
                      <div className="font-black text-sm flex items-center gap-1.5">
                        <PxIcon name="news" size={14} />
                        <span>最新竞品迭代快讯</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {latestNpcFeed.map((m) => (
                          <div key={m.id} className="border border-[#1e1b2e] bg-white px-2.5 py-1.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-black truncate">
                                {m.name} <span className="text-[11px] font-normal text-[#5b5570]">({m.studio})</span>
                              </div>
                              <div className="text-[11px] text-[#5b5570]">
                                第{m.releasedAtDay}天 · 速度 {m.speed} · 性价比 {m.value}
                              </div>
                            </div>
                            <span className="px-1.5 py-0.5 bg-indigo-100 border border-[#1e1b2e] font-black shrink-0">
                              {m.overall}分
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="space-y-2.5">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name="medal" size={14} />
                  <span>历届年度颁奖档案 ({state.awardHistory.length})</span>
                </div>
                {state.awardHistory.length === 0 ? (
                  <div className="border-2 border-dashed border-[#1e1b2e]/40 p-4 text-center text-xs text-[#5b5570]">
                    第 2 年 1 月 1 日将首次揭晓全球年度榜单。
                  </div>
                ) : (
                  state.awardHistory.map((rec) => (
                    <div key={rec.year} className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                        <span className="font-black text-sm">第 {rec.year - 1} 年度颁奖典礼</span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {rec.totalCash > 0 ? `+${fmtMoney(rec.totalCash)} · 声望+${rec.totalRep}` : rec.summary}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {rec.awards.map((a) => (
                          <div key={a.id} className="border border-[#1e1b2e]/30 bg-[#fdf6e3] px-2 py-1 flex items-center justify-between gap-1">
                            <span className="truncate flex items-center gap-1">
                              <PxIcon name={AWARD_ICON[a.id] ?? "trophy"} size={12} />
                              <b>{a.title}</b>：{a.winnerName}
                            </span>
                            {a.playerOutcome === "winner" ? (
                              <span className="px-1 bg-amber-300 border border-[#1e1b2e] font-black text-[10px] shrink-0">获奖</span>
                            ) : a.playerOutcome === "nominee" ? (
                              <span className="px-1 bg-sky-200 border border-[#1e1b2e] font-bold text-[10px] shrink-0">提名</span>
                            ) : (
                              <span className="text-[10px] text-[#5b5570] shrink-0">#{a.playerRank ?? "-"}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 7. COMPANY GROWTH */}
          {tab === "company" && (
            <div className="space-y-4">
              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#5b5570] flex items-center gap-2">
                      <span>公司规模</span>
                      <span className="px-1.5 py-0.5 bg-slate-100 border border-[#1e1b2e] text-[10px] font-black text-[#1e1b2e]">
                        {DIFFICULTY_INFO[state.difficulty ?? "normal"].label}难度
                      </span>
                    </div>
                    <div className="text-lg font-black">Lv.{state.level} {LEVELS.find((l) => l.level === state.level)?.name}</div>
                  </div>
                  {nextLv ? (
                    <button
                      type="button"
                      disabled={state.reputation < nextLv.repReq || state.funds < nextLv.cost}
                      onClick={onUpgradeCompany}
                      className="px-btn px-3.5 py-2 bg-amber-400 text-xs tabular-nums"
                    >
                      升级至 Lv.{nextLv.level} {nextLv.name} (声望{nextLv.repReq} · {fmtMoney(nextLv.cost)})
                    </button>
                  ) : (
                    <span className="px-2 py-1 bg-emerald-200 border border-[#1e1b2e] text-xs font-black">已达最高等级</span>
                  )}
                </div>
                {nextLv && <div className="text-xs text-indigo-800 font-bold">解锁：{nextLv.unlocks}</div>}
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name="compass" size={15} />
                  <span>技术路线 {state.level < 2 && "(Lv.2 解锁)"}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ROUTES.map((r) => {
                    const active = state.techRoute === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={state.level < 2}
                        onClick={() => onSelectRoute(r.id)}
                        className={`px-btn text-left p-2.5 text-xs ${active ? "bg-amber-300" : "bg-[#f4ebd0]"}`}
                      >
                        <div className="font-black">{r.name} {active && "(当前)"}</div>
                        <div className="text-[11px] text-[#5b5570] font-normal mt-0.5">{r.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-black text-sm flex items-center gap-1.5">
                    <PxIcon name="briefcase" size={14} />
                    <span>风险投资融资</span>
                  </div>
                  {nextFund ? (
                    <div className="text-[#5b5570] mt-0.5">
                      下一轮：<b>{nextFund.name}</b>（需要声望 {nextFund.repReq} · 融资{" "}
                      <b>
                        {fmtMoney(
                          Math.round((nextFund.amount * DIFFICULTY_INFO[state.difficulty ?? "normal"].fundingMult) / 10_000) * 10_000,
                        )}
                      </b>
                      ）
                    </div>
                  ) : (
                    <div className="text-emerald-700 font-bold">已完成全部融资轮次</div>
                  )}
                </div>
                {nextFund && (
                  <button
                    type="button"
                    disabled={state.reputation < nextFund.repReq}
                    onClick={onAcceptFunding}
                    className="px-btn px-3 py-1.5 bg-emerald-400"
                  >
                    签署 {nextFund.name} (+
                    {fmtMoney(
                      Math.round((nextFund.amount * DIFFICULTY_INFO[state.difficulty ?? "normal"].fundingMult) / 10_000) * 10_000,
                    )}
                    )
                  </button>
                )}
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-black text-sm flex items-center gap-1.5">
                    <PxIcon name="stock" size={14} />
                    <span>资本市场与 IPO 上市</span>
                  </div>
                  {state.level >= 5 && state.stock?.listed ? (
                    <div className="text-[#5b5570] mt-0.5 tabular-nums">
                      已挂牌 <b>${state.stock.ticker}</b> · 现价 <b>${state.stock.price.toFixed(2)}</b> · 持股{" "}
                      <b>{state.stock.ownedShares.toLocaleString("en-US")}</b> 股
                    </div>
                  ) : (
                    <div className="text-[#5b5570] mt-0.5">
                      升至 <b>Lv.5 (AI 巨头)</b> 后解锁上市股票系统，可买卖本公司股票，受新品发布、年度获奖与舆论事件影响。
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab("stock")}
                  className={`px-btn px-3 py-1.5 ${state.level >= 5 && state.stock?.listed ? "bg-amber-300" : "bg-slate-100"}`}
                >
                  {state.level >= 5 && state.stock?.listed ? "进入股票市场" : "查看上市说明"}
                </button>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-1.5 text-xs tabular-nums">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name="chart" size={14} />
                  <span>每日财务流水（月薪每月1日结算）</span>
                </div>
                {state.finance.length === 0 ? (
                  <div className="text-[#5b5570]">首日尚未结账</div>
                ) : (
                  <div className="max-h-40 overflow-y-auto space-y-1">
                    {state.finance.map((f) => (
                      <div key={f.day} className="flex justify-between border-b border-slate-200 pb-0.5">
                        <span>第{f.day}天</span>
                        <span>收入 {fmtMoney(f.revenueA + f.revenueB + f.revenueC)}</span>
                        <span>支出 {fmtMoney(f.payroll + f.cloud + f.power)}{f.payroll > 0 ? " (含发薪)" : ""}</span>
                        <span className={`font-black ${f.net >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                          {f.net >= 0 ? "+" : ""}{fmtMoney(f.net)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 7.5 STOCK MARKET (LV.5 IPO) */}
          {tab === "stock" && (() => {
            const stock = state.stock;
            if (state.level < 5 || !stock?.listed) {
              return (
                <div className="border-2 border-[#1e1b2e] bg-white p-5 text-center space-y-3 text-xs">
                  <div className="flex justify-center">
                    <PxIcon name="stock" size={36} />
                  </div>
                  <div className="text-base font-black">上市股票系统（公司 Lv.5 解锁）</div>
                  <p className="text-[#5b5570] max-w-lg mx-auto leading-relaxed">
                    当公司晋升至 <b>Lv.5 AI 巨头</b> 时将正式敲钟上市（股票代码 <b>$AIMD</b>）。
                    你可以低买高卖本公司股票赚取差价盈利；新模型发布评级与下架、年度是否获奖、社会舆论、竞品突破与突发事件都会实时推动股价波动。
                  </p>
                  <div className="inline-flex items-center gap-2 bg-[#f4ebd0] border border-[#1e1b2e] px-3 py-1.5 font-bold">
                    <span>当前公司等级：Lv.{state.level}</span>
                    <span>·</span>
                    <span>目标：Lv.5</span>
                  </div>
                  <div>
                    <button type="button" onClick={() => onChangeTab("company")} className="px-btn px-4 py-2 bg-amber-400">
                      前往公司成长升级
                    </button>
                  </div>
                </div>
              );
            }

            const day = dayOf(state.totalMinutes);
            const listedDays = Math.max(1, day - stock.listedAtDay + 1);
            const changePct = stock.prevPrice > 0 ? ((stock.price - stock.prevPrice) / stock.prevPrice) * 100 : 0;
            const isUp = changePct >= 0;
            const sentText =
              stock.sentiment >= 0.1
                ? "市场狂热"
                : stock.sentiment >= 0.02
                  ? "情绪乐观"
                  : stock.sentiment <= -0.1
                    ? "恐慌抛压"
                    : stock.sentiment <= -0.02
                      ? "情绪谨慎"
                      : "交投平稳";

            const rawHist = stock.history ?? [];
            const chartPts =
              rawHist.length === 0
                ? [{ day, price: stock.price }]
                : rawHist.length === 1
                  ? [
                      { day: rawHist[0].day, price: rawHist[0].price },
                      { day, price: stock.price },
                    ]
                  : [...rawHist.slice(0, -1), { day, price: stock.price }];

            const w = 420;
            const h = 116;
            const prices = chartPts.map((pt) => pt.price);
            const rawMin = Math.min(...prices, stock.fairValue);
            const rawMax = Math.max(...prices, stock.fairValue);
            const span = Math.max(4, rawMax - rawMin);
            const lo = Math.max(1, rawMin - span * 0.15);
            const hi = rawMax + span * 0.15;
            const yOf = (val: number) => h - 10 - ((val - lo) / Math.max(1, hi - lo)) * (h - 20);
            const polyPts = chartPts
              .map((pt, idx) => {
                const x = chartPts.length === 1 ? w / 2 : 12 + (idx / (chartPts.length - 1)) * (w - 24);
                return `${x.toFixed(1)},${yOf(pt.price).toFixed(1)}`;
              })
              .join(" ");
            const fvY = yOf(stock.fairValue);

            const availToBuy = Math.max(0, stock.totalShares - stock.ownedShares);
            const maxAffordable = (() => {
              if (stock.price <= 0 || state.funds < stock.price) return 0;
              let q = Math.min(availToBuy, Math.floor(state.funds / (stock.price * (1 + STOCK_FEE_RATE))));
              while (q > 0) {
                const gross = q * stock.price;
                const fee = Math.max(1, Math.round(gross * STOCK_FEE_RATE));
                if (gross + fee <= state.funds) break;
                q -= 1;
              }
              return Math.max(0, q);
            })();

            const parsedShares = Math.max(0, Math.floor(Number(tradeShares) || 0));
            const previewBuyGross = parsedShares * stock.price;
            const previewBuyFee = parsedShares > 0 ? Math.max(1, Math.round(previewBuyGross * STOCK_FEE_RATE)) : 0;
            const previewBuyTotal = previewBuyGross + previewBuyFee;

            const holdingValue = stock.ownedShares * stock.price;
            const unrealizedPnl =
              stock.ownedShares > 0 && stock.avgBuyPrice > 0
                ? (stock.price - stock.avgBuyPrice) * stock.ownedShares
                : 0;
            const unrealizedPct =
              stock.ownedShares > 0 && stock.avgBuyPrice > 0
                ? ((stock.price - stock.avgBuyPrice) / stock.avgBuyPrice) * 100
                : 0;

            return (
              <div className="space-y-3 text-xs tabular-nums">
                {/* Stock Header Terminal */}
                <div className="border-2 border-[#1e1b2e] bg-[#141222] text-white p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 bg-amber-400 text-[#1e1b2e] font-black">${stock.ticker}</span>
                      <span className="font-black text-sm">{state.companyName}</span>
                      <span className="text-[11px] text-slate-400">上市第 {listedDays} 天</span>
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1 flex flex-wrap gap-3">
                      <span>估值中枢：<b>${stock.fairValue.toFixed(2)}</b></span>
                      <span>舆论情绪：<b>{sentText}</b></span>
                      <span>总市值：<b>{fmtMoney(stock.price * stock.totalShares)}</b></span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black text-amber-300">${stock.price.toFixed(2)}</div>
                    <div className={`font-black ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                      今日 {isUp ? "+" : ""}
                      {changePct.toFixed(2)}%
                    </div>
                  </div>
                </div>

                {/* Price Trend Chart */}
                <div className="border-2 border-[#1e1b2e] bg-[#141222] text-white p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>股价走势（近 {chartPts.length} 个交易点）</span>
                    <div className="flex items-center gap-3">
                      <span className="text-cyan-300">━━ 实时股价</span>
                      <span className="text-amber-400">┄┄ 估值中枢 ${stock.fairValue.toFixed(1)}</span>
                    </div>
                  </div>
                  <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 block bg-[#0f0d1a] border border-slate-700">
                    <line
                      x1="8"
                      y1={fvY.toFixed(1)}
                      x2={w - 8}
                      y2={fvY.toFixed(1)}
                      stroke="#f59e0b"
                      strokeWidth="1.2"
                      strokeDasharray="4 3"
                    />
                    <polyline
                      fill="none"
                      stroke={isUp ? "#34d399" : "#fb7185"}
                      strokeWidth="2.2"
                      points={polyPts}
                    />
                  </svg>
                </div>

                {/* Portfolio + Trading Controls */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2">
                    <div className="font-black text-sm flex items-center gap-1.5">
                      <PxIcon name="briefcase" size={14} />
                      <span>我的股票持仓</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 bg-[#f4ebd0] border border-[#1e1b2e]/40 p-2">
                      <div>
                        <div className="text-[11px] text-[#5b5570]">持有股数</div>
                        <div className="font-black text-sm">{stock.ownedShares.toLocaleString("en-US")} 股</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#5b5570]">持仓市值</div>
                        <div className="font-black text-sm">{fmtMoney(holdingValue)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#5b5570]">持仓均价</div>
                        <div className="font-black">{stock.avgBuyPrice > 0 ? `$${stock.avgBuyPrice.toFixed(2)}` : "-"}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#5b5570]">浮动盈亏</div>
                        <div className={`font-black ${unrealizedPnl >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {unrealizedPnl >= 0 ? "+" : ""}
                          {fmtMoney(unrealizedPnl)} ({unrealizedPct >= 0 ? "+" : ""}
                          {unrealizedPct.toFixed(1)}%)
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#5b5570]">
                      <span>
                        累计已实现盈亏：
                        <b className={`ml-1 ${stock.realizedPnl >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                          {stock.realizedPnl >= 0 ? "+" : ""}
                          {fmtMoney(stock.realizedPnl)}
                        </b>
                      </span>
                      <span>可买上限：{availToBuy.toLocaleString("en-US")} 股</span>
                    </div>
                  </div>

                  <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-sm">委托交易</span>
                      <span className="text-[11px] text-[#5b5570]">现金：{fmtMoney(state.funds)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        step={10}
                        value={tradeShares}
                        onChange={(e) => setTradeShares(e.target.value)}
                        className="flex-1 bg-white border-2 border-[#1e1b2e] px-2 py-1 font-black"
                        placeholder="输入股数"
                      />
                      <button
                        type="button"
                        disabled={parsedShares < 1 || maxAffordable < parsedShares}
                        onClick={() => onBuyStock(parsedShares)}
                        className="px-btn px-3 py-1 bg-emerald-400"
                      >
                        买入
                      </button>
                      <button
                        type="button"
                        disabled={parsedShares < 1 || stock.ownedShares < 1}
                        onClick={() => onSellStock(parsedShares)}
                        className="px-btn px-3 py-1 bg-rose-400 text-white"
                      >
                        卖出
                      </button>
                    </div>
                    <div className="text-[11px] text-[#5b5570]">
                      预估买入成本：{fmtMoney(previewBuyTotal)}（含 0.2% 手续费 {fmtMoney(previewBuyFee)}）
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        disabled={maxAffordable < 100}
                        onClick={() => onBuyStock(100)}
                        className="px-btn px-2 py-1 bg-emerald-100 text-[11px]"
                      >
                        买100股
                      </button>
                      <button
                        type="button"
                        disabled={maxAffordable < 1000}
                        onClick={() => onBuyStock(1000)}
                        className="px-btn px-2 py-1 bg-emerald-100 text-[11px]"
                      >
                        买1000股
                      </button>
                      <button
                        type="button"
                        disabled={maxAffordable < 1}
                        onClick={() => onBuyStock(Math.max(1, Math.floor(maxAffordable * 0.5)))}
                        className="px-btn px-2 py-1 bg-emerald-200 text-[11px]"
                      >
                        半仓买入
                      </button>
                      <button
                        type="button"
                        disabled={maxAffordable < 1}
                        onClick={() => onBuyStock(maxAffordable)}
                        className="px-btn px-2 py-1 bg-emerald-300 text-[11px]"
                      >
                        全仓({maxAffordable})
                      </button>
                      <button
                        type="button"
                        disabled={stock.ownedShares < 1}
                        onClick={() => onSellStock(Math.max(1, Math.floor(stock.ownedShares * 0.5)))}
                        className="px-btn px-2 py-1 bg-rose-100 text-[11px]"
                      >
                        卖一半
                      </button>
                      <button
                        type="button"
                        disabled={stock.ownedShares < 1}
                        onClick={() => onSellStock(stock.ownedShares)}
                        className="px-btn px-2 py-1 bg-rose-200 text-[11px]"
                      >
                        全部清仓
                      </button>
                    </div>
                  </div>
                </div>

                {/* Catalysts & Public Opinion Feed */}
                <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2">
                  <div className="font-black text-sm flex items-center gap-1.5">
                    <PxIcon name="news" size={14} />
                    <span>股价异动与舆论快讯</span>
                  </div>
                  {stock.news.length === 0 ? (
                    <div className="text-[#5b5570] py-2">市场风平浪静，等待下一条重大消息……</div>
                  ) : (
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {stock.news.map((n) => (
                        <div
                          key={n.id}
                          className="border border-slate-200 bg-[#fdf6e3] px-2.5 py-1.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold text-[#5b5570] mr-1.5">第{n.day}天</span>
                            <span className="font-bold text-[#1e1b2e]">{n.title}</span>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-black border border-[#1e1b2e] shrink-0 ${
                              n.kind === "good"
                                ? "bg-emerald-300 text-[#1e1b2e]"
                                : n.kind === "bad"
                                  ? "bg-rose-400 text-white"
                                  : "bg-slate-200 text-[#1e1b2e]"
                            }`}
                          >
                            {n.impactPct === 0 ? "IPO" : `${n.impactPct > 0 ? "+" : ""}${n.impactPct.toFixed(1)}%`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* 8. LOG */}
          {tab === "log" && (
            <div className="space-y-2">
              <h3 className="font-black text-base flex items-center gap-1.5">
                <PxIcon name="log" size={16} />
                <span>研发日志</span>
              </h3>
              {state.log.map((entry) => (
                <div key={entry.id} className={`border-2 border-[#1e1b2e] p-2.5 text-xs ${entry.highlight ? "bg-amber-100" : "bg-white"}`}>
                  <div className="flex items-center justify-between font-black">
                    <span>{entry.title}</span>
                    <span className="text-[11px] text-[#5b5570] tabular-nums">
                      {formatDate(entry.minute)} {formatClock(entry.minute)}
                    </span>
                  </div>
                  <div className="text-[#5b5570] mt-0.5">{entry.detail}</div>
                </div>
              ))}
            </div>
          )}

          {/* 9. SETTINGS (SPEED + SOUND + SAVES + CLOUD) */}
          {tab === "settings" && (
            <div className="space-y-4 text-xs">
              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-3">
                <div className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name="speed" size={15} />
                  <span>模拟倍速与音效</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { v: 0, label: "暂停" },
                    { v: 1, label: "1x" },
                    { v: 3, label: "3x" },
                    { v: 10, label: "10x" },
                    { v: 30, label: "30x" },
                  ].map((btn) => (
                    <button
                      key={btn.v}
                      type="button"
                      onClick={() => onSetSpeed(btn.v)}
                      className={`px-btn px-3 py-1.5 flex items-center gap-1 ${state.speed === btn.v ? "bg-amber-400" : "bg-slate-50"}`}
                    >
                      {btn.v === 0 && <PxIcon name="pause" size={11} />}
                      <span>{btn.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={onToggleNightFF}
                    className={`px-btn px-3 py-1.5 flex items-center gap-1.5 ${state.nightFastForward ? "bg-indigo-600 text-white" : "bg-slate-50"}`}
                  >
                    <PxIcon name="moon" size={13} />
                    <span>夜间快进：{state.nightFastForward ? "开" : "关"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSound}
                    className={`px-btn px-3 py-1.5 flex items-center gap-1.5 ${soundOn ? "bg-emerald-400" : "bg-slate-200"}`}
                  >
                    <PxIcon name={soundOn ? "soundOn" : "soundOff"} size={13} />
                    <span>音效：{soundOn ? "开" : "关"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePauseOnMenu}
                    className={`px-btn px-3 py-1.5 flex items-center gap-1.5 ${pauseOnMenu ? "bg-amber-300" : "bg-slate-200"}`}
                    title="打开一级/二级菜单或立项弹窗时自动暂停时间"
                  >
                    <PxIcon name={pauseOnMenu ? "pause" : "play"} size={13} />
                    <span>菜单暂停：{pauseOnMenu ? "开" : "关"}</span>
                  </button>
                </div>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-black text-sm flex items-center gap-1.5">
                    <PxIcon name="cloud" size={15} />
                    <span>存档管理 ({saveLabel})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={onManualSaveLocal} className="px-btn px-3 py-1.5 bg-amber-300 flex items-center gap-1.5">
                      <PxIcon name="save" size={13} />
                      <span>保存到本地</span>
                    </button>
                    {user && (
                      <button type="button" onClick={() => void onSaveToCloud("autosave")} className="px-btn px-3 py-1.5 bg-sky-400 text-white flex items-center gap-1.5">
                        <PxIcon name="cloud" size={13} />
                        <span>同步云端</span>
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-[#5b5570]">仅手动点击云同步/读档时才访问云端，平常全程本地运行。</p>

                {!user ? (
                  <div className="space-y-2 pt-2 border-t border-slate-200 max-w-md">
                    <button
                      type="button"
                      onClick={() => {
                        window.location.href = "/api/auth/google";
                      }}
                      className="px-btn w-full py-1.5 bg-white text-[#1e1b2e] flex items-center justify-center gap-2"
                    >
                      <span className="font-black text-sky-600">G</span>
                      <span>Google 账号登录</span>
                      {!googleEnabled && <span className="text-[10px] px-1 bg-amber-200 border border-[#1e1b2e]">未启用</span>}
                    </button>
                    <form onSubmit={handleAuth} className="space-y-1.5">
                      <input value={uname} onChange={(e) => setUname(e.target.value)} placeholder="邮箱账号" className="w-full border-2 border-[#1e1b2e] px-2 py-1" required />
                      <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="密码" className="w-full border-2 border-[#1e1b2e] px-2 py-1" required />
                      <TurnstileWidget
                        ref={turnstileRef}
                        action="login"
                        theme="light"
                        onTokenChange={setTurnstileToken}
                        onError={(msg) => {
                          if (msg) setAuthErr(msg);
                        }}
                      />
                      {authErr && <div className="text-red-700 font-bold">{authErr}</div>}
                      <button disabled={busy} type="submit" className="px-btn px-4 py-1.5 bg-sky-500 text-white">
                        {busy ? "登录中..." : "邮箱密码登录绑定云存档"}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between bg-emerald-100 border border-[#1e1b2e] px-3 py-1.5">
                      <span>已登录：<b>{user.username}</b></span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.logout();
                          await onAuthChange(null);
                        }}
                        className="px-btn px-2 py-0.5 bg-white"
                      >
                        退出账号
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {["autosave", "slot-1", "slot-2", "slot-3"].map((slot) => {
                        const found = cloudSaves.find((s) => s.slotId === slot);
                        return (
                          <div key={slot} className="border-2 border-[#1e1b2e] bg-[#fdf6e3] p-2 space-y-1.5">
                            <div className="font-black">{slot === "autosave" ? "自动云存档" : `云存档 #${slot.replace("slot-", "")}`}</div>
                            {found ? (
                              <div className="text-[11px] text-[#5b5570] tabular-nums">
                                {found.companyName} · Lv.{found.summary.level} · 第{found.summary.day}天 · {fmtMoney(found.summary.funds)}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400">空槽位</div>
                            )}
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => void onSaveToCloud(slot)} className="px-btn px-2 py-1 bg-amber-300">
                                覆盖上传
                              </button>
                              {found && <button type="button" onClick={() => void onLoadFromCloud(slot)} className="px-btn px-2 py-1 bg-emerald-400">读取</button>}
                              {found && <button type="button" onClick={() => void onDeleteCloud(slot)} className="px-btn px-2 py-1 bg-rose-200">删除</button>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={handleExportJson} className="px-btn px-3 py-1.5 bg-amber-200 flex items-center gap-1.5">
                    <PxIcon name="download" size={13} />
                    <span>导出 JSON</span>
                  </button>
                  <label className="px-btn px-3 py-1.5 bg-white cursor-pointer flex items-center gap-1.5">
                    <PxIcon name="upload" size={13} />
                    <span>导入 JSON</span>
                    <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
                  </label>
                </div>
                <button type="button" onClick={onReturnToTitle} className="px-btn px-4 py-1.5 bg-rose-500 text-white">
                  返回主菜单
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
