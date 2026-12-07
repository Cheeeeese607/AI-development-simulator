import { useState } from "react";
import { ARCH_INFO, TRACK_INFO, activeSynergies } from "../game/catalog";
import type { GameState, LossPoint, Project, ProjectLiveStats } from "../game/types";
import { maxSlots, projectTeam } from "../game/util";
import { PxIcon } from "./PixelIcons";

const LIVE_STAT_DEFS: { key: keyof ProjectLiveStats; label: string; color: string }[] = [
  { key: "coding", label: "编程", color: "#3b82f6" },
  { key: "art", label: "艺术", color: "#ec4899" },
  { key: "agi", label: "AGI", color: "#8b5cf6" },
  { key: "knowledge", label: "知识", color: "#10b981" },
  { key: "usability", label: "易用", color: "#f59e0b" },
  { key: "safety", label: "安全", color: "#06b6d4" },
  { key: "speed", label: "速度", color: "#0ea5e9" },
  { key: "value", label: "性价比", color: "#64748b" },
];

function MiniLossChart({ points }: { points: LossPoint[] }) {
  if (points.length < 2) {
    return (
      <div className="h-9 flex items-center justify-center text-[11px] text-slate-400 bg-[#141222] border border-[#1e1b2e]">
        等待 Loss 采样...
      </div>
    );
  }
  const w = 220;
  const h = 40;
  const maxL = Math.max(4.5, ...points.map((p) => Math.max(p.trainLoss, p.valLoss)));
  const minL = 0.2;
  const toXY = (i: number, val: number) => {
    const x = 4 + (i / (points.length - 1)) * (w - 8);
    const y = h - 4 - ((val - minL) / (maxL - minL)) * (h - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  const trainPts = points.map((p, i) => toXY(i, p.trainLoss)).join(" ");
  const valPts = points.map((p, i) => toXY(i, p.valLoss)).join(" ");
  const last = points[points.length - 1];

  return (
    <div className="bg-[#141222] border border-[#1e1b2e] p-1">
      <div className="flex items-center justify-between text-[10px] text-slate-300 px-1 tabular-nums">
        <span className="text-rose-400">Train {last.trainLoss.toFixed(2)}</span>
        <span className="text-cyan-300">Val {last.valLoss.toFixed(2)}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-8 block">
        <polyline fill="none" stroke="#fb7185" strokeWidth="1.8" points={trainPts} />
        <polyline fill="none" stroke="#38bdf8" strokeWidth="1.8" strokeDasharray="3 2" points={valPts} />
      </svg>
    </div>
  );
}

interface ProjectsPanelProps {
  state: GameState;
  onNewProject: () => void;
  onStartBenchmark: (projectId: string) => void;
  onScrapProject: (projectId: string) => void;
}

export function ProjectsPanel({ state, onNewProject, onStartBenchmark, onScrapProject }: ProjectsPanelProps) {
  const [collapsed, setCollapsed] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const slots = maxSlots(state.level);
  const active = state.projects;

  const phaseText = (p: Project) => {
    if (p.phase === "data") return "数据采标";
    if (p.phase === "training") return "模型训练";
    if (p.phase === "eval_ready") return "待跑分";
    return "跑分完成";
  };

  if (collapsed) {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="px-btn px-2.5 py-1.5 bg-[#fdf6e3] text-xs flex items-center gap-1.5"
        >
          <PxIcon name="models" size={14} />
          <span>
            研发 ({active.length}/{slots})
          </span>
          {active.some((p) => p.phase === "eval_ready" || p.phase === "benchmarked") && (
            <span className="w-2 h-2 bg-amber-500 border border-[#1e1b2e]" />
          )}
        </button>
      </div>
    );
  }

  return (
    <aside className="px-box bg-[#fdf6e3]/95 w-64 sm:w-80 max-h-[56dvh] sm:max-h-[68dvh] flex flex-col gap-2 p-2.5 overflow-y-auto">
      <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-1.5 gap-1.5">
        <h2 className="font-black text-xs sm:text-sm flex items-center gap-1.5">
          <PxIcon name="models" size={14} />
          <span>
            研发项目 ({active.length}/{slots})
          </span>
        </h2>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={active.length >= slots}
            onClick={onNewProject}
            className="px-btn px-2 py-0.5 text-xs bg-amber-400 flex items-center gap-1"
          >
            <PxIcon name="plus" size={11} />
            <span>开发</span>
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="px-btn px-1.5 py-0.5 text-xs bg-white flex items-center justify-center"
            title="收起项目栏"
          >
            <PxIcon name="minus" size={12} />
          </button>
        </div>
      </div>

      {active.length === 0 ? (
        <div className="border-2 border-dashed border-[#1e1b2e]/40 bg-white/80 p-3 text-center space-y-2">
          <div className="text-xs font-bold text-[#5b5570]">暂无进行中的研发项目</div>
          <button type="button" onClick={onNewProject} className="px-btn px-3 py-1.5 text-xs bg-emerald-400">
            开发新模型
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {active.map((p) => {
            const tr = TRACK_INFO[p.track];
            const team = projectTeam(state, p);
            const syns = activeSynergies(team);
            const ready = p.phase === "eval_ready" || p.phase === "benchmarked";
            const latestSample = p.sampleOutputs[p.sampleOutputs.length - 1];
            const stats = p.liveStats;

            return (
              <div key={p.id} className="border-2 border-[#1e1b2e] bg-white p-2 space-y-1.5 shadow-[2px_2px_0_#1e1b2e]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 text-white border border-[#1e1b2e]" style={{ backgroundColor: tr.color }}>
                        {tr.label}
                      </span>
                      <span className="font-black text-xs truncate">{p.codename}</span>
                    </div>
                    <div className="text-[11px] text-[#5b5570] mt-0.5 tabular-nums">
                      {ARCH_INFO[p.architecture].label} · {p.allocatedTflops}TF · {team.length}人
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onScrapProject(p.id)}
                    className="text-[11px] px-1.5 py-0.5 border border-[#1e1b2e]/40 hover:bg-red-100 text-[#5b5570]"
                  >
                    放弃
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold mb-0.5 tabular-nums">
                    <span className={ready ? "text-amber-700" : "text-[#1e1b2e]"}>{phaseText(p)}</span>
                    <span>{Math.round(p.progress)}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 border border-[#1e1b2e] overflow-hidden">
                    <div
                      className={`h-full transition-all ${ready ? "bg-amber-400" : p.phase === "training" ? "bg-sky-500" : "bg-emerald-500"}`}
                      style={{ width: `${Math.round(p.progress)}%` }}
                    />
                  </div>
                </div>

                {/* Visualized Live Model Attribute Growth */}
                {stats && (
                  <div className="bg-[#f4ebd0] border border-[#1e1b2e]/40 p-1.5 grid grid-cols-2 gap-x-2 gap-y-1 tabular-nums">
                    {LIVE_STAT_DEFS.map((st) => {
                      const val = stats[st.key] ?? 0;
                      const recentGain =
                        p.lastStatGain && p.lastStatGain.key === st.key && state.totalMinutes - p.lastStatGain.minute <= 25
                          ? p.lastStatGain.amount
                          : 0;
                      return (
                        <div key={st.key} className="text-[10px]">
                          <div className="flex items-center justify-between leading-tight">
                            <span className="font-bold text-[#1e1b2e]">{st.label}</span>
                            <span className="font-black">
                              {val}
                              {recentGain > 0 && <span className="text-emerald-700 ml-0.5 animate-pulse">+{recentGain}</span>}
                            </span>
                          </div>
                          <div className="h-1 bg-slate-200 border border-[#1e1b2e]/30 mt-0.5 overflow-hidden">
                            <div className="h-full transition-all duration-300" style={{ width: `${val}%`, backgroundColor: st.color }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {syns.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {syns.map((s) => (
                      <span
                        key={s.id}
                        title={s.desc}
                        className="text-[10px] font-bold px-1 py-0.5 bg-amber-100 border border-amber-600 text-amber-900 flex items-center gap-0.5"
                      >
                        <PxIcon name="bolt" size={10} />
                        <span>{s.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                {(p.phase === "training" || p.phase === "eval_ready") && (
                  <div className="space-y-1">
                    <MiniLossChart points={p.lossHistory} />
                    {latestSample && (
                      <div className="bg-[#f4ebd0] border border-[#1e1b2e] px-2 py-1 text-[11px] text-[#1e1b2e] line-clamp-2">
                        {latestSample}
                      </div>
                    )}
                  </div>
                )}

                {ready && (
                  <button
                    type="button"
                    onClick={() => onStartBenchmark(p.id)}
                    className="px-btn animate-px-gold w-full py-1.5 bg-amber-400 text-[#1e1b2e] text-xs"
                  >
                    {p.phase === "benchmarked" ? "查看跑分并发布" : "开启基准跑分"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
