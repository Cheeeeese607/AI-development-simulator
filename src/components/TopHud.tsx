import { usedTflops } from "../game/engine";
import type { GameState } from "../game/types";
import { WEEKDAY_NAMES, calendarOf, fmtMoney, formatClock, freeStorageTB, totalStorageTB, totalTflops } from "../game/util";
import { PxIcon } from "./PixelIcons";

interface TopHudProps {
  state: GameState;
  onOpenFacility: (tab: "company" | "settings" | "compute" | "data") => void;
}

export function TopHud({ state, onOpenFacility }: TopHudProps) {
  const tflopsUsed = usedTflops(state);
  const tflopsTotal = totalTflops(state);
  const storageUsed = Math.max(0, totalStorageTB(state) - freeStorageTB(state));
  const storageTotal = totalStorageTB(state);
  const cal = calendarOf(state.totalMinutes);

  return (
    <header className="px-box bg-[#fdf6e3] h-10 sm:h-11 px-1.5 sm:px-2.5 flex items-center justify-between gap-1 sm:gap-2 relative z-30 shrink-0 overflow-hidden">
      {/* Left: Company Name & Level */}
      <button
        type="button"
        onClick={() => onOpenFacility("company")}
        className="px-btn px-1.5 sm:px-2 py-0.5 sm:py-1 bg-[#1e1b2e] text-[#fde047] text-[11px] sm:text-xs flex items-center gap-1 shrink-0 min-w-0"
        title="公司信息与成长"
      >
        <span className="font-black truncate max-w-[66px] sm:max-w-[150px]">{state.companyName}</span>
        <span className="px-1 bg-amber-400 text-[#1e1b2e] text-[10px] shrink-0">Lv.{state.level}</span>
      </button>

      {/* Center: Year/Month/Day + Clock + Speed Pill (always visible on mobile & desktop) */}
      <div className="flex items-center gap-1 tabular-nums shrink-0">
        <div className="border-2 border-[#1e1b2e] bg-white px-1.5 sm:px-2 py-0.5 flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs">
          <span className="font-bold whitespace-nowrap">
            第{cal.year}年{cal.month}月{cal.dayOfMonth}日
          </span>
          <span className="hidden md:inline font-bold text-[#5b5570]">{WEEKDAY_NAMES[cal.weekday]}</span>
          <span className="font-black text-indigo-700">{formatClock(state.totalMinutes)}</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenFacility("settings")}
          title="在设置中调整倍速与音效"
          className={`px-btn px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs flex items-center gap-1 ${
            state.speed === 0 ? "bg-rose-400 text-white" : "bg-amber-300 text-[#1e1b2e]"
          }`}
        >
          {state.speed === 0 ? <PxIcon name="pause" size={11} /> : <span>{state.speed}x</span>}
        </button>
      </div>

      {/* Right: Money + Compact Resources */}
      <div className="flex items-center gap-1 sm:gap-1.5 tabular-nums text-[11px] sm:text-xs shrink-0">
        <div className="border-2 border-[#1e1b2e] bg-white px-1.5 sm:px-2 py-0.5 font-black text-emerald-800 flex items-center gap-1">
          <PxIcon name="money" size={13} />
          <span>{fmtMoney(state.funds)}</span>
        </div>
        <button
          type="button"
          onClick={() => onOpenFacility("compute")}
          className="hidden md:flex border-2 border-[#1e1b2e] bg-white hover:bg-sky-50 px-2 py-0.5 font-bold items-center gap-1"
          title="已占算力 / 总算力"
        >
          <PxIcon name="bolt" size={13} />
          <span>
            {tflopsUsed}/{tflopsTotal}
          </span>
        </button>
        <button
          type="button"
          onClick={() => onOpenFacility("data")}
          className="hidden lg:flex border-2 border-[#1e1b2e] bg-white hover:bg-emerald-50 px-2 py-0.5 font-bold items-center gap-1"
          title="已用存储 / 总存储容量"
        >
          <PxIcon name="storage" size={13} />
          <span>
            {storageUsed.toFixed(1)}/{storageTotal}TB
          </span>
        </button>
        <div className="hidden sm:flex border-2 border-[#1e1b2e] bg-white px-2 py-0.5 font-bold text-amber-700 items-center gap-1" title="公司声望">
          <PxIcon name="star" size={13} />
          <span>{Math.round(state.reputation)}</span>
        </div>
      </div>
    </header>
  );
}
