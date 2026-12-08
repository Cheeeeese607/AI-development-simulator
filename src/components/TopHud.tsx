import { usedTflops } from "../game/engine";
import type { GameState } from "../game/types";
import { WEEKDAY_NAMES, calendarOf, fmtMoney, formatClock, freeStorageTB, totalStorageTB, totalTflops } from "../game/util";
import { PxIcon } from "./PixelIcons";

interface TopHudProps {
  state: GameState;
  menuPaused?: boolean;
  onOpenFacility: (tab: "company" | "settings" | "compute" | "data" | "stock") => void;
}

export function TopHud({ state, menuPaused = false, onOpenFacility }: TopHudProps) {
  const tflopsUsed = usedTflops(state);
  const tflopsTotal = totalTflops(state);
  const storageUsed = Math.max(0, totalStorageTB(state) - freeStorageTB(state));
  const storageTotal = totalStorageTB(state);
  const cal = calendarOf(state.totalMinutes);
  const isPaused = state.speed === 0 || menuPaused;
  const stockListed = Boolean(state.stock?.listed);
  const stockPct =
    stockListed && state.stock.prevPrice > 0
      ? ((state.stock.price - state.stock.prevPrice) / state.stock.prevPrice) * 100
      : 0;

  return (
    <header className="px-box bg-[#fdf6e3] sm:h-11 px-1.5 sm:px-2.5 py-1 sm:py-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1 sm:gap-2 relative z-30 shrink-0">
      {/* Left: Company Name & Level */}
      <button
        type="button"
        onClick={() => onOpenFacility("company")}
        className="px-btn px-1.5 sm:px-2 py-0.5 sm:py-1 bg-[#1e1b2e] text-[#fde047] text-[11px] sm:text-xs flex items-center gap-1 shrink-0 min-w-0 order-1"
        title="公司信息与成长"
      >
        <span className="font-black truncate max-w-[84px] sm:max-w-[150px]">{state.companyName}</span>
        <span className="px-1 bg-amber-400 text-[#1e1b2e] text-[10px] shrink-0">Lv.{state.level}</span>
      </button>

      {/* Center: Year/Month/Day + Clock + Speed Pill (always visible on mobile & desktop) */}
      <div className="flex items-center gap-1 tabular-nums shrink-0 order-2">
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
          title={menuPaused ? "打开菜单自动暂停中（可在设置关闭）" : "在设置中调整倍速与音效"}
          className={`px-btn px-1.5 sm:px-2 py-0.5 text-[11px] sm:text-xs flex items-center gap-1 ${
            isPaused ? "bg-rose-400 text-white" : "bg-amber-300 text-[#1e1b2e]"
          }`}
        >
          {isPaused ? <PxIcon name="pause" size={11} /> : <span>{state.speed}x</span>}
        </button>
      </div>

      {/* Right / Mobile Row 2: Money + Reputation + Compact Resources */}
      <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-1 sm:gap-1.5 tabular-nums text-[11px] sm:text-xs shrink-0 order-3">
        <div className="border-2 border-[#1e1b2e] bg-white px-1.5 sm:px-2 py-0.5 font-black text-emerald-800 flex items-center gap-1">
          <PxIcon name="money" size={13} />
          <span>{fmtMoney(state.funds)}</span>
        </div>
        {stockListed && (
          <button
            type="button"
            onClick={() => onOpenFacility("stock")}
            className="hidden md:flex border-2 border-[#1e1b2e] bg-white hover:bg-amber-50 px-1.5 sm:px-2 py-0.5 font-black items-center gap-1 shrink-0"
            title="公司股价（点击进入股票市场）"
          >
            <PxIcon name="stock" size={13} />
            <span>${state.stock.price.toFixed(1)}</span>
            <span className={`text-[10px] ${stockPct >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
              {stockPct >= 0 ? "+" : ""}
              {stockPct.toFixed(1)}%
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenFacility("company")}
          className="flex border-2 border-[#1e1b2e] bg-white hover:bg-amber-50 px-1.5 sm:px-2 py-0.5 font-bold text-amber-700 items-center gap-1 shrink-0"
          title="公司声望（点击查看公司成长）"
        >
          <PxIcon name="star" size={13} />
          <span className="sm:hidden text-[10px] text-[#5b5570]">声望</span>
          <span>{Math.round(state.reputation)}</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenFacility("compute")}
          className="flex border-2 border-[#1e1b2e] bg-white hover:bg-sky-50 px-1.5 sm:px-2 py-0.5 font-bold items-center gap-1 shrink-0"
          title="已占算力 / 总算力"
        >
          <PxIcon name="bolt" size={13} />
          <span>
            {tflopsUsed}/{tflopsTotal}
            <span className="sm:hidden text-[10px] text-[#5b5570] ml-0.5">TF</span>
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
      </div>
    </header>
  );
}
