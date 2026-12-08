import { STOCK_NEWS_BEAR, STOCK_NEWS_BULL } from "./catalog";
import type { GameState, StockMarketState, StockNewsItem } from "./types";
import { addLog, clamp, dailyRevenueTotal, dayOf, newId, pickOne, rnd, toast } from "./util";

export const STOCK_FEE_RATE = 0.002;

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createInitialStockState(listed = false, day = 1, initialPrice = 100): StockMarketState {
  const px = round2(Math.max(5, initialPrice));
  return {
    listed,
    ticker: "AIMD",
    listedAtDay: listed ? day : 0,
    price: px,
    prevPrice: px,
    fairValue: px,
    sentiment: listed ? 0.04 : 0,
    totalShares: 100_000,
    ownedShares: 0,
    avgBuyPrice: 0,
    realizedPnl: 0,
    history: listed ? [{ day, price: px, changePct: 0, reason: "正式敲钟上市 (IPO)" }] : [],
    news: listed
      ? [
          {
            id: "stk0",
            day,
            minute: Math.max(0, (day - 1) * 1440),
            title: "公司正式登陆科技板块敲钟上市！",
            impactPct: 0,
            kind: "good",
          },
        ]
      : [],
  };
}

export function computeStockFairValue(s: GameState): number {
  const rev = dailyRevenueTotal(s);
  const bestActiveOverall = s.releasedModels
    .filter((m) => m.status !== "retired")
    .reduce((mx, m) => Math.max(mx, m.metrics.overall), 0);
  const raw =
    80 +
    Math.sqrt(Math.max(0, rev)) * 0.75 +
    s.reputation * 0.06 +
    s.userRep * 0.65 +
    s.techCommunityRep * 0.35 +
    bestActiveOverall * 0.6 -
    s.regulatoryRisk * 0.85;
  return round2(clamp(raw, 25, 1500));
}

function pushStockNews(s: GameState, title: string, impactPct: number, kind: StockNewsItem["kind"]): void {
  s.stock.news.unshift({
    id: newId(s, "stk"),
    day: dayOf(s.totalMinutes),
    minute: s.totalMinutes,
    title,
    impactPct: Number((impactPct * 100).toFixed(2)),
    kind,
  });
  if (s.stock.news.length > 20) s.stock.news.length = 20;
}

export function listCompanyStock(s: GameState): void {
  if (s.stock?.listed) return;
  const day = dayOf(s.totalMinutes);
  const fv = computeStockFairValue(s);
  s.stock = createInitialStockState(true, day, fv);
  s.stock.sentiment = 0.05;
  s.stock.news = [
    {
      id: newId(s, "stk"),
      day,
      minute: s.totalMinutes,
      title: `${s.companyName} ($AIMD) 正式敲钟上市，发行价 $${fv.toFixed(2)}`,
      impactPct: 0,
      kind: "good",
    },
  ];
  addLog(s, "business", "公司正式敲钟上市 (IPO)", `股票代码 $${s.stock.ticker} 挂牌交易，发行价 $${fv.toFixed(2)}`, true);
  toast(s, `公司敲钟上市！股票 $${s.stock.ticker} 发行价 $${fv.toFixed(2)}`, "good");
}

export function applyStockShock(
  s: GameState,
  pctDelta: number,
  title: string,
  sentimentDelta?: number,
  silentToast = false,
): number {
  if (!s.stock?.listed) return 0;
  const pct = clamp(pctDelta, -0.28, 0.35);
  s.stock.price = clamp(round2(s.stock.price * (1 + pct)), 5, 9999);
  s.stock.sentiment = clamp(s.stock.sentiment + (sentimentDelta ?? pct * 0.45), -0.35, 0.35);
  const kind: StockNewsItem["kind"] = pct > 0.005 ? "good" : pct < -0.005 ? "bad" : "neutral";
  pushStockNews(s, title, pct, kind);
  if (!silentToast && Math.abs(pct) >= 0.03) {
    const sign = pct >= 0 ? "+" : "";
    toast(
      s,
      `股市异动：$${s.stock.ticker} ${sign}${(pct * 100).toFixed(1)}%（现价 $${s.stock.price.toFixed(2)}）`,
      pct > 0 ? "good" : "bad",
    );
  }
  return pct;
}

export function stepDailyStockMarket(s: GameState): void {
  if (!s.stock?.listed) return;
  const day = dayOf(s.totalMinutes);
  s.stock.fairValue = computeStockFairValue(s);
  const prevPrice = s.stock.prevPrice > 0 ? s.stock.prevPrice : s.stock.price;

  const gapRatio = (s.stock.fairValue - s.stock.price) / Math.max(10, s.stock.price);
  const fairPull = clamp(gapRatio * 0.08, -0.04, 0.04);
  const sentPull = clamp(s.stock.sentiment * 0.14, -0.05, 0.05);
  const noise = (rnd(s) - 0.5) * 0.075;

  let macroShock = 0;
  let reason: string | undefined;
  if (rnd(s) < 0.12) {
    const bullBias = clamp(0.5 + s.stock.sentiment * 0.35 - s.regulatoryRisk * 0.002, 0.25, 0.75);
    const isBull = rnd(s) < bullBias;
    const mag = 0.035 + rnd(s) * 0.04;
    macroShock = isBull ? mag : -mag;
    reason = isBull ? pickOne(s, STOCK_NEWS_BULL) : pickOne(s, STOCK_NEWS_BEAR);
    s.stock.sentiment = clamp(s.stock.sentiment + macroShock * 0.35, -0.35, 0.35);
    pushStockNews(s, reason, macroShock, isBull ? "good" : "bad");
  }

  const totalDrift = clamp(fairPull + sentPull + noise + macroShock, -0.18, 0.22);
  s.stock.price = clamp(round2(s.stock.price * (1 + totalDrift)), 5, 9999);
  s.stock.sentiment *= 0.84;

  const dayChangePct = prevPrice > 0 ? ((s.stock.price - prevPrice) / prevPrice) * 100 : 0;
  s.stock.history.push({
    day,
    price: s.stock.price,
    changePct: Number(dayChangePct.toFixed(2)),
    ...(reason ? { reason } : {}),
  });
  if (s.stock.history.length > 60) {
    s.stock.history = s.stock.history.slice(-60);
  }
  s.stock.prevPrice = s.stock.price;
}
