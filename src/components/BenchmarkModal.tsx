import { useEffect, useRef, useState } from "react";
import { ARCH_INFO, FOCUS_LABEL, MODEL_NAME_PARTS, getBlueprint, topActiveNpcModels } from "../game/catalog";
import { freeTflops } from "../game/engine";
import { STRATEGY_INFO, modelServingRequirements } from "../game/formulas";
import { sound } from "../game/sound";
import type { GameState, Project, ReleaseStrategy, Tier } from "../game/types";
import { freeStorageTB } from "../game/util";
import { PxIcon } from "./PixelIcons";

interface BenchmarkModalProps {
  state: GameState;
  project: Project;
  onRunBenchmark: (projectId: string) => void;
  onPublish: (projectId: string, finalName: string, strategy: ReleaseStrategy) => void;
  onScrap: (projectId: string) => void;
  onClose: () => void;
}

const METRIC_META = [
  { key: "coding", label: "编程能力", sub: "SWE-bench", color: "#3b82f6" },
  { key: "art", label: "艺术与多模态", sub: "DesignArena", color: "#ec4899" },
  { key: "agi", label: "AGI 与推理", sub: "ARC-AGI", color: "#8b5cf6" },
  { key: "knowledge", label: "综合知识", sub: "MMLU-Pro", color: "#10b981" },
  { key: "usability", label: "交互易用性", sub: "MT-Bench", color: "#f59e0b" },
  { key: "safety", label: "安全与对齐", sub: "HarmBench", color: "#06b6d4" },
  { key: "speed", label: "推理速度", sub: "Tokens/s", color: "#0ea5e9" },
  { key: "value", label: "性价比", sub: "Score / $", color: "#64748b" },
] as const;

function tierBadgeClass(t: Tier): string {
  if (t === "S+" || t === "S") return "bg-amber-400 text-[#1e1b2e]";
  if (t === "A") return "bg-emerald-400 text-[#1e1b2e]";
  if (t === "B") return "bg-sky-400 text-[#1e1b2e]";
  return "bg-rose-400 text-white";
}

export function BenchmarkModal({
  state,
  project,
  onRunBenchmark,
  onPublish,
  onScrap,
  onClose,
}: BenchmarkModalProps) {
  const result = project.benchmarkResult;
  const resultRef = useRef(result);
  resultRef.current = result;
  const hasResult = Boolean(result);
  const [stage, setStage] = useState<"ready" | "rolling" | "done">(result ? "done" : "ready");
  const [lockedCount, setLockedCount] = useState(result ? METRIC_META.length : 0);
  const [jitter, setJitter] = useState<number[]>(METRIC_META.map(() => 50));
  const [finalName, setFinalName] = useState(project.codename);
  const [strategy, setStrategy] = useState<ReleaseStrategy>(project.track === "hidden" ? "open" : "closed");
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (stage !== "rolling" || !hasResult) return;
    let locked = 0;
    const jitterTimer = window.setInterval(() => {
      setJitter(METRIC_META.map(() => 18 + Math.floor(Math.random() * 78)));
      sound.tick();
    }, 85);

    const lockTimer = window.setInterval(() => {
      locked += 1;
      setLockedCount(locked);
      sound.reveal();
      if (locked >= METRIC_META.length) {
        window.clearInterval(jitterTimer);
        window.clearInterval(lockTimer);
        setStage("done");
        const curRes = resultRef.current;
        const grand = curRes?.tier === "S" || curRes?.tier === "S+";
        sound.fanfare(grand);
        if (grand) {
          setShake(true);
          window.setTimeout(() => setShake(false), 550);
        }
      }
    }, 420);

    return () => {
      window.clearInterval(jitterTimer);
      window.clearInterval(lockTimer);
    };
  }, [stage, hasResult]);

  const startCeremony = () => {
    if (stage === "rolling") return;
    setLockedCount(0);
    setStage("rolling");
    if (!project.benchmarkResult) {
      onRunBenchmark(project.id);
    }
  };

  const skipAnimation = () => {
    if (!result) return;
    setLockedCount(METRIC_META.length);
    setStage("done");
    sound.fanfare(result.tier === "S" || result.tier === "S+");
  };

  const rollName = () => {
    const p = MODEL_NAME_PARTS.prefix[Math.floor(Math.random() * MODEL_NAME_PARTS.prefix.length)];
    const s = MODEL_NAME_PARTS.suffix[Math.floor(Math.random() * MODEL_NAME_PARTS.suffix.length)];
    setFinalName(`${p}${s}`);
  };

  const rivals = topActiveNpcModels(state.npcModels ?? [], 6);
  const servingReq = modelServingRequirements(getBlueprint(project.blueprintId), strategy);
  const availTf = freeTflops(state);
  const availTb = freeStorageTB(state);
  const enoughTf = availTf >= servingReq.servingTflops;
  const enoughTb = availTb >= servingReq.storageTB;
  const canPublish = enoughTf && enoughTb;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-3">
      <div className={`px-box bg-[#fdf6e3] w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-3 sm:p-4 space-y-3 ${shake ? "animate-px-shake" : ""}`}>
        <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2 gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#5b5570]">全球 AI 基准跑分评测</div>
            <h2 className="text-base sm:text-xl font-black truncate">
              {project.codename} · {ARCH_INFO[project.architecture].label} ({FOCUS_LABEL[project.focus]})
            </h2>
          </div>
          {stage !== "rolling" && (
            <button type="button" onClick={onClose} className="px-btn px-2 py-0.5 bg-white text-xs shrink-0">
              暂存返回
            </button>
          )}
        </div>

        {stage === "ready" && (
          <div className="py-6 sm:py-8 text-center space-y-4 bg-[#141222] text-white border-2 border-[#1e1b2e] p-4">
            <div className="flex justify-center">
              <PxIcon name="develop" size={40} />
            </div>
            <div className="text-base sm:text-lg font-black text-amber-300">权重已加载，评测集群就绪</div>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              数据分 {Math.round(project.dataScore)} · 分配算力 {project.allocatedTflops} TF
            </p>
            <button type="button" onClick={startCeremony} className="px-btn animate-px-gold px-6 py-2.5 bg-amber-400 text-[#1e1b2e] text-sm sm:text-base">
              开启全球基准跑分
            </button>
          </div>
        )}

        {(stage === "rolling" || stage === "done") && result && (
          <>
            <div className="bg-[#141222] text-white border-2 border-[#1e1b2e] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <PxIcon name={stage === "rolling" ? "bolt" : "check"} size={13} />
                  <span>{stage === "rolling" ? "正在实时跑分..." : "全部 8 项基准跑分完成"}</span>
                </span>
                {stage === "rolling" && (
                  <button type="button" onClick={skipAnimation} className="px-2 py-0.5 bg-white/15 text-xs border border-white/30">
                    跳过动画
                  </button>
                )}
              </div>

              {METRIC_META.map((m, idx) => {
                const locked = idx < lockedCount || stage === "done";
                const val = locked ? result[m.key] : jitter[idx];
                return (
                  <div key={m.key} className="space-y-0.5 tabular-nums">
                    <div className="flex items-center justify-between text-xs">
                      <span>
                        <b>{m.label}</b> <span className="text-slate-400 text-[11px]">({m.sub})</span>
                      </span>
                      <span className={`font-black ${locked ? "text-amber-300" : "text-slate-300"}`}>
                        {val} {locked ? "OK" : "..."}
                      </span>
                    </div>
                    <div className="h-3 bg-slate-800 border border-slate-600 overflow-hidden">
                      <div
                        className="h-full transition-all duration-100"
                        style={{ width: `${val}%`, backgroundColor: locked ? m.color : "#64748b" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {stage === "done" && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className={`border-2 border-[#1e1b2e] p-3 text-center ${tierBadgeClass(result.tier)}`}>
                    <div className="text-xs font-bold">综合评级</div>
                    <div className="text-4xl font-black leading-none my-1">{result.tier}</div>
                    <div className="text-xs font-black tabular-nums">综合均分 {result.overall} / 100</div>
                  </div>
                  <div className="sm:col-span-2 border-2 border-[#1e1b2e] bg-white p-2.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1">
                        <PxIcon name="trophy" size={14} />
                        <span>行业对比（超越 {result.rivalBeat}/{rivals.length} 竞品）</span>
                      </span>
                      <span className="text-rose-700">幻觉率 {result.hallucination}%</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] tabular-nums">
                      {rivals.map((r) => {
                        const beat = result.overall > r.overall;
                        return (
                          <div key={r.id} className={`px-1.5 py-0.5 border ${beat ? "bg-emerald-50 border-emerald-500 text-emerald-900" : "bg-slate-50 border-slate-300 text-slate-600"}`}>
                            {beat ? "超越 " : "低于 "}
                            {r.name} ({r.overall})
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-3 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-xs font-black shrink-0">最终发布名称</label>
                    <div className="flex flex-1 gap-1.5">
                      <input
                        value={finalName}
                        maxLength={28}
                        onChange={(e) => setFinalName(e.target.value)}
                        className="flex-1 bg-white border-2 border-[#1e1b2e] px-2.5 py-1 font-bold text-sm"
                      />
                      <button type="button" onClick={rollName} className="px-btn px-2.5 py-1 bg-white text-xs flex items-center gap-1">
                        <PxIcon name="dice" size={13} />
                        <span>随机</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-black mb-1.5">发布策略</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(Object.keys(STRATEGY_INFO) as ReleaseStrategy[]).map((k) => {
                        const info = STRATEGY_INFO[k];
                        const active = strategy === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => setStrategy(k)}
                            className={`px-btn text-left p-2 text-xs ${active ? "bg-amber-300" : "bg-white"}`}
                          >
                            <div className="font-black">{info.label}</div>
                            <div className="text-[11px] text-[#5b5570] font-normal mt-0.5">{info.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-white border-2 border-[#1e1b2e] px-2.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span className="flex flex-wrap items-center gap-2">
                      <span>上线占用：</span>
                      <span className="inline-flex items-center gap-1 font-bold">
                        <PxIcon name="bolt" size={12} /> {servingReq.servingTflops} TF (空闲 {availTf} TF)
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold">
                        <PxIcon name="storage" size={12} /> {servingReq.storageTB} TB (空闲 {availTb.toFixed(1)} TB)
                      </span>
                    </span>
                    {!canPublish && (
                      <span className="text-red-700 font-bold">
                        {!enoughTf ? "算力不足，请扩容或下架旧模型" : "存储不足，请扩容或清理数据集"}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onScrap(project.id)}
                      className="px-btn px-3 py-2 text-xs bg-slate-200 text-[#1e1b2e]"
                    >
                      放弃发布
                    </button>
                    <button
                      type="button"
                      disabled={!canPublish}
                      onClick={() => onPublish(project.id, finalName, strategy)}
                      className="px-btn px-5 py-2 text-sm bg-emerald-400 text-[#1e1b2e]"
                    >
                      正式发布上线
                    </button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
