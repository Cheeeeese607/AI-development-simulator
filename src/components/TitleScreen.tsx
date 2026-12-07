import { useState } from "react";
import { api, type AuthUser, type CloudSaveMeta } from "../api/client";
import { TitleBackdropCanvas } from "../canvas/TitleBackdropCanvas";
import { loadGuestLocal, summarizeState } from "../game/save";
import type { GameState } from "../game/types";
import { fmtMoney } from "../game/util";
import { PxIcon } from "./PixelIcons";

export interface GamePrefs {
  soundOn: boolean;
  defaultSpeed: number;
  nightFastForward: boolean;
}

interface TitleScreenProps {
  user: AuthUser | null;
  googleEnabled: boolean;
  authError: string | null;
  cloudSaves: CloudSaveMeta[];
  prefs: GamePrefs;
  onUpdatePrefs: (next: Partial<GamePrefs>) => void;
  onAuthChange: (user: AuthUser | null) => Promise<void>;
  onStartNew: (companyName: string, mode: "guest" | "cloud", cloudSlot?: string) => void;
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
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("星火智算 AI");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const guestProbe = loadGuestLocal();
  const guestSummary = guestProbe.state ? summarizeState(guestProbe.state) : null;

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api.login(username.trim(), password);
      await onAuthChange(res.user);
      setPassword("");
    } catch (error) {
      setErr(error instanceof Error ? error.message : "登录失败");
    } finally {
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

      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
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
                    onClick={() => onStartNew(companyName, "cloud", slotId)}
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

        {/* Level 1 Main Menu */}
        {view === "main" && (
          <nav className="w-full max-w-[17rem] sm:max-w-xs flex flex-col gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setView("login")}
              className="px-menu-btn w-full py-2.5 sm:py-3 px-4 flex items-center justify-between text-sm sm:text-base"
            >
              <span className="flex items-center gap-3">
                <PxIcon name="login" size={20} />
                <span>登录</span>
              </span>
              {user ? (
                <span className="px-1.5 py-0.5 bg-emerald-400 border border-[#0f0d1a] text-[11px]">
                  {user.username.slice(0, 10)}
                </span>
              ) : (
                <PxIcon name="play" size={12} />
              )}
            </button>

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

        {/* Level 2: Login + Cloud Save Selection */}
        {view === "login" && (
          <div className="px-box w-full bg-[#fdf6e3] p-3.5 space-y-2.5 max-h-[60dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2">
              <button type="button" onClick={() => setView("main")} className="px-btn px-2.5 py-1 bg-white text-xs">
                ← 返回
              </button>
              <h2 className="font-black text-sm">{user ? "选择云端存档" : "登录云端账号"}</h2>
              <div className="w-12" />
            </div>

            {!user ? (
              <div className="space-y-2.5">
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
                  {(err || authError) && (
                    <div className="text-xs font-bold text-red-700 bg-red-100 border border-red-400 px-2 py-1">{err || authError}</div>
                  )}
                  <button disabled={busy} type="submit" className="px-btn w-full py-2 bg-sky-500 text-white text-sm">
                    {busy ? "登录中..." : "登录"}
                  </button>
                </form>
              </div>
            ) : (
              renderCloudSlotList()
            )}
          </div>
        )}

        {/* Level 2: Start Game */}
        {view === "start" && (
          <div className="px-box w-full bg-[#fdf6e3] p-3.5 space-y-2.5 max-h-[60dvh] overflow-y-auto">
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
                  <button type="button" onClick={() => onStartNew(companyName, "guest")} className="px-btn px-2.5 py-1 bg-white">
                    游客快速开局
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="bg-amber-100 border-2 border-amber-700 p-2 text-amber-950 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <PxIcon name="warning" size={14} />
                    <span>游客存档仅存本地浏览器，易丢失。</span>
                  </span>
                  <button type="button" onClick={() => setView("login")} className="px-btn px-2 py-1 bg-sky-500 text-white shrink-0">
                    去登录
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
                  <button
                    type="button"
                    onClick={() => onStartNew(companyName, "guest")}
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
          </div>
        )}
      </div>
    </div>
  );
}
