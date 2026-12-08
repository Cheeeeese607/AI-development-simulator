import { useCallback, useEffect, useRef, useState } from "react";
import { api, type AuthUser, type CloudSaveMeta } from "./api/client";
import { OfficeCanvas } from "./canvas/OfficeCanvas";
import { PixelAvatar } from "./canvas/PixelAvatar";
import { AnnualAwardsModal } from "./components/AnnualAwardsModal";
import { BenchmarkModal } from "./components/BenchmarkModal";
import { EventModal } from "./components/EventModal";
import { FacilityDrawer, type FacilityTab } from "./components/FacilityDrawer";
import { NewProjectModal } from "./components/NewProjectModal";
import { PxIcon, type PxIconName } from "./components/PixelIcons";
import { ProjectsPanel } from "./components/ProjectsPanel";
import { ReleaseReportModal } from "./components/ReleaseReportModal";
import { TitleScreen, type GamePrefs } from "./components/TitleScreen";
import { TopHud } from "./components/TopHud";
import { ROLE_INFO } from "./game/catalog";
import {
  acceptFunding,
  acquireDataset,
  advanceMinutes,
  assignEmployeeToProject,
  buyHardware,
  buyStock,
  canSkipNight,
  cancelCloud,
  createInitialState,
  deleteDataset,
  dismissAwards,
  dismissReport,
  dismissToast,
  dismissToasts,
  fireEmployee,
  handleEventChoice,
  hireEmployee,
  publishProjectModel,
  refreshCandidatesNow,
  rentCloud,
  retireModel,
  runProjectBenchmark,
  scrapProject,
  selectTechRoute,
  sellStock,
  setSpeed,
  skipNight,
  startProject,
  toggleNightFastForward,
  triggerEmployeeAction,
  updateSchedule,
  upgradeCompany,
} from "./game/engine";
import { buildSavePayload, saveGuestLocal, summarizeState, validateAndMigrateSave } from "./game/save";
import { sound } from "./game/sound";
import type { Architecture, Difficulty, GameState, ReleaseStrategy, TechRoute } from "./game/types";
import { getProject } from "./game/util";

const PREFS_KEY = "ai_dev_story_prefs_v1";

function loadPrefs(): GamePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { soundOn: true, defaultSpeed: 1, nightFastForward: true, pauseOnMenu: true };
    const p = JSON.parse(raw) as Partial<GamePrefs>;
    return {
      soundOn: typeof p.soundOn === "boolean" ? p.soundOn : true,
      defaultSpeed: typeof p.defaultSpeed === "number" ? p.defaultSpeed : 1,
      nightFastForward: typeof p.nightFastForward === "boolean" ? p.nightFastForward : true,
      pauseOnMenu: typeof p.pauseOnMenu === "boolean" ? p.pauseOnMenu : true,
    };
  } catch {
    return { soundOn: true, defaultSpeed: 1, nightFastForward: true, pauseOnMenu: true };
  }
}

const FAB_MENU_ITEMS: { id: FacilityTab; icon: PxIconName; label: string }[] = [
  { id: "staff", icon: "staff", label: "员工管理" },
  { id: "recruit", icon: "recruit", label: "员工招募" },
  { id: "compute", icon: "compute", label: "算力机房" },
  { id: "data", icon: "data", label: "数据仓库" },
  { id: "models", icon: "models", label: "模型运营" },
  { id: "ranking", icon: "ranking", label: "全球榜单" },
  { id: "company", icon: "company", label: "公司成长" },
  { id: "stock", icon: "stock", label: "股票市场" },
  { id: "log", icon: "log", label: "研发日志" },
  { id: "settings", icon: "settings", label: "设置" },
];

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSaves, setCloudSaves] = useState<CloudSaveMeta[]>([]);
  const [activeCloudSlot, setActiveCloudSlot] = useState<string>("autosave");
  const [saveLabel, setSaveLabel] = useState<string>("本地保存");
  const [game, setGame] = useState<GameState | null>(null);
  const [prefs, setPrefs] = useState<GamePrefs>(() => loadPrefs());

  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [benchmarkProjId, setBenchmarkProjId] = useState<string | null>(null);
  const [facilityTab, setFacilityTab] = useState<FacilityTab | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const gameRef = useRef(game);
  const userRef = useRef(user);
  const slotRef = useRef(activeCloudSlot);
  const toastSeenAtRef = useRef<Map<string, number>>(new Map());
  const menuPausedRef = useRef(false);

  const menuPaused = prefs.pauseOnMenu && (menuOpen || facilityTab !== null || showNewProject);

  gameRef.current = game;
  userRef.current = user;
  slotRef.current = activeCloudSlot;
  menuPausedRef.current = menuPaused;

  useEffect(() => {
    sound.enabled = prefs.soundOn;
  }, [prefs.soundOn]);

  const updatePrefs = useCallback((patch: Partial<GamePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      sound.enabled = next.soundOn;
      return next;
    });
  }, []);

  const refreshSavesList = useCallback(async () => {
    try {
      const res = await api.listSaves();
      setCloudSaves(res.saves);
    } catch {
      setCloudSaves([]);
    }
  }, []);

  const handleAuthChange = useCallback(
    async (nextUser: AuthUser | null) => {
      setUser(nextUser);
      if (nextUser) {
        await refreshSavesList();
        setSaveLabel(`已登录:${nextUser.username}`);
      } else {
        setCloudSaves([]);
        setSaveLabel("本地保存");
      }
    },
    [refreshSavesList],
  );

  // Bootstrap session check, providers & OAuth callback error handling
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("auth_error");
    if (err) {
      const msgMap: Record<string, string> = {
        google_not_configured: "Google 登录尚未配置 OAuth 密钥，请先通过 wrangler secret 设置 GOOGLE_CLIENT_ID 与 GOOGLE_CLIENT_SECRET，或使用邮箱密码登录。",
        google_cancelled: "已取消 Google 授权登录。",
        google_state_expired: "Google 登录状态已过期，请重试。",
        google_token_failed: "Google 授权令牌交换失败，请检查回调地址与密钥配置。",
        google_userinfo_failed: "获取 Google 用户信息失败，请重试。",
      };
      setAuthError(msgMap[err] ?? `登录失败：${err}`);
      params.delete("auth_error");
      const nextUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : "");
      window.history.replaceState({}, "", nextUrl);
    }
    void api
      .providers()
      .then((res) => setGoogleEnabled(res.googleEnabled))
      .catch(() => {});
    void api
      .me()
      .then((res) => handleAuthChange(res.user))
      .catch(() => {});
  }, [handleAuthChange]);

  const saveLocalNow = useCallback((st: GameState) => {
    saveGuestLocal(st);
    setSaveLabel(userRef.current ? "已存本地(未传云端)" : "已存本地");
  }, []);

  const saveCloudNow = useCallback(async (st: GameState, targetSlot?: string) => {
    saveGuestLocal(st);
    const slot = targetSlot ?? slotRef.current;
    if (!userRef.current) {
      setSaveLabel("未登录(已存本地)");
      return;
    }
    try {
      setSaveLabel("云端上传中...");
      const payload = buildSavePayload(st);
      const res = await api.putSave(slot, payload);
      setSaveLabel("已同步云端");
      setCloudSaves((prev) => {
        const meta: CloudSaveMeta = {
          slotId: slot,
          companyName: st.companyName,
          saveVersion: payload.saveVersion,
          summary: summarizeState(st),
          updatedAt: res.updatedAt,
        };
        return [meta, ...prev.filter((s) => s.slotId !== slot)];
      });
    } catch {
      setSaveLabel("云同步失败(已存本地)");
    }
  }, []);

  // Client-only simulation loop: 1s = 1 game min at 1x
  useEffect(() => {
    if (!game) return;
    let carry = 0;
    let last = performance.now();

    const timer = window.setInterval(() => {
      const now = performance.now();
      const dtSec = Math.min(2.0, (now - last) / 1000);
      last = now;

      const cur = gameRef.current;
      if (!cur || cur.speed <= 0 || menuPausedRef.current || cur.pendingEvent || cur.pendingReport || cur.pendingAwards || benchmarkProjId) {
        return;
      }

      const everyoneOff = cur.employees.length > 0 && cur.employees.every((e) => e.activity === "offduty");
      const effSpeed = cur.nightFastForward && everyoneOff ? Math.max(cur.speed, 12) : cur.speed;
      carry += dtSec * effSpeed;

      const steps = Math.floor(carry);
      if (steps > 0) {
        carry -= steps;
        setGame((prev) => (prev ? advanceMinutes(prev, Math.min(steps, 60)) : prev));
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [Boolean(game), benchmarkProjId]);

  // Local-only autosave every 60s (never hits Cloudflare network)
  useEffect(() => {
    if (!game) return;
    const t = window.setInterval(() => {
      if (gameRef.current) saveGuestLocal(gameRef.current);
    }, 60_000);
    return () => window.clearInterval(t);
  }, [Boolean(game)]);

  // Record arrival timestamp for each toast ID without resetting on state ticks
  useEffect(() => {
    const map = toastSeenAtRef.current;
    if (!game) {
      map.clear();
      return;
    }
    const now = Date.now();
    const activeIds = new Set(game.toasts.map((t) => t.id));
    for (const id of map.keys()) {
      if (!activeIds.has(id)) map.delete(id);
    }
    for (const t of game.toasts) {
      if (!map.has(t.id)) map.set(t.id, now);
    }
  }, [game?.toasts]);

  // Sweep expired toasts strictly after 5 seconds
  useEffect(() => {
    if (!game) return;
    const t = window.setInterval(() => {
      const now = Date.now();
      const expired: string[] = [];
      for (const [id, ts] of toastSeenAtRef.current.entries()) {
        if (now - ts >= 5000) expired.push(id);
      }
      if (expired.length > 0) {
        for (const id of expired) toastSeenAtRef.current.delete(id);
        setGame((prev) => (prev ? dismissToasts(prev, expired) : prev));
      }
    }, 400);
    return () => window.clearInterval(t);
  }, [Boolean(game)]);

  const startNewGame = (companyName: string, mode: "guest" | "cloud", difficulty: Difficulty = "normal", cloudSlot = "slot-1") => {
    sound.click();
    const fresh = createInitialState(companyName, difficulty);
    fresh.speed = prefs.defaultSpeed;
    fresh.nightFastForward = prefs.nightFastForward;
    setGame(fresh);
    setSelectedEmpId(null);
    setMenuOpen(false);
    if (mode === "cloud" && user) {
      setActiveCloudSlot(cloudSlot);
      void saveCloudNow(fresh, cloudSlot);
    } else {
      saveLocalNow(fresh);
    }
  };

  const loadCloudSlot = async (slotId: string) => {
    const res = await api.getSave(slotId);
    const migrated = validateAndMigrateSave(res.save);
    setActiveCloudSlot(slotId);
    setGame(migrated);
    setFacilityTab(null);
    setMenuOpen(false);
    saveGuestLocal(migrated);
    setSaveLabel("已载入云存档");
  };

  const loadGuest = (st: GameState, usedBackup: boolean) => {
    sound.click();
    setGame(st);
    setMenuOpen(false);
    setSaveLabel(usedBackup ? "已从备份恢复" : "本地保存");
  };

  if (!game) {
    return (
      <TitleScreen
        user={user}
        googleEnabled={googleEnabled}
        authError={authError}
        cloudSaves={cloudSaves}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onAuthChange={handleAuthChange}
        onStartNew={startNewGame}
        onLoadCloud={loadCloudSlot}
        onLoadGuest={loadGuest}
      />
    );
  }

  const benchmarkProject = benchmarkProjId ? game.projects.find((p) => p.id === benchmarkProjId) ?? null : null;
  const selectedEmp = selectedEmpId ? game.employees.find((e) => e.id === selectedEmpId) ?? null : null;
  const selectedProj = selectedEmp ? getProject(game, selectedEmp.assignedProjectId) : undefined;
  const nightSkippable = canSkipNight(game);

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-screen overflow-hidden overscroll-none bg-[#1b1829] p-1 sm:p-1.5 flex flex-col gap-1 sm:gap-1.5">
      {/* Compact Single-Row Top Bar */}
      <TopHud
        state={game}
        menuPaused={menuPaused}
        onOpenFacility={(tab) => {
          sound.click();
          setMenuOpen(false);
          setFacilityTab(tab);
        }}
      />

      {/* Full-Viewport 2D Pixel Office + Floating Kairosoft Overlays */}
      <main className="px-box flex-1 min-h-0 overflow-hidden relative bg-[#141222]">
        <OfficeCanvas
          state={game}
          selectedEmpId={selectedEmpId}
          onSelectEmployee={(id) => {
            sound.click();
            setSelectedEmpId(id);
            setMenuOpen(false);
          }}
        />

        {/* Top-Left Kairosoft Action Cluster (Menu + Develop + Skip Night) + Below-Menu Toast Stack */}
        <div className="pointer-events-none absolute top-2 left-2 z-30 flex flex-col items-start gap-1.5 max-w-[calc(100%-1rem)]">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                sound.click();
                setMenuOpen((v) => !v);
              }}
              className={`px-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                menuOpen ? "bg-rose-500 text-white" : "bg-amber-400 text-[#1e1b2e]"
              }`}
            >
              <PxIcon name={menuOpen ? "close" : "menu"} size={14} />
              <span>菜单</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.click();
                setMenuOpen(false);
                setShowNewProject(true);
              }}
              className="px-btn bg-emerald-400 px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <PxIcon name="develop" size={14} />
              <span>开发模型</span>
            </button>

            {nightSkippable && (
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  setMenuOpen(false);
                  setGame((prev) => (prev ? skipNight(prev) : prev));
                }}
                className="px-btn animate-px-gold bg-indigo-600 text-amber-200 px-3 py-1.5 text-xs flex items-center gap-1.5"
                title="全员已下班，立即跳过夜晚至上班时间"
              >
                <PxIcon name="skipNight" size={14} />
                <span>跳过夜晚</span>
              </button>
            )}
          </div>

          {menuOpen && (
            <div className="pointer-events-auto px-box bg-[#fdf6e3] p-2 grid grid-cols-3 gap-1.5 w-60 sm:w-64 shadow-[4px_4px_0_#0f0d1a]">
              {FAB_MENU_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    sound.click();
                    setMenuOpen(false);
                    setFacilityTab(item.id);
                  }}
                  className="relative px-btn bg-white hover:bg-amber-200 py-2 px-1 flex flex-col items-center justify-center gap-1 text-xs"
                >
                  {item.id === "stock" && game.level < 5 && (
                    <span className="absolute top-0.5 right-0.5 px-1 bg-slate-200 border border-[#1e1b2e] text-[9px] font-black leading-tight">
                      Lv.5
                    </span>
                  )}
                  <PxIcon name={item.icon} size={18} />
                  <span className="font-bold text-[11px]">{item.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Auto-expiring / Click-to-dismiss Toast Stack positioned cleanly below Menu */}
          {game.toasts.length > 0 && (
            <div className="pointer-events-none flex flex-col items-start gap-1.5 w-[min(calc(100vw-1.5rem),22rem)]">
              {game.toasts.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    toastSeenAtRef.current.delete(t.id);
                    setGame((prev) => (prev ? dismissToast(prev, t.id) : prev));
                  }}
                  title="点击立即关闭"
                  className={`pointer-events-auto cursor-pointer max-w-full text-left px-3 py-1.5 text-xs font-bold border-2 border-[#1e1b2e] shadow-[2px_2px_0_#1e1b2e] hover:brightness-105 flex items-center gap-1.5 ${
                    t.kind === "good" ? "bg-emerald-300 text-[#1e1b2e]" : t.kind === "bad" ? "bg-rose-400 text-white" : "bg-[#fffbeb] text-[#1e1b2e]"
                  }`}
                >
                  <PxIcon name={t.kind === "good" ? "check" : t.kind === "bad" ? "warning" : "bulb"} size={14} />
                  <span>{t.text}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Floating Parallel Projects Overlay (Top-Right) */}
        <div className="absolute top-2 right-2 z-20 max-w-[calc(100%-1rem)]">
          <ProjectsPanel
            state={game}
            onNewProject={() => {
              sound.click();
              setMenuOpen(false);
              setShowNewProject(true);
            }}
            onStartBenchmark={(pid) => {
              sound.click();
              setMenuOpen(false);
              setBenchmarkProjId(pid);
            }}
            onScrapProject={(pid) => {
              sound.alert();
              setGame((prev) => (prev ? scrapProject(prev, pid) : prev));
            }}
          />
        </div>

        {/* Selected Employee Floating Quick Card (Bottom-Left) */}
        {selectedEmp && (
          <div className="px-box absolute bottom-2.5 left-2.5 z-30 bg-[#fdf6e3]/95 p-2.5 w-76 sm:w-80 max-w-[calc(100%-1.25rem)] space-y-2 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <PixelAvatar employee={selectedEmp} size={36} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-sm truncate">{selectedEmp.name}</span>
                    <span className="text-[10px] px-1 text-white" style={{ backgroundColor: ROLE_INFO[selectedEmp.role].color }}>
                      {ROLE_INFO[selectedEmp.role].label} Lv.{selectedEmp.level}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5b5570] tabular-nums">
                    精力 {Math.round(selectedEmp.energy)}% · 士气 {Math.round(selectedEmp.morale)}%
                    {selectedProj ? ` · ${selectedProj.codename}` : ""}
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedEmpId(null)} className="px-btn px-1.5 py-0.5 bg-white text-[11px] flex items-center">
                <PxIcon name="close" size={11} />
              </button>
            </div>

            <div className="flex flex-wrap gap-1">
              {game.projects
                .filter((p) => p.phase === "data" || p.phase === "training")
                .map((p) => {
                  const inProj = selectedEmp.assignedProjectId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        sound.click();
                        setGame((prev) => (prev ? assignEmployeeToProject(prev, selectedEmp.id, inProj ? null : p.id) : prev));
                      }}
                      className={`px-btn px-2 py-0.5 text-[11px] flex items-center gap-1 ${inProj ? "bg-emerald-400" : "bg-white"}`}
                    >
                      {inProj && <PxIcon name="check" size={10} />}
                      <span>{p.codename}</span>
                    </button>
                  );
                })}
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  setGame((prev) => (prev ? triggerEmployeeAction(prev, selectedEmp.id, "paper") : prev));
                }}
                className="px-btn px-2 py-0.5 text-[11px] bg-indigo-100 flex items-center gap-1"
              >
                <PxIcon name="paper" size={11} />
                <span>读论文</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  setGame((prev) => (prev ? triggerEmployeeAction(prev, selectedEmp.id, "conference") : prev));
                }}
                className="px-btn px-2 py-0.5 text-[11px] bg-pink-100 flex items-center gap-1"
              >
                <PxIcon name="mic" size={11} />
                <span>参会</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  setGame((prev) => (prev ? triggerEmployeeAction(prev, selectedEmp.id, "share") : prev));
                }}
                className="px-btn px-2 py-0.5 text-[11px] bg-amber-100 flex items-center gap-1"
              >
                <PxIcon name="bulb" size={11} />
                <span>分享</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.click();
                  setGame((prev) => (prev ? triggerEmployeeAction(prev, selectedEmp.id, "slack") : prev));
                }}
                className="px-btn px-2 py-0.5 text-[11px] bg-sky-100 flex items-center gap-1"
              >
                <PxIcon name="coffee" size={11} />
                <span>摸鱼</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Modals */}
      {showNewProject && (
        <NewProjectModal
          state={game}
          onLaunch={(opts) => {
            sound.coin();
            setGame((prev) => (prev ? startProject(prev, opts) : prev));
            setShowNewProject(false);
          }}
          onClose={() => setShowNewProject(false)}
        />
      )}

      {benchmarkProject && (
        <BenchmarkModal
          key={benchmarkProject.id}
          state={game}
          project={benchmarkProject}
          onRunBenchmark={(pid) => {
            setGame((prev) => (prev ? runProjectBenchmark(prev, pid) : prev));
          }}
          onPublish={(pid, finalName, strategy: ReleaseStrategy) => {
            sound.coin();
            setBenchmarkProjId(null);
            setGame((prev) => {
              if (!prev) return prev;
              const next = publishProjectModel(prev, pid, finalName, strategy);
              saveGuestLocal(next);
              return next;
            });
          }}
          onScrap={(pid) => {
            sound.alert();
            setBenchmarkProjId(null);
            setGame((prev) => (prev ? scrapProject(prev, pid) : prev));
          }}
          onClose={() => setBenchmarkProjId(null)}
        />
      )}

      {game.pendingReport && (
        <ReleaseReportModal
          state={game}
          modelId={game.pendingReport.modelId}
          onClose={() => {
            sound.click();
            setGame((prev) => (prev ? dismissReport(prev) : prev));
          }}
        />
      )}

      {game.pendingAwards && !game.pendingReport && (
        <AnnualAwardsModal
          record={game.pendingAwards}
          onClose={() => {
            sound.fanfare(true);
            setGame((prev) => (prev ? dismissAwards(prev) : prev));
          }}
        />
      )}

      {game.pendingEvent && !game.pendingReport && !game.pendingAwards && (
        <EventModal
          event={game.pendingEvent}
          onChoose={(ch) => {
            sound.click();
            setGame((prev) => (prev ? handleEventChoice(prev, ch) : prev));
          }}
        />
      )}

      {facilityTab && (
        <FacilityDrawer
          tab={facilityTab}
          state={game}
          user={user}
          googleEnabled={googleEnabled}
          cloudSaves={cloudSaves}
          saveLabel={saveLabel}
          soundOn={prefs.soundOn}
          pauseOnMenu={prefs.pauseOnMenu}
          onChangeTab={(t) => {
            sound.click();
            setFacilityTab(t);
          }}
          onClose={() => setFacilityTab(null)}
          onAssignProject={(empId, pid) => {
            sound.click();
            setGame((prev) => (prev ? assignEmployeeToProject(prev, empId, pid) : prev));
          }}
          onTriggerAction={(empId, act) => {
            sound.click();
            setGame((prev) => (prev ? triggerEmployeeAction(prev, empId, act) : prev));
          }}
          onUpdateSchedule={(sch) => {
            sound.click();
            setGame((prev) => (prev ? updateSchedule(prev, sch) : prev));
          }}
          onHire={(cid) => {
            sound.coin();
            setGame((prev) => (prev ? hireEmployee(prev, cid) : prev));
          }}
          onFire={(eid) => {
            sound.alert();
            setGame((prev) => (prev ? fireEmployee(prev, eid) : prev));
          }}
          onRefreshCandidates={() => {
            sound.click();
            setGame((prev) => (prev ? refreshCandidatesNow(prev) : prev));
          }}
          onBuyHardware={(hwid) => {
            sound.coin();
            setGame((prev) => (prev ? buyHardware(prev, hwid) : prev));
          }}
          onRentCloud={(hwid) => {
            sound.coin();
            setGame((prev) => (prev ? rentCloud(prev, hwid) : prev));
          }}
          onCancelCloud={(rid) => {
            sound.click();
            setGame((prev) => (prev ? cancelCloud(prev, rid) : prev));
          }}
          onAcquireDataset={(oid) => {
            sound.coin();
            setGame((prev) => (prev ? acquireDataset(prev, oid) : prev));
          }}
          onDeleteDataset={(did) => {
            sound.click();
            setGame((prev) => (prev ? deleteDataset(prev, did) : prev));
          }}
          onRetireModel={(mid) => {
            sound.click();
            setGame((prev) => (prev ? retireModel(prev, mid) : prev));
          }}
          onUpgradeCompany={() => {
            sound.fanfare(true);
            setGame((prev) => (prev ? upgradeCompany(prev) : prev));
          }}
          onSelectRoute={(route: TechRoute) => {
            sound.fanfare(false);
            setGame((prev) => (prev ? selectTechRoute(prev, route) : prev));
          }}
          onAcceptFunding={() => {
            sound.coin();
            setGame((prev) => (prev ? acceptFunding(prev) : prev));
          }}
          onBuyStock={(shares) => {
            sound.coin();
            setGame((prev) => (prev ? buyStock(prev, shares) : prev));
          }}
          onSellStock={(shares) => {
            sound.coin();
            setGame((prev) => (prev ? sellStock(prev, shares) : prev));
          }}
          onSetSpeed={(s) => {
            sound.click();
            updatePrefs({ defaultSpeed: s > 0 ? s : prefs.defaultSpeed });
            setGame((prev) => (prev ? setSpeed(prev, s) : prev));
          }}
          onToggleNightFF={() => {
            sound.click();
            setGame((prev) => {
              if (!prev) return prev;
              const next = toggleNightFastForward(prev);
              updatePrefs({ nightFastForward: next.nightFastForward });
              return next;
            });
          }}
          onToggleSound={() => {
            const next = !prefs.soundOn;
            updatePrefs({ soundOn: next });
            if (next) sound.click();
          }}
          onTogglePauseOnMenu={() => {
            sound.click();
            updatePrefs({ pauseOnMenu: !prefs.pauseOnMenu });
          }}
          onManualSaveLocal={() => {
            sound.click();
            if (gameRef.current) saveLocalNow(gameRef.current);
          }}
          onAuthChange={handleAuthChange}
          onSaveToCloud={async (slot) => {
            setActiveCloudSlot(slot);
            if (gameRef.current) await saveCloudNow(gameRef.current, slot);
          }}
          onLoadFromCloud={loadCloudSlot}
          onDeleteCloud={async (slot) => {
            await api.deleteSave(slot);
            setCloudSaves((prev) => prev.filter((s) => s.slotId !== slot));
          }}
          onImportState={(st) => {
            setGame(st);
            saveLocalNow(st);
          }}
          onReturnToTitle={() => {
            if (gameRef.current) saveGuestLocal(gameRef.current);
            setFacilityTab(null);
            setMenuOpen(false);
            setSelectedEmpId(null);
            setGame(null);
          }}
        />
      )}
    </div>
  );
}

export default App;
