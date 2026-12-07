import type { AnnualAwardsRecord } from "../game/types";
import { fmtMoney } from "../game/util";
import { PxIcon, type PxIconName } from "./PixelIcons";

interface AnnualAwardsModalProps {
  record: AnnualAwardsRecord;
  onClose: () => void;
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

export function AnnualAwardsModal({ record, onClose }: AnnualAwardsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 sm:p-3">
      <div className="px-box bg-[#fdf6e3] w-full max-w-3xl max-h-[92dvh] overflow-y-auto p-3 sm:p-4 space-y-3">
        <div className="bg-[#1e1b2e] text-[#fde047] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 border-2 border-[#1e1b2e]">
          <div>
            <div className="text-[11px] tracking-wider text-amber-200">
              1月1日 · 全球 AI 模型年度大赏{record.themeTitle ? ` · 年度主题：${record.themeTitle}` : ""}
            </div>
            <h2 className="text-base sm:text-lg font-black">第 {record.year - 1} 年度全球模型评选结果</h2>
          </div>
          {record.totalCash > 0 || record.totalRep > 0 ? (
            <div className="px-2.5 py-1 bg-amber-400 text-[#1e1b2e] font-black text-xs tabular-nums">
              累计奖励：{fmtMoney(record.totalCash)} · 声望 +{record.totalRep}
            </div>
          ) : (
            <div className="px-2.5 py-1 bg-slate-700 text-slate-200 font-bold text-xs">重在参与</div>
          )}
        </div>

        <div className="border-2 border-[#1e1b2e] bg-amber-50 px-3 py-2 text-xs font-bold text-[#1e1b2e]">
          {record.summary}
        </div>

        {/* Awards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {record.awards.map((a) => (
            <div
              key={a.id}
              className={`border-2 border-[#1e1b2e] p-2.5 text-xs space-y-1 ${
                a.playerOutcome === "winner"
                  ? "bg-amber-200"
                  : a.playerOutcome === "nominee"
                    ? "bg-sky-100"
                    : "bg-white"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-black text-sm flex items-center gap-1.5">
                  <PxIcon name={AWARD_ICON[a.id] ?? "trophy"} size={15} />
                  <span>{a.title}</span>
                </span>
                {a.playerOutcome === "winner" && (
                  <span className="px-1.5 py-0.5 bg-amber-400 border border-[#1e1b2e] font-black text-[10px] flex items-center gap-1">
                    <PxIcon name="trophy" size={11} />
                    <span>获奖</span>
                  </span>
                )}
                {a.playerOutcome === "nominee" && (
                  <span className="px-1.5 py-0.5 bg-sky-300 border border-[#1e1b2e] font-black text-[10px] flex items-center gap-1">
                    <PxIcon name="medal" size={11} />
                    <span>提名</span>
                  </span>
                )}
              </div>
              <div className="text-[#1e1b2e]">
                冠军：<b>{a.winnerName}</b> <span className="text-[#5b5570]">({a.winnerStudio} · {a.winnerScore}分)</span>
              </div>
              {a.playerModelName && (
                <div className="text-[11px] text-[#5b5570] tabular-nums">
                  我方最高：{a.playerModelName} (第{a.playerRank}名)
                  {a.cashBonus > 0 && (
                    <b className="text-emerald-800 ml-1">
                      +{fmtMoney(a.cashBonus)} / 声望+{a.repBonus}
                    </b>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Global Top 10 Leaderboard */}
        <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-2 text-xs tabular-nums">
          <div className="font-black text-sm flex items-center gap-1.5">
            <PxIcon name="chart" size={15} />
            <span>全球综合模型榜 TOP 10</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-[#1e1b2e] text-[11px] text-[#5b5570]">
                  <th className="py-1 pr-2">#</th>
                  <th className="py-1 pr-2">模型</th>
                  <th className="py-1 pr-2">公司</th>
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
                {record.topRanking.map((row, idx) => (
                  <tr
                    key={`${row.studio}-${row.name}-${idx}`}
                    className={`border-b border-slate-200 ${row.isPlayer ? "bg-amber-100 font-black" : ""}`}
                  >
                    <td className="py-1 pr-2">{idx + 1}</td>
                    <td className="py-1 pr-2">{row.name}</td>
                    <td className="py-1 pr-2 text-[#5b5570]">{row.studio}</td>
                    <td className="py-1 pr-2 text-indigo-800 font-bold">{row.overall}</td>
                    <td className="py-1 pr-2">{row.coding}</td>
                    <td className="py-1 pr-2">{row.art}</td>
                    <td className="py-1 pr-2">{row.agi}</td>
                    <td className="py-1 pr-2">{row.safety}</td>
                    <td className="py-1 pr-2 text-sky-700">{row.speed}</td>
                    <td className="py-1 text-emerald-700">{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <button type="button" onClick={onClose} className="px-btn w-full py-2.5 bg-emerald-400 text-sm">
          领取奖励并进入新的一年
        </button>
      </div>
    </div>
  );
}
