import { useRef, useState } from "react";
import { api, type AuthUser, type CloudSaveMeta } from "../api/client";
import { TitleBackdropCanvas } from "../canvas/TitleBackdropCanvas";
import { DIFFICULTY_LIST } from "../game/catalog";
import { loadGuestLocal, summarizeState } from "../game/save";
import type { Difficulty, GameState } from "../game/types";
import { fmtMoney } from "../game/util";
import { PxIcon } from "./PixelIcons";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";

export interface GamePrefs {
  soundOn: boolean;
  defaultSpeed: number;
  nightFastForward: boolean;
  pauseOnMenu: boolean;
}

interface TitleScreenProps {
  user: AuthUser | null;
  googleEnabled: boolean;
  authError: string | null;
  cloudSaves: CloudSaveMeta[];
  prefs: GamePrefs;
  onUpdatePrefs: (next: Partial<GamePrefs>) => void;
  onAuthChange: (user: AuthUser | null) => Promise<void>;
  onStartNew: (companyName: string, mode: "guest" | "cloud", difficulty: Difficulty, cloudSlot?: string) => void;
  onLoadCloud: (slotId: string) => Promise<void>;
  onLoadGuest: (state: GameState, usedBackup: boolean) => void;
}

type MenuView = "main" | "login" | "start" | "settings";

export function TitleScreen({
  user,
  googleEnabled,
  authError,
  cloudSaves,
  prefs,
  onUpdatePrefs,
  onAuthChange,
  onStartNew,
  onLoadCloud,
  onLoadGuest,
}: TitleScreenProps) {
  const [view, setView] = useState<MenuView>(authError ? "login" : "main");
  const [loginReturnView, setLoginReturnView] = useState<"main" | "start">("main");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("星火智算 AI");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);

  const guestProbe = loadGuestLocal();
  const guestSummary = guestProbe.state ? summarizeState(guestProbe.state) : null;

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) {
      setErr("请先完成人机验证");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const res = await api.login(username.trim(), password, turnstileToken);
      await onAuthChange(res.user);
      setPassword("");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "登录失败");
    } finally {
      turnstileRef.current?.reset();
      setTurnstileToken(null);
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await api.logout();
      await onAuthChange(null);
    } finally {
      setBusy(false);
    }
  };

  const slots = ["autosave", "slot-1", "slot-2", "slot-3"];
  const slotLabel = (s: string) => (s === "autosave" ? "自动云存档" : `云存档 ${s.replace("slot-", "#")}`);

  const openLoginPage = (returnTo: "main" | "start" = "main") => {
    setLoginReturnView(returnTo);
    setView("login");
  };

  const renderDifficultySelector = () => (
    <div className="bg-[#f4ebd0] border-2 border-[#1e1b2e] p-2 space-y-1.5 text-xs">
      <div className="flex items-center justify-between">
        <label className="font-black">选择难度</label>
        <span className="text-[11px] text-[#5b5570]">
          {DIFFICULTY_LIST.find((d) => d.id === difficulty)?.desc}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {DIFFICULTY_LIST.map((d) => {
          const active = difficulty === d.id;
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setDifficulty(d.id)}
              className={`px-btn py-1.5 px-2 text-center ${
                active
                  ? d.id === "hard"
                    ? "bg-rose-400 text-white"
                    : d.id === "easy"
                      ? "bg-emerald-400 text-[#1e1b2e]"
                      : "bg-amber-400 text-[#1e1b2e]"
                  : "bg-white text-[#1e1b2e]"
              }`}
            >
              <div className="font-black text-xs">{d.label}</div>
              <div className={`text-[10px] tabular-nums ${active && d.id === "hard" ? "text-rose-100" : "text-[#5b5570]"}`}>
                开局 {fmtMoney(d.startFunds)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderCloudSlotList = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between bg-emerald-100 border-2 border-[#1e1b2e] px-2.5 py-1.5 text-xs">
        <div className="truncate">
          <span className="text-emerald-900">已登录：</span>
          <b className="text-sm">{user?.username}</b>
        </div>
        <button type="button" onClick={handleLogout} disabled={busy} className="px-btn px-2 py-0.5 bg-white shrink-0">
          退出
        </button>
      </div>

      <div className="bg-[#f4ebd0] border-2 border-[#1e1b2e] p-2 flex items-center gap-2 text-xs">
        <label className="font-black shrink-0">公司名称</label>
        <input
          type="text"
          maxLength={24}
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
          className="flex-1 min-w-0 bg-white border-2 border-[#1e1b2e] px-2 py-1 font-bold"
          placeholder="输入公司名称"
        />
      </div>

      {renderDifficultySelector()}

      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
        {slots.map((slotId) => {
          const found = cloudSaves.find((s) => s.slotId === slotId);
          return (
            <div key={slotId} className="border-2 border-[#1e1b2e] bg-white p-2 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-black">{slotLabel(slotId)}</div>
                {found ? (
                  <div className="text-[11px] text-[#5b5570] truncate tabular-nums">
                    {found.companyName} · Lv.{found.summary.level} · 第{found.summary.day}天 · {fmtMoney(found.summary.funds)}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-400">空存档位</div>
                )}
              </div>
              <div className="flex gap-1.5 shrink-0">
                {found && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onLoadCloud(slotId)}
                    className="px-btn px-2.5 py-1 bg-emerald-400"
                  >
                    读取
                  </button>
                )}
                {slotId !== "autosave" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onStartNew(companyName, "cloud", difficulty, slotId)}
                    className="px-btn px-2.5 py-1 bg-amber-300"
                  >
                    {found ? "新开覆盖" : "新建"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden text-[#1e1b2e] flex flex-col items-center justify-center p-3 sm:p-4 relative">
      {/* Seamless Looping Scrolling Pixel City Backdrop */}
      <TitleBackdropCanvas />

      {/* Top-Left Circular Login Button (Standalone Login Entry Only) */}
      {view !== "login" && (
        <button
          type="button"
          onClick={() => openLoginPage(view === "start" ? "start" : "main")}
          title={user ? `账号：${user.username}（点击管理登录）` : "账号登录"}
          aria-label={user ? `账号：${user.username}` : "登录"}
          className={`absolute top-3 left-3 sm:top-4 sm:left-4 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full border-[3px] border-[#0f0d1a] shadow-[0_3px_0_#0f0d1a] flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 ${
            user ? "bg-emerald-300 hover:bg-emerald-200" : "bg-[#fdf6e3] hover:bg-amber-200"
          }`}
        >
          <PxIcon name={user ? "user" : "login"} size={20} />
          {user && (
            <span
              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#0f0d1a]"
              aria-hidden="true"
            />
          )}
        </button>
      )}

      {/* Standalone Dedicated Login Page (Cannot Enter Game From Here) */}
      {view === "login" ? (
        <div className="relative z-10 w-full max-w-md px-box bg-[#fdf6e3] p-4 space-y-3 max-h-[88dvh] overflow-y-auto">
          <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2">
            <button type="button" onClick={() => setView(loginReturnView)} className="px-btn px-2.5 py-1 bg-white text-xs">
              ← 返回
            </button>
            <h2 className="font-black text-sm">账号登录</h2>
            <div className="w-12" />
          </div>

          {!user ? (
            <div className="space-y-2.5">
              <p className="text-xs text-[#5b5570]">登录账号以同步云端存档。登录后返回主菜单或「开始游戏」即可开局或读档。</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  window.location.href = "/api/auth/google";
                }}
                className="px-btn w-full py-2 bg-white text-sm flex items-center justify-center gap-2"
              >
                <span className="font-black text-sky-600">G</span>
                <span>Google 账号登录</span>
                {!googleEnabled && <span className="text-[10px] px-1 bg-amber-200 border border-[#1e1b2e]">未启用</span>}
              </button>

              <div className="flex items-center gap-2 text-[11px] text-[#5b5570]">
                <div className="flex-1 h-px bg-[#1e1b2e]/20" />
                <span>邮箱密码登录</span>
                <div className="flex-1 h-px bg-[#1e1b2e]/20" />
              </div>

              <form onSubmit={submitAuth} className="space-y-2">
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-white border-2 border-[#1e1b2e] px-2.5 py-1.5 text-sm"
                  placeholder="邮箱账号"
                />
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-white border-2 border-[#1e1b2e] px-2.5 py-1.5 text-sm"
                  placeholder="密码"
                />
                <TurnstileWidget
                  ref={turnstileRef}
                  action="login"
                  theme="light"
                  onTokenChange={setTurnstileToken}
                  onError={(msg) => {
                    if (msg) setErr(msg);
                  }}
                />
                {(err || authError) && (
                  <div className="text-xs font-bold text-red-700 bg-red-100 border border-red-400 px-2 py-1">{err || authError}</div>
                )}
                <button disabled={busy} type="submit" className="px-btn w-full py-2 bg-sky-500 text-white text-sm">
                  {busy ? "登录中..." : "登录"}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="border-2 border-[#1e1b2e] bg-emerald-100 p-3 space-y-1">
                <div className="flex items-center gap-2">
                  <PxIcon name="user" size={18} />
                  <span className="font-black text-sm">已登录：{user.username}</span>
                </div>
                <div className="text-[#5b5570] tabular-nums">
                  当前云端已有 {cloudSaves.length} 个存档。请返回并通过「开始游戏」进入或读取存档。
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button type="button" onClick={handleLogout} disabled={busy} className="px-btn flex-1 py-2 bg-white text-sm">
                  退出登录
                </button>
                <button type="button" onClick={() => setView(loginReturnView)} className="px-btn flex-1 py-2 bg-amber-300 text-sm">
                  返回{loginReturnView === "start" ? "开始游戏" : "主菜单"}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-4 sm:gap-5">
          {/* Centered Pixel Logo + Title */}
          <div className="flex flex-col items-center text-center select-none">
            <img
              src="/logo-pixel.png"
              alt="AI模型开发物语"
              className="w-48 sm:w-64 md:w-72 max-h-[25dvh] h-auto object-contain drop-shadow-[0_6px_0_rgba(10,8,20,0.9)]"
              style={{ imageRendering: "pixelated" }}
            />
            <h1 className="mt-1.5 text-xl sm:text-3xl font-black tracking-widest text-[#fde047] px-title-shadow">
              《AI模型开发物语》
            </h1>
          </div>

          {/* Level 1 Main Menu (Login moved to top-left circular button) */}
          {view === "main" && (
            <nav className="w-full max-w-[17rem] sm:max-w-xs flex flex-col gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => setView("start")}
                className="px-menu-btn w-full py-2.5 sm:py-3 px-4 flex items-center justify-between text-sm sm:text-base"
              >
                <span className="flex items-center gap-3">
                  <PxIcon name="play" size={20} />
                  <span>开始游戏</span>
                </span>
                <PxIcon name="play" size={12} />
              </button>

              <button
                type="button"
                onClick={() => setView("settings")}
                className="px-menu-btn w-full py-2.5 sm:py-3 px-4 flex items-center justify-between text-sm sm:text-base"
              >
                <span className="flex items-center gap-3">
                  <PxIcon name="settings" size={20} />
                  <span>设置</span>
                </span>
                <PxIcon name="play" size={12} />
              </button>

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-menu-btn w-full py-2.5 sm:py-3 px-4 flex items-center justify-between text-sm sm:text-base"
              >
                <span className="flex items-center gap-3">
                  <PxIcon name="exit" size={20} />
                  <span>退出</span>
                </span>
                <PxIcon name="play" size={12} />
              </button>
            </nav>
          )}

          {/* Level 2: Start Game */}
          {view === "start" && (
            <div className="px-box w-full bg-[#fdf6e3] p-3.5 space-y-2.5 max-h-[62dvh] overflow-y-auto">
              <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2">
                <button type="button" onClick={() => setView("main")} className="px-btn px-2.5 py-1 bg-white text-xs">
                  ← 返回
                </button>
                <h2 className="font-black text-sm">开始游戏</h2>
                <div className="w-12" />
              </div>

              {user ? (
                <>
                  {renderCloudSlotList()}
                  <div className="pt-2 border-t border-[#1e1b2e]/20 flex items-center justify-between text-xs">
                    <span className="text-[#5b5570]">或离线试玩</span>
                    <button
                      type="button"
                      onClick={() => onStartNew(companyName, "guest", difficulty)}
                      className="px-btn px-2.5 py-1 bg-white"
                    >
                      游客快速开局
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5 text-xs">
                  <div className="bg-amber-100 border-2 border-amber-700 p-2 text-amber-950 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <PxIcon name="warning" size={14} />
                      <span>未登录，游客存档仅存本地浏览器。</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openLoginPage("start")}
                      className="px-btn px-2.5 py-1 bg-sky-500 text-white shrink-0"
                    >
                      登录
                    </button>
                  </div>

                  {guestProbe.state && guestSummary && (
                    <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-sm">{guestProbe.state.companyName}</span>
                        <span className="px-1.5 py-0.5 bg-amber-200 border border-[#1e1b2e] font-bold">
                          Lv.{guestSummary.level} · 第{guestSummary.day}天
                        </span>
                      </div>
                      <div className="text-[#5b5570] tabular-nums">
                        资金 {fmtMoney(guestSummary.funds)} · 声望 {guestSummary.reputation}
                      </div>
                      <button
                        type="button"
                        onClick={() => onLoadGuest(guestProbe.state!, guestProbe.usedBackup)}
                        className="px-btn w-full py-2 bg-emerald-400 text-sm flex items-center justify-center gap-1.5"
                      >
                        <PxIcon name="play" size={14} />
                        <span>继续本地存档</span>
                      </button>
                    </div>
                  )}

                  <div className="border-2 border-[#1e1b2e] bg-[#f4ebd0] p-2.5 space-y-2">
                    <label className="font-black block">新公司名称</label>
                    <input
                      type="text"
                      maxLength={24}
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full bg-white border-2 border-[#1e1b2e] px-2.5 py-1 font-bold text-sm"
                    />
                    {renderDifficultySelector()}
                    <button
                      type="button"
                      onClick={() => onStartNew(companyName, "guest", difficulty)}
                      className="px-btn w-full py-2 bg-amber-400 text-sm flex items-center justify-center gap-1.5"
                    >
                      <PxIcon name="develop" size={16} />
                      <span>创办新公司 (游客进入)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Level 2: Settings */}
          {view === "settings" && (
            <div className="px-box w-full bg-[#fdf6e3] p-3.5 space-y-2.5 text-xs max-h-[60dvh] overflow-y-auto">
              <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2">
                <button type="button" onClick={() => setView("main")} className="px-btn px-2.5 py-1 bg-white text-xs">
                  ← 返回
                </button>
                <h2 className="font-black text-sm">系统设置</h2>
                <div className="w-12" />
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-2.5 flex items-center justify-between">
                <span className="font-black text-sm">游戏音效</span>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ soundOn: !prefs.soundOn })}
                  className={`px-btn px-3 py-1 flex items-center gap-1.5 ${prefs.soundOn ? "bg-emerald-400" : "bg-slate-200"}`}
                >
                  <PxIcon name={prefs.soundOn ? "soundOn" : "soundOff"} size={14} />
                  <span>{prefs.soundOn ? "开启" : "关闭"}</span>
                </button>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-2.5 space-y-2">
                <div className="font-black text-sm">默认模拟倍速</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 3, 10, 30].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onUpdatePrefs({ defaultSpeed: sp })}
                      className={`px-btn py-1.5 ${prefs.defaultSpeed === sp ? "bg-amber-400" : "bg-slate-50"}`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-2.5 flex items-center justify-between">
                <span className="font-black text-sm">夜间自动快进</span>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ nightFastForward: !prefs.nightFastForward })}
                  className={`px-btn px-3 py-1 flex items-center gap-1.5 ${prefs.nightFastForward ? "bg-indigo-600 text-white" : "bg-slate-200"}`}
                >
                  <PxIcon name="moon" size={14} />
                  <span>{prefs.nightFastForward ? "已开启" : "已关闭"}</span>
                </button>
              </div>

              <div className="border-2 border-[#1e1b2e] bg-white p-2.5 flex items-center justify-between">
                <div>
                  <div className="font-black text-sm">打开各级菜单时暂停游戏</div>
                  <div className="text-[11px] text-[#5b5570]">展开菜单、抽屉面板或立项窗口时自动暂停时间</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ pauseOnMenu: !prefs.pauseOnMenu })}
                  className={`px-btn px-3 py-1 shrink-0 flex items-center gap-1.5 ${prefs.pauseOnMenu ? "bg-amber-400" : "bg-slate-200"}`}
                >
                  <PxIcon name={prefs.pauseOnMenu ? "pause" : "play"} size={14} />
                  <span>{prefs.pauseOnMenu ? "已开启" : "已关闭"}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
