import { useMemo, useState } from "react";
import { ARCH_INFO, BLUEPRINTS, FOCUS_LABEL, ROLE_INFO, TRACK_INFO, activeSynergies } from "../game/catalog";
import { freeTflops } from "../game/engine";
import { dataScoreOf, estimateProjectBudget } from "../game/formulas";
import type { Architecture, GameState, Track } from "../game/types";
import { fmtMoney, totalTflops } from "../game/util";
import { PxIcon } from "./PixelIcons";

interface NewProjectModalProps {
  state: GameState;
  onLaunch: (opts: {
    blueprintId: string;
    codename: string;
    architecture: Architecture;
    employeeIds: string[];
    datasetIds: string[];
    allocatedTflops: number;
  }) => void;
  onClose: () => void;
}

export function NewProjectModal({ state, onLaunch, onClose }: NewProjectModalProps) {
  const [track, setTrack] = useState<Track>("side");
  const list = useMemo(() => BLUEPRINTS.filter((b) => b.track === track), [track]);
  const [bpId, setBpId] = useState<string>(BLUEPRINTS.find((b) => b.track === "side")!.id);

  const bp = BLUEPRINTS.find((b) => b.id === bpId) ?? list[0];
  const [codename, setCodename] = useState(bp.name.split(" ")[0]);
  const [arch, setArch] = useState<Architecture>(bp.architecture);

  const idleEmployees = state.employees.filter((e) => !e.assignedProjectId).map((e) => e.id);
  const [empIds, setEmpIds] = useState<string[]>(
    idleEmployees.length > 0 ? idleEmployees.slice(0, 3) : state.employees.slice(0, 2).map((e) => e.id),
  );
  const [dsIds, setDsIds] = useState<string[]>(state.datasets.slice(0, 2).map((d) => d.id));
  const availTflops = freeTflops(state);
  const [alloc, setAlloc] = useState<number>(Math.max(20, Math.min(availTflops, bp.minTflops)));

  const selectTrack = (t: Track) => {
    setTrack(t);
    const first = BLUEPRINTS.find((b) => b.track === t && b.unlockLevel <= state.level) ?? BLUEPRINTS.find((b) => b.track === t)!;
    setBpId(first.id);
    setCodename(first.name.split(" ")[0]);
    setArch(first.architecture);
    setAlloc(Math.max(20, Math.min(availTflops, first.minTflops)));
  };

  const selectBp = (id: string) => {
    const b = BLUEPRINTS.find((x) => x.id === id)!;
    setBpId(id);
    setCodename(b.name.split(" ")[0]);
    setArch(b.architecture);
    setAlloc(Math.max(20, Math.min(availTflops, b.minTflops)));
  };

  const toggleEmp = (id: string) => {
    setEmpIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleDs = (id: string) => {
    setDsIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedTeam = state.employees.filter((e) => empIds.includes(e.id));
  const syns = activeSynergies(selectedTeam);
  const selectedDs = state.datasets.filter((d) => dsIds.includes(d.id));
  const dsEval = dataScoreOf(selectedDs, bp.focus, bp.minTflops);
  const budget = estimateProjectBudget(bp, selectedTeam, selectedDs, alloc, state.difficulty ?? "normal");

  const locked = bp.unlockLevel > state.level;
  const cantAfford = state.funds < budget.total;
  const noCompute = availTflops < 20;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-3">
      <div className="px-box bg-[#fdf6e3] w-full max-w-3xl max-h-[92dvh] overflow-y-auto p-3 sm:p-4 space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2">
          <h2 className="text-base sm:text-lg font-black flex items-center gap-1.5">
            <PxIcon name="develop" size={18} />
            <span>开发模型</span>
          </h2>
          <button type="button" onClick={onClose} className="px-btn px-2.5 py-0.5 bg-white text-xs flex items-center gap-1">
            <PxIcon name="close" size={11} />
            <span>关闭</span>
          </button>
        </div>

        {/* Category tabs */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {(["side", "flagship", "hidden"] as Track[]).map((t) => {
            const info = TRACK_INFO[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => selectTrack(t)}
                className={`px-btn p-1.5 sm:p-2 text-left text-xs ${track === t ? "bg-amber-300" : "bg-white"}`}
              >
                <div className="font-black" style={{ color: info.color }}>{info.label}</div>
                <div className="text-[11px] text-[#5b5570] font-normal hidden sm:block">{info.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Blueprints */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 sm:max-h-44 overflow-y-auto pr-1">
          {list.map((b) => {
            const dis = b.unlockLevel > state.level;
            const active = b.id === bp.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => selectBp(b.id)}
                className={`px-btn text-left p-2 text-xs ${active ? "bg-amber-200 ring-2 ring-amber-500" : dis ? "bg-slate-200" : "bg-white"}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-black">{b.name}</span>
                  <span className="text-[10px] px-1 border border-[#1e1b2e] bg-white shrink-0">
                    {dis ? `需Lv.${b.unlockLevel}` : FOCUS_LABEL[b.focus]}
                  </span>
                </div>
                <div className="text-[11px] text-[#5b5570] font-normal mt-0.5">{b.desc}</div>
                <div className="text-[11px] font-bold mt-1 tabular-nums text-[#1e1b2e]">
                  基础 {fmtMoney(b.cost)} · 约{b.days}天 · 推荐 {b.minTflops} TF
                </div>
              </button>
            );
          })}
        </div>

        {/* Codename + Architecture */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#f4ebd0] border-2 border-[#1e1b2e] p-2.5 text-xs">
          <div>
            <label className="font-black block mb-1">项目代号</label>
            <input
              value={codename}
              maxLength={24}
              onChange={(e) => setCodename(e.target.value)}
              className="w-full bg-white border-2 border-[#1e1b2e] px-2 py-1 font-bold"
            />
          </div>
          <div>
            <label className="font-black block mb-1">模型架构</label>
            <select
              value={arch}
              onChange={(e) => setArch(e.target.value as Architecture)}
              className="w-full bg-white border-2 border-[#1e1b2e] px-2 py-1 font-bold"
            >
              {(Object.keys(ARCH_INFO) as Architecture[]).map((a) => (
                <option key={a} value={a} disabled={ARCH_INFO[a].unlockLevel > state.level}>
                  {ARCH_INFO[a].label} {ARCH_INFO[a].unlockLevel > state.level ? `(需Lv.${ARCH_INFO[a].unlockLevel})` : `- ${ARCH_INFO[a].desc}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Team + Synergies */}
        <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black">参与成员 ({empIds.length} 人)</span>
            <span className="text-[11px] text-[#5b5570] tabular-nums">人力预算 +{fmtMoney(budget.staffCost)}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {state.employees.map((e) => {
              const sel = empIds.includes(e.id);
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => toggleEmp(e.id)}
                  className={`px-btn px-2 py-1 text-xs flex items-center gap-1 ${sel ? "bg-emerald-300" : "bg-slate-50"}`}
                >
                  <span className="w-3 h-3 border border-[#1e1b2e] bg-white inline-flex items-center justify-center">
                    {sel && <PxIcon name="check" size={10} />}
                  </span>
                  <span>{e.name}</span>
                  <span className="text-[10px] px-1 text-white" style={{ backgroundColor: ROLE_INFO[e.role].color }}>
                    {ROLE_INFO[e.role].label}
                  </span>
                </button>
              );
            })}
          </div>
          {syns.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {syns.map((s) => (
                <span key={s.id} className="text-[11px] font-bold px-2 py-0.5 bg-amber-100 border border-amber-600 text-amber-950 flex items-center gap-1">
                  <PxIcon name="bolt" size={11} />
                  <span>{s.name}：{s.desc}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Datasets + Compute */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-1.5">
            <div className="flex items-center justify-between font-black">
              <span>训练数据 ({dsIds.length}份 · +{fmtMoney(budget.dataCost)})</span>
              <span className="text-emerald-700 tabular-nums">数据分 {Math.round(dsEval.score)}</span>
            </div>
            <div className="max-h-24 overflow-y-auto space-y-1">
              {state.datasets.map((d) => {
                const sel = dsIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDs(d.id)}
                    className={`w-full text-left px-2 py-1 border border-[#1e1b2e] flex items-center justify-between gap-1 ${sel ? "bg-sky-100 font-bold" : "bg-slate-50"}`}
                  >
                    <span className="truncate flex items-center gap-1">
                      <span className="w-3 h-3 border border-[#1e1b2e] bg-white inline-flex items-center justify-center shrink-0">
                        {sel && <PxIcon name="check" size={9} />}
                      </span>
                      <span className="truncate">{d.name}</span>
                    </span>
                    <span className="text-[10px] text-[#5b5570] shrink-0">质{d.quality}/{d.sizeTB}TB</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-2 tabular-nums">
            <div className="flex items-center justify-between font-black">
              <span>分配算力</span>
              <span>空闲 {availTflops}/{totalTflops(state)} TF</span>
            </div>
            <input
              type="range"
              min={Math.min(20, availTflops)}
              max={Math.max(20, availTflops)}
              step={20}
              value={alloc}
              onChange={(e) => setAlloc(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex items-center justify-between text-[11px]">
              <span>当前：<b>{alloc} TF</b> {budget.computeCost > 0 && `(+${fmtMoney(budget.computeCost)})`}</span>
              <span className={alloc < bp.minTflops ? "text-amber-700 font-bold" : "text-emerald-700 font-bold"}>
                推荐 {bp.minTflops} TF
              </span>
            </div>
          </div>
        </div>

        {/* Dynamic Budget Breakdown */}
        <div className="bg-[#f4ebd0] border-2 border-[#1e1b2e] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
          <div className="text-[#5b5570]">
            预算：基础 {fmtMoney(budget.baseCost)} + 人力 {fmtMoney(budget.staffCost)} + 数据 {fmtMoney(budget.dataCost)}
            {budget.computeCost > 0 ? ` + 超配算力 ${fmtMoney(budget.computeCost)}` : ""}
          </div>
          <div className="font-black text-sm text-[#1e1b2e]">总预算：{fmtMoney(budget.total)}</div>
        </div>

        {/* Footer Submit */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-red-700">
            {locked && `需公司 Lv.${bp.unlockLevel}`}
            {!locked && cantAfford && `资金不足（需 ${fmtMoney(budget.total)}）`}
            {!locked && !cantAfford && noCompute && "可用算力不足 20 TF"}
          </div>
          <button
            type="button"
            disabled={locked || cantAfford || noCompute || empIds.length === 0}
            onClick={() =>
              onLaunch({
                blueprintId: bp.id,
                codename,
                architecture: arch,
                employeeIds: empIds,
                datasetIds: dsIds,
                allocatedTflops: alloc,
              })
            }
            className="px-btn px-4 sm:px-5 py-2 bg-emerald-400 text-xs sm:text-sm"
          >
            支付 {fmtMoney(budget.total)} 开始研发
          </button>
        </div>
      </div>
    </div>
  );
}
