import { ROLE_INFO } from "../game/catalog";
import type { Activity, Employee, Role } from "../game/types";

export const HAIR_COLORS = ["#1e1b2e", "#5a3825", "#d9a441", "#b83b3b", "#4c72b0", "#e6e9f0"];
export const SKIN_COLORS = ["#ffdfc4", "#f5cba7", "#e0ac69", "#c68642", "#8d5524"];
export const SHIRT_ACCENTS = ["#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4"];

export function pxRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function drawDesk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  active: boolean,
  training: boolean,
  tick: number,
  hasPlant: boolean,
): void {
  // Chair behind desk
  pxRect(ctx, x + 8, y - 5, 10, 6, "#3b3654");
  pxRect(ctx, x + 9, y - 4, 8, 4, "#544d75");

  // Desk surface
  pxRect(ctx, x, y, 28, 12, "#734c33");
  pxRect(ctx, x + 1, y + 1, 26, 8, "#b98456");
  pxRect(ctx, x, y + 10, 28, 3, "#543522");

  // Dual Monitors
  pxRect(ctx, x + 3, y - 4, 9, 7, "#201d30");
  pxRect(ctx, x + 15, y - 4, 9, 7, "#201d30");
  if (active) {
    const flicker = (tick >> 4) % 3;
    pxRect(ctx, x + 4, y - 3, 7, 5, training ? "#13293d" : "#16302b");
    pxRect(ctx, x + 5, y - 2 + (flicker % 2), 4, 1, training ? "#38bdf8" : "#4ade80");
    pxRect(ctx, x + 5, y, 5, 1, "#a7f3d0");

    pxRect(ctx, x + 16, y - 3, 7, 5, "#1d1b38");
    // Tiny loss curve / chart pixel bars
    pxRect(ctx, x + 17, y - 2, 1, 3, "#f472b6");
    pxRect(ctx, x + 19, y - 1, 1, 2, "#fbbf24");
    pxRect(ctx, x + 21, y, 1, 1, "#34d399");
  } else {
    pxRect(ctx, x + 4, y - 3, 7, 5, "#33314a");
    pxRect(ctx, x + 16, y - 3, 7, 5, "#33314a");
  }

  // Keyboard & coffee mug
  pxRect(ctx, x + 8, y + 4, 10, 2, "#d8dee9");
  pxRect(ctx, x + 21, y + 3, 3, 3, "#f8fafc");
  pxRect(ctx, x + 22, y + 3, 1, 1, "#78350f");

  if (hasPlant) {
    pxRect(ctx, x + 1, y + 2, 4, 4, "#c26d48");
    pxRect(ctx, x + 2, y - 1, 2, 3, "#22c55e");
  }
}

export function drawServerRack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tierIndex: number,
  busy: boolean,
  tick: number,
): void {
  // tierIndex === -1 represents dedicated Storage rack (teal disk bays)
  if (tierIndex === -1) {
    pxRect(ctx, x, y, 18, 28, "#0f172a");
    pxRect(ctx, x + 1, y + 1, 16, 26, "#1e293b");
    pxRect(ctx, x + 2, y + 2, 14, 2, "#0d9488");
    for (let i = 0; i < 5; i++) {
      const by = y + 6 + i * 4;
      pxRect(ctx, x + 2, by, 14, 3, "#0f172a");
      const blink = ((tick >> 4) + i) % 4;
      pxRect(ctx, x + 3, by + 1, 2, 1, blink === 0 ? "#2dd4bf" : "#334155");
      pxRect(ctx, x + 6, by + 1, 9, 1, "#475569");
    }
    return;
  }
  const accent = tierIndex === 0 ? "#22c55e" : tierIndex === 1 ? "#38bdf8" : tierIndex === 2 ? "#c084fc" : "#fbbf24";
  // Rack frame
  pxRect(ctx, x, y, 18, 28, "#141624");
  pxRect(ctx, x + 1, y + 1, 16, 26, "#252940");
  // Top vent
  pxRect(ctx, x + 2, y + 2, 14, 2, "#111320");
  // 4 GPU blades
  for (let i = 0; i < 4; i++) {
    const by = y + 5 + i * 5;
    pxRect(ctx, x + 2, by, 14, 4, "#181b2c");
    const blink = ((tick >> (busy ? 2 : 4)) + i + tierIndex) % 3;
    pxRect(ctx, x + 3, by + 1, 2, 2, blink === 0 ? accent : "#3b425c");
    pxRect(ctx, x + 6, by + 1, 2, 2, blink === 1 ? "#ef4444" : "#3b425c");
    pxRect(ctx, x + 10, by + 1, 5, 2, busy && blink !== 2 ? accent : "#2c324a");
  }
}

export function drawWhiteboard(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  pxRect(ctx, x, y, 56, 24, "#475569");
  pxRect(ctx, x + 2, y + 2, 52, 20, "#f8fafc");
  // Transformer architecture boxes + loss doodle
  pxRect(ctx, x + 6, y + 6, 8, 5, "#818cf8");
  pxRect(ctx, x + 17, y + 6, 8, 5, "#34d399");
  pxRect(ctx, x + 14, y + 8, 3, 1, "#334155");
  pxRect(ctx, x + 6, y + 14, 19, 1, "#64748b");
  // Loss curve sketch
  pxRect(ctx, x + 32, y + 6, 1, 12, "#334155");
  pxRect(ctx, x + 32, y + 17, 16, 1, "#334155");
  const pulse = (tick >> 4) % 2;
  pxRect(ctx, x + 34, y + 7, 3, 2, "#ef4444");
  pxRect(ctx, x + 37, y + 9, 3, 2, "#ef4444");
  pxRect(ctx, x + 40, y + 12, 4, 2, "#ef4444");
  pxRect(ctx, x + 44, y + 14 + pulse, 3, 1, "#22c55e");
}

export function drawCoffeeBar(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  // Counter
  pxRect(ctx, x, y, 42, 16, "#5c3d2e");
  pxRect(ctx, x + 1, y + 1, 40, 6, "#a47148");
  // Espresso machine
  pxRect(ctx, x + 4, y - 8, 12, 10, "#cbd5e1");
  pxRect(ctx, x + 6, y - 6, 8, 4, "#334155");
  pxRect(ctx, x + 8, y - 1, 4, 3, "#78350f");
  // Animated steam
  const sy = (tick >> 3) % 4;
  pxRect(ctx, x + 9, y - 11 - sy, 2, 2, "rgba(255,255,255,0.65)");
  // Snack dispenser
  pxRect(ctx, x + 22, y - 12, 16, 15, "#e11d48");
  pxRect(ctx, x + 24, y - 10, 9, 8, "#bae6fd");
  pxRect(ctx, x + 25, y - 8, 3, 2, "#facc15");
  pxRect(ctx, x + 29, y - 8, 3, 2, "#4ade80");
  pxRect(ctx, x + 25, y - 5, 3, 2, "#fb923c");
}

export function drawCat(ctx: CanvasRenderingContext2D, x: number, y: number, tick: number): void {
  // Cushion
  pxRect(ctx, x - 2, y + 4, 14, 6, "#db2777");
  // Orange cat body
  pxRect(ctx, x + 1, y + 1, 8, 6, "#fb923c");
  pxRect(ctx, x + 1, y - 1, 2, 2, "#fb923c");
  pxRect(ctx, x + 5, y - 1, 2, 2, "#fb923c");
  pxRect(ctx, x + 2, y + 2, 1, 1, "#1e1b2e");
  pxRect(ctx, x + 5, y + 2, 1, 1, "#1e1b2e");
  // Wagging tail
  const wag = (tick >> 4) % 2;
  pxRect(ctx, x + 9, y + 3 - wag, 3, 2, "#ea580c");
}

export function drawPixelCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  emp: Employee,
  tick: number,
  moving: boolean,
  selected: boolean,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);

  const bob = moving ? ((tick >> 2) % 2 === 0 ? -1 : 0) : emp.activity === "work" ? ((tick >> 3) % 2 === 0 ? 0 : -0.5) : 0;
  const hair = HAIR_COLORS[emp.avatar.hair % HAIR_COLORS.length];
  const skin = SKIN_COLORS[emp.avatar.skin % SKIN_COLORS.length];
  const roleColor = ROLE_INFO[emp.role as Role]?.color ?? SHIRT_ACCENTS[emp.avatar.shirt % SHIRT_ACCENTS.length];

  // Selection ring
  if (selected) {
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-9, -20, 18, 24);
  }

  // Shadow
  pxRect(ctx, -5, 1, 10, 3, "rgba(0,0,0,0.3)");

  // Legs
  const step = moving ? ((tick >> 2) % 2 === 0 ? 1 : -1) : 0;
  pxRect(ctx, -4, -4 + (step > 0 ? -1 : 0), 3, 5, "#2b2d42");
  pxRect(ctx, 1, -4 + (step < 0 ? -1 : 0), 3, 5, "#2b2d42");

  // Torso / hoodie
  pxRect(ctx, -5, -11 + bob, 10, 7, roleColor);
  pxRect(ctx, -3, -10 + bob, 6, 2, "rgba(255,255,255,0.22)");

  // Arms
  const armOffset = emp.activity === "work" ? ((tick >> 2) % 2) : 0;
  pxRect(ctx, -7, -11 + bob + armOffset, 2, 5, roleColor);
  pxRect(ctx, 5, -11 + bob + (1 - armOffset), 2, 5, roleColor);

  // Head
  pxRect(ctx, -5, -19 + bob, 10, 8, skin);
  // Hair
  pxRect(ctx, -5, -21 + bob, 10, 4, hair);
  if (emp.avatar.hair % 2 === 0) {
    pxRect(ctx, -6, -19 + bob, 2, 4, hair);
    pxRect(ctx, 4, -19 + bob, 2, 4, hair);
  }
  // Eyes
  if (emp.energy < 18) {
    pxRect(ctx, -3, -15 + bob, 2, 1, "#1e1b2e");
    pxRect(ctx, 1, -15 + bob, 2, 1, "#1e1b2e");
  } else {
    pxRect(ctx, -3, -16 + bob, 2, 2, "#1e1b2e");
    pxRect(ctx, 1, -16 + bob, 2, 2, "#1e1b2e");
  }

  // Accessories (1: glasses, 2: headphones, 3: badge)
  if (emp.avatar.accessory === 1) {
    pxRect(ctx, -4, -16 + bob, 3, 2, "rgba(56,189,248,0.45)");
    pxRect(ctx, 1, -16 + bob, 3, 2, "rgba(56,189,248,0.45)");
    pxRect(ctx, -1, -16 + bob, 2, 1, "#334155");
  } else if (emp.avatar.accessory === 2) {
    pxRect(ctx, -6, -18 + bob, 2, 5, "#ef4444");
    pxRect(ctx, 4, -18 + bob, 2, 5, "#ef4444");
    pxRect(ctx, -5, -22 + bob, 10, 1, "#ef4444");
  } else if (emp.avatar.accessory === 3) {
    pxRect(ctx, 2, -9 + bob, 2, 3, "#fde047");
  }

  // Activity mini emote icon above head
  drawActivityBadge(ctx, 0, -26 + bob, emp.activity, emp.energy);
  ctx.restore();
}

function drawActivityBadge(ctx: CanvasRenderingContext2D, x: number, y: number, activity: Activity, energy: number): void {
  if (activity === "slack") {
    pxRect(ctx, x - 5, y - 5, 10, 7, "#0ea5e9");
    pxRect(ctx, x - 3, y - 3, 6, 3, "#bae6fd");
  } else if (activity === "paper") {
    pxRect(ctx, x - 4, y - 5, 8, 7, "#fef3c7");
    pxRect(ctx, x - 2, y - 3, 4, 1, "#92400e");
    pxRect(ctx, x - 2, y - 1, 4, 1, "#92400e");
  } else if (activity === "conference") {
    pxRect(ctx, x - 4, y - 5, 8, 7, "#f472b6");
    pxRect(ctx, x - 1, y - 3, 2, 4, "#ffffff");
  } else if (activity === "share") {
    pxRect(ctx, x - 4, y - 5, 8, 7, "#facc15");
    pxRect(ctx, x - 1, y - 4, 2, 4, "#713f12");
  } else if (energy < 22) {
    pxRect(ctx, x - 2, y - 5, 4, 6, "#ef4444");
  }
}
