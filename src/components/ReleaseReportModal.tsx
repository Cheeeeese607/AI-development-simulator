import { STRATEGY_INFO } from "../game/formulas";
import type { GameState } from "../game/types";
import { fmtMoney } from "../game/util";
import { PxIcon } from "./PixelIcons";

interface ReleaseReportModalProps {
  state: GameState;
  modelId: string;
  onClose: () => void;
}

export function ReleaseReportModal({ state, modelId, onClose }: ReleaseReportModalProps) {
  const model = state.releasedModels.find((m) => m.id === modelId);
  if (!model) return null;

  const totalDaily = model.revenue.a + model.revenue.b + model.revenue.c;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-3">
      <div className="px-box bg-[#fdf6e3] w-full max-w-xl max-h-[92dvh] overflow-y-auto p-3 sm:p-4 space-y-3">
        <div className="bg-[#1e1b2e] text-[#fde047] px-3 py-2 flex items-center justify-between border-2 border-[#1e1b2e] gap-2">
          <div className="min-w-0">
            <div className="text-[10px] tracking-widest uppercase">AI WEEKLY · 发布首日快报</div>
            <h2 className="text-base sm:text-lg font-black truncate">
              《{model.name}》上市 · {model.tier}级 ({model.metrics.overall}分)
            </h2>
          </div>
          <span className="text-xs px-2 py-0.5 bg-amber-400 text-[#1e1b2e] font-black shrink-0">
            {STRATEGY_INFO[model.releaseStrategy].label}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center tabular-nums">
          <div className="border-2 border-[#1e1b2e] bg-white p-2">
            <div className="text-[11px] text-[#5b5570]">技术圈评分</div>
            <div className="text-xl font-black text-indigo-700">{model.techScore}</div>
          </div>
          <div className="border-2 border-[#1e1b2e] bg-white p-2">
            <div className="text-[11px] text-[#5b5570]">普通用户评分</div>
            <div className="text-xl font-black text-emerald-700">{model.userScore}</div>
          </div>
          <div className="border-2 border-[#1e1b2e] bg-white p-2">
            <div className="text-[11px] text-[#5b5570]">幻觉率</div>
            <div className={`text-xl font-black ${model.hallucinationRate >= 30 ? "text-red-600" : "text-[#1e1b2e]"}`}>
              {model.hallucinationRate}%
            </div>
          </div>
          <div className="border-2 border-[#1e1b2e] bg-white p-2">
            <div className="text-[11px] text-[#5b5570]">监管影响</div>
            <div className={`text-xl font-black ${model.regulatoryImpact > 0 ? "text-red-600" : "text-emerald-700"}`}>
              {model.regulatoryImpact > 0 ? `+${model.regulatoryImpact}%` : `${model.regulatoryImpact}%`}
            </div>
          </div>
        </div>

        <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-2.5 space-y-1">
          <div className="text-xs font-black flex items-center gap-1.5">
            <PxIcon name="news" size={14} />
            <span>科技媒体快讯</span>
          </div>
          {model.headlines.map((h, i) => (
            <div key={i} className="text-xs font-bold text-[#1e1b2e] bg-white border border-[#1e1b2e]/40 px-2 py-1">
              “{h}”
            </div>
          ))}
        </div>

        <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-1.5">
          <div className="text-xs font-black flex items-center gap-1.5">
            <PxIcon name="smile" size={14} />
            <span>各方评价</span>
          </div>
          {model.userComments.map((c, i) => (
            <div key={i} className="text-xs text-[#1e1b2e] bg-slate-50 border border-slate-200 px-2 py-1">
              {c}
            </div>
          ))}
        </div>

        <div className="border-2 border-[#1e1b2e] bg-emerald-50 p-2.5 space-y-2 tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-950 flex items-center gap-1">
              <PxIcon name="money" size={14} />
              <span>A/B/C 端首日预计收入</span>
            </span>
            <span className="text-sm font-black text-emerald-700">合计 {fmtMoney(totalDaily)} / 天</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-white border border-[#1e1b2e] p-1.5">
              <div className="text-[10px] text-[#5b5570]">A端 · 政企/科研</div>
              <div className="font-black text-indigo-700">{fmtMoney(model.revenue.a)}/天</div>
            </div>
            <div className="bg-white border border-[#1e1b2e] p-1.5">
              <div className="text-[10px] text-[#5b5570]">B端 · 企业API</div>
              <div className="font-black text-sky-700">{fmtMoney(model.revenue.b)}/天</div>
            </div>
            <div className="bg-white border border-[#1e1b2e] p-1.5">
              <div className="text-[10px] text-[#5b5570]">C端 · 个人订阅</div>
              <div className="font-black text-rose-700">{fmtMoney(model.revenue.c)}/天</div>
            </div>
          </div>
          <div className="text-[11px] text-[#5b5570] flex items-center gap-3">
            <span>上线占用：</span>
            <span className="inline-flex items-center gap-1"><PxIcon name="bolt" size={11} /> {model.servingTflops} TF</span>
            <span className="inline-flex items-center gap-1"><PxIcon name="storage" size={11} /> {model.storageTB} TB</span>
          </div>
          {model.releaseStrategy === "open" && (
            <div className="text-[11px] font-bold text-indigo-800">
              开源红利：技术圈声望大幅上涨，社区反馈数据已自动汇入数据仓库。
            </div>
          )}
        </div>

        <button type="button" onClick={onClose} className="px-btn w-full py-2.5 bg-amber-400 text-sm">
          确定
        </button>
      </div>
    </div>
  );
}
