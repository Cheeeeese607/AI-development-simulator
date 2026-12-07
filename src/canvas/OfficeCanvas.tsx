import { useEffect, useRef, useState } from "react";
import { ROLE_INFO } from "../game/catalog";
import type { Employee, GameState, ProjectLiveStats } from "../game/types";
import { hourOf } from "../game/util";
import { drawCat, drawCoffeeBar, drawDesk, drawPixelCharacter, drawServerRack, drawWhiteboard, pxRect } from "./pixelSprites";

const STAT_META: { key: keyof ProjectLiveStats; label: string; color: string }[] = [
  { key: "coding", label: "编程", color: "#60a5fa" },
  { key: "art", label: "艺术", color: "#f472b6" },
  { key: "agi", label: "AGI", color: "#a78bfa" },
  { key: "knowledge", label: "知识", color: "#34d399" },
  { key: "usability", label: "易用", color: "#fbbf24" },
  { key: "safety", label: "安全", color: "#22d3ee" },
  { key: "speed", label: "速度", color: "#38bdf8" },
  { key: "value", label: "性价比", color: "#cbd5e1" },
];

interface StatPopup {
  text: string;
  color: string;
  lx: number;
  ly: number;
  bornTick: number;
}

const LOGICAL_W = 480;
const LOGICAL_H = 270;

// Up to 20 desk positions in clean Kairosoft rows
const DESK_SLOTS: { x: number; y: number }[] = [
  { x: 34, y: 66 }, { x: 84, y: 66 }, { x: 134, y: 66 }, { x: 184, y: 66 }, { x: 234, y: 66 }, { x: 284, y: 66 },
  { x: 34, y: 112 }, { x: 84, y: 112 }, { x: 134, y: 112 }, { x: 184, y: 112 }, { x: 234, y: 112 }, { x: 284, y: 112 },
  { x: 34, y: 158 }, { x: 84, y: 158 }, { x: 134, y: 158 }, { x: 184, y: 158 }, { x: 234, y: 158 }, { x: 284, y: 158 },
  { x: 234, y: 204 }, { x: 284, y: 204 },
];

const SERVER_SLOTS: { x: number; y: number }[] = [
  { x: 360, y: 64 }, { x: 386, y: 64 }, { x: 412, y: 64 }, { x: 438, y: 64 },
  { x: 360, y: 102 }, { x: 386, y: 102 }, { x: 412, y: 102 }, { x: 438, y: 102 },
  { x: 360, y: 140 }, { x: 386, y: 140 }, { x: 412, y: 140 }, { x: 438, y: 140 },
];

interface AgentPos {
  x: number;
  y: number;
}

interface OfficeCanvasProps {
  state: GameState;
  selectedEmpId: string | null;
  onSelectEmployee: (empId: string | null) => void;
}

function skyColors(hour: number): { top: string; bot: string; night: number } {
  if (hour >= 7 && hour < 17) return { top: "#60a5fa", bot: "#bae6fd", night: 0 };
  if (hour >= 17 && hour < 20) return { top: "#7c3aed", bot: "#fb923c", night: 0.14 };
  if (hour >= 5 && hour < 7) return { top: "#4f46e5", bot: "#fda4af", night: 0.12 };
  return { top: "#0f172a", bot: "#1e293b", night: 0.34 };
}

function targetForEmployee(emp: Employee, index: number, tick: number): { x: number; y: number } {
  if (emp.activity === "offduty") {
    return { x: 19, y: 264 };
  }
  if (emp.activity === "slack") {
    return { x: 46 + (index % 4) * 26, y: 242 };
  }
  if (emp.activity === "share") {
    return { x: 196 + (index % 4) * 14, y: 52 };
  }
  if (emp.activity === "conference") {
    return { x: 362 + (index % 4) * 20, y: 236 };
  }
  if (emp.activity === "paper") {
    const desk = DESK_SLOTS[index % DESK_SLOTS.length];
    return { x: desk.x + 14, y: desk.y + 4 };
  }
  const desk = DESK_SLOTS[index % DESK_SLOTS.length];
  if (emp.activity === "idle" && ((tick >> 7) + index) % 5 === 0) {
    return { x: 332, y: 90 + (index % 3) * 28 };
  }
  return { x: desk.x + 14, y: desk.y + 4 };
}

export function OfficeCanvas({ state, selectedEmpId, onSelectEmployee }: OfficeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const selectedRef = useRef(selectedEmpId);
  const posMapRef = useRef<Map<string, AgentPos>>(new Map());
  const hitListRef = useRef<{ id: string; x: number; y: number }[]>([]);
  const prevStatsRef = useRef<Map<string, ProjectLiveStats>>(new Map());
  const popupsRef = useRef<StatPopup[]>([]);
  const tickRef = useRef(0);
  const transformRef = useRef({ w: 960, h: 540, scale: 2, offsetX: 0, offsetY: 0 });
  const [hoverInfo, setHoverInfo] = useState<{ emp: Employee; left: number; top: number } | null>(null);

  stateRef.current = state;
  selectedRef.current = selectedEmpId;

  useEffect(() => {
    const activeIds = new Set(state.projects.map((p) => p.id));
    for (const id of prevStatsRef.current.keys()) {
      if (!activeIds.has(id)) prevStatsRef.current.delete(id);
    }
    for (const p of state.projects) {
      if (!p.liveStats) continue;
      const prev = prevStatsRef.current.get(p.id);
      if (prev) {
        for (const meta of STAT_META) {
          const diff = p.liveStats[meta.key] - prev[meta.key];
          if (diff > 0) {
            const workerId =
              p.assignedEmployeeIds.find((id) => state.employees.find((e) => e.id === id)?.activity === "work") ??
              p.assignedEmployeeIds[0];
            const pos = (workerId ? posMapRef.current.get(workerId) : undefined) ?? DESK_SLOTS[0];
            popupsRef.current.push({
              text: `+${diff} ${meta.label}`,
              color: meta.color,
              lx: pos.x + ((popupsRef.current.length % 3) - 1) * 10,
              ly: pos.y - 24,
              bornTick: tickRef.current,
            });
            if (popupsRef.current.length > 10) popupsRef.current.shift();
          }
        }
      }
      prevStatsRef.current.set(p.id, { ...p.liveStats });
    }
  }, [state.projects, state.employees]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const syncSize = () => {
      const rect = wrap.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      const scale = Math.max(1, Math.min(w / LOGICAL_W, h / LOGICAL_H));
      const offsetX = (w - LOGICAL_W * scale) / 2;
      const offsetY = (h - LOGICAL_H * scale) / 2;
      transformRef.current = { w, h, scale, offsetX, offsetY };
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const offscreen = document.createElement("canvas");
    offscreen.width = LOGICAL_W;
    offscreen.height = LOGICAL_H;
    const pxCtx = offscreen.getContext("2d");

    let raf = 0;
    let tick = 0;

    const render = () => {
      tick += 1;
      tickRef.current = tick;
      const canvas = canvasRef.current;
      if (!canvas || !pxCtx) {
        raf = requestAnimationFrame(render);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const { w, h, scale, offsetX, offsetY } = transformRef.current;
      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        raf = requestAnimationFrame(render);
        return;
      }

      pxCtx.imageSmoothingEnabled = false;
      const s = stateRef.current;
      const hour = hourOf(s.totalMinutes);
      const sky = skyColors(hour);

      // 1. Background & Wall on crisp logical pixel buffer
      const wallColor = s.level >= 4 ? "#e2e8f0" : s.level >= 2 ? "#ede9fe" : "#f5ebd6";
      const floorA = s.level >= 4 ? "#334155" : s.level >= 2 ? "#c7b299" : "#b89b72";
      const floorB = s.level >= 4 ? "#3b4963" : s.level >= 2 ? "#bca489" : "#ad8f66";

      pxRect(pxCtx, 0, 0, LOGICAL_W, 44, wallColor);
      pxRect(pxCtx, 0, 42, LOGICAL_W, 4, "#3b3654");

      // Checkerboard Office Floor
      for (let fy = 46; fy < LOGICAL_H; fy += 16) {
        for (let fx = 0; fx < 344; fx += 16) {
          pxRect(pxCtx, fx, fy, 16, 16, ((fx + fy) / 16) % 2 === 0 ? floorA : floorB);
        }
      }

      // Server room tiled floor (right side)
      pxRect(pxCtx, 344, 42, 4, LOGICAL_H - 42, "#3b3654");
      for (let fy = 46; fy < 186; fy += 14) {
        for (let fx = 348; fx < LOGICAL_W; fx += 14) {
          pxRect(pxCtx, fx, fy, 14, 14, ((fx + fy) / 14) % 2 === 0 ? "#1e293b" : "#0f172a");
        }
      }
      pxRect(pxCtx, 344, 184, LOGICAL_W - 344, 4, "#3b3654");

      // Meeting/lounge floor bottom-right
      pxRect(pxCtx, 348, 188, LOGICAL_W - 348, LOGICAL_H - 188, "#64748b");
      pxRect(pxCtx, 368, 206, 76, 32, "#7c2d12");
      pxRect(pxCtx, 370, 208, 72, 28, "#b45309");

      // Windows on wall
      for (const wx of [24, 92, 290]) {
        pxRect(pxCtx, wx, 8, 48, 26, "#334155");
        pxRect(pxCtx, wx + 2, 10, 44, 11, sky.top);
        pxRect(pxCtx, wx + 2, 21, 44, 11, sky.bot);
        if (sky.night > 0.2) {
          pxRect(pxCtx, wx + 8, 13, 2, 2, "#fef08a");
          pxRect(pxCtx, wx + 34, 15, 2, 2, "#fef08a");
          pxRect(pxCtx, wx + 22, 12, 4, 4, "#fef9c3");
        }
        pxRect(pxCtx, wx + 23, 10, 2, 22, "#475569");
      }

      // Whiteboard & Plaque backdrops
      drawWhiteboard(pxCtx, 196, 10, tick);
      pxRect(pxCtx, 148, 10, 40, 22, "#1e1b2e");
      pxRect(pxCtx, 150, 12, 36, 18, "#312e81");
      pxRect(pxCtx, 366, 12, 92, 18, "#0f172a");

      // Desks
      const deskCount = Math.min(DESK_SLOTS.length, Math.max(4, s.employees.length + 2));
      const anyTraining = s.projects.some((p) => p.phase === "training");
      for (let i = 0; i < deskCount; i++) {
        const d = DESK_SLOTS[i];
        const emp = s.employees[i];
        const active = !!emp && emp.activity !== "offduty" && emp.activity !== "slack";
        drawDesk(pxCtx, d.x, d.y, active, anyTraining, tick + i * 7, i % 3 === 1);
      }

      // Owned GPU & Storage Racks
      const racks = s.compute.ownedRacks;
      for (let i = 0; i < Math.min(SERVER_SLOTS.length, racks.length); i++) {
        const slot = SERVER_SLOTS[i];
        const rk = racks[i];
        const tier = rk.hwId.startsWith("s_")
          ? -1
          : rk.hwId.includes("b200")
            ? 3
            : rk.hwId.includes("h100")
              ? 2
              : rk.hwId.includes("a100")
                ? 1
                : 0;
        drawServerRack(pxCtx, slot.x, slot.y, tier, anyTraining, tick);
      }

      if (s.compute.cloudRentals.length > 0) {
        pxRect(pxCtx, 354, 169, 114, 11, "#0284c7");
      }

      // Break area & coffee bar + cat
      pxRect(pxCtx, 16, 206, 162, 56, "#d6c3a5");
      drawCoffeeBar(pxCtx, 24, 224, tick);
      if (s.flags.cat) {
        drawCat(pxCtx, 148, 244, tick);
      }

      // Entrance door mat
      pxRect(pxCtx, 6, 256, 26, 10, "#475569");
      pxRect(pxCtx, 9, 258, 20, 6, "#94a3b8");

      // Employees update & depth-sorted pixel draw
      const hits: { id: string; x: number; y: number }[] = [];
      const drawList: { emp: Employee; x: number; y: number; moving: boolean }[] = [];
      for (let i = 0; i < s.employees.length; i++) {
        const emp = s.employees[i];
        const target = targetForEmployee(emp, i, tick);
        let pos = posMapRef.current.get(emp.id);
        if (!pos) {
          pos = { x: target.x, y: target.y };
          posMapRef.current.set(emp.id, pos);
        }
        const dx = target.x - pos.x;
        const dy = target.y - pos.y;
        const dist = Math.hypot(dx, dy);
        let moving = false;
        if (dist > 1.2) {
          moving = true;
          const step = Math.min(dist, 1.5);
          pos.x += (dx / dist) * step;
          pos.y += (dy / dist) * step;
        } else {
          pos.x = target.x;
          pos.y = target.y;
        }
        const exited = emp.activity === "offduty" && Math.hypot(pos.x - 19, pos.y - 264) < 6;
        if (!exited) {
          drawList.push({ emp, x: pos.x, y: pos.y, moving });
          hits.push({ id: emp.id, x: pos.x, y: pos.y });
        }
      }
      hitListRef.current = hits;

      drawList.sort((a, b) => a.y - b.y);
      for (const item of drawList) {
        drawPixelCharacter(pxCtx, item.x, item.y, item.emp, tick, item.moving, item.emp.id === selectedRef.current);
      }

      // Day/Night ambient tint on pixel scene
      if (sky.night > 0) {
        pxCtx.fillStyle = `rgba(15, 23, 42, ${sky.night})`;
        pxCtx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        if (anyTraining) {
          pxCtx.fillStyle = "rgba(56, 189, 248, 0.14)";
          pxCtx.fillRect(352, 54, 118, 120);
        }
      }

      // 2. Blit crisp scaled pixel buffer onto native HiDPI main canvas
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#141222";
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(offscreen, offsetX, offsetY, LOGICAL_W * scale, LOGICAL_H * scale);

      // 3. Render HiDPI crisp typography overlays (signs, names, speech bubbles)
      const toX = (lx: number) => offsetX + lx * scale;
      const toY = (ly: number) => offsetY + ly * scale;
      ctx.imageSmoothingEnabled = true;

      // Wall signs
      const signSize = Math.max(10, Math.round(scale * 5.2));
      ctx.font = `bold ${signSize}px "Microsoft YaHei", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fde047";
      ctx.fillText(`LV.${s.level} LAB`, toX(168), toY(21));

      ctx.fillStyle = "#38bdf8";
      ctx.fillText(`机房 ${racks.length} 机柜`, toX(412), toY(21));

      if (s.compute.cloudRentals.length > 0) {
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.max(10, Math.round(scale * 4.5))}px "Microsoft YaHei", monospace`;
        ctx.fillText(`CLOUD +${s.compute.cloudRentals.length}`, toX(411), toY(174.5));
      }

      // Employee name tags
      const nameFontSize = Math.max(11, Math.min(14, Math.round(scale * 4.6)));
      ctx.font = `bold ${nameFontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      for (const item of drawList) {
        const label = item.emp.name.slice(0, 4);
        const tw = ctx.measureText(label).width + 10;
        const th = nameFontSize + 5;
        const sx = Math.round(toX(item.x) - tw / 2);
        const sy = Math.round(toY(item.y + 4));

        ctx.fillStyle = item.emp.id === selectedRef.current ? "#f59e0b" : "rgba(17, 15, 29, 0.85)";
        ctx.fillRect(sx, sy, Math.round(tw), th);
        ctx.strokeStyle = "#1e1b2e";
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, Math.round(tw), th);

        ctx.fillStyle = item.emp.id === selectedRef.current ? "#1e1b2e" : "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, toX(item.x), sy + th / 2 + 0.5);
      }

      // Speech bubbles rendered at crisp HiDPI resolution
      const bubbleFontSize = Math.max(11, Math.min(13, Math.round(scale * 4.5)));
      ctx.font = `bold ${bubbleFontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      for (const item of drawList) {
        if (item.emp.activity === "offduty") continue;
        if (item.emp.speech && item.emp.speechUntil && s.totalMinutes < item.emp.speechUntil) {
          const text = item.emp.speech.slice(0, 14);
          const bw = Math.round(ctx.measureText(text).width + 14);
          const bh = bubbleFontSize + 9;
          const bx = Math.round(Math.max(8, Math.min(w - bw - 8, toX(item.x) - bw / 2)));
          const by = Math.round(Math.max(8, toY(item.y - 30) - bh));

          ctx.fillStyle = "#1e1b2e";
          ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
          ctx.fillStyle = "#fffbeb";
          ctx.fillRect(bx, by, bw, bh);

          ctx.fillStyle = "#1e1b2e";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, bx + bw / 2, by + bh / 2 + 0.5);
        }
      }

      // Floating model attribute gain popups (+N 编程 / +N AGI etc.)
      popupsRef.current = popupsRef.current.filter((p) => tick - p.bornTick < 75);
      if (popupsRef.current.length > 0) {
        const popSize = Math.max(11, Math.min(14, Math.round(scale * 4.5)));
        ctx.font = `bold ${popSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (const p of popupsRef.current) {
          const age = tick - p.bornTick;
          const alpha = age > 50 ? Math.max(0, 1 - (age - 50) / 25) : 1;
          const px = toX(p.lx);
          const py = toY(p.ly - age * 0.25);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = "#0f0d1a";
          ctx.fillText(p.text, px + 1, py + 1);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, px, py);
        }
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  const findHit = (clientX: number, clientY: number): { emp: Employee; left: number; top: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { scale, offsetX, offsetY } = transformRef.current;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const lx = (x - offsetX) / scale;
    const ly = (y - offsetY) / scale;

    let best: { id: string; dist: number } | null = null;
    for (const h of hitListRef.current) {
      const d = Math.hypot(lx - h.x, ly - (h.y - 10));
      if (d < 17 && (!best || d < best.dist)) {
        best = { id: h.id, dist: d };
      }
    }
    if (!best) return null;
    const emp = stateRef.current.employees.find((e) => e.id === best.id);
    if (!emp) return null;
    return { emp, left: x, top: y };
  };

  return (
    <div ref={wrapRef} className="relative w-full h-full bg-[#141222] overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onClick={(e) => {
          const hit = findHit(e.clientX, e.clientY);
          onSelectEmployee(hit ? hit.emp.id : null);
        }}
        onMouseMove={(e) => setHoverInfo(findHit(e.clientX, e.clientY))}
        onMouseLeave={() => setHoverInfo(null)}
        className="w-full h-full block cursor-pointer"
      />
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 px-2.5 py-1.5 text-xs bg-[#1e1b2e] text-[#fffbeb] border-2 border-[#fbbf24] shadow-[2px_2px_0_#000]"
          style={{
            left: Math.min(hoverInfo.left + 14, Math.max(12, transformRef.current.w - 170)),
            top: Math.max(10, hoverInfo.top - 48),
          }}
        >
          <div className="font-bold flex items-center gap-1.5">
            <span>{hoverInfo.emp.name}</span>
            <span className="text-[11px] px-1 bg-white/15">{ROLE_INFO[hoverInfo.emp.role].label}</span>
          </div>
          <div className="text-[11px] text-amber-200 tabular-nums">
            精力 {Math.round(hoverInfo.emp.energy)}% · 士气 {Math.round(hoverInfo.emp.morale)}%
          </div>
        </div>
      )}
    </div>
  );
}
