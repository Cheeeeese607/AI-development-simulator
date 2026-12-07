import { useEffect, useRef } from "react";

interface Building {
  x: number;
  w: number;
  h: number;
  color: string;
  trim: string;
  winColor: string;
  antenna?: boolean;
  cols: number;
}

const TILE_W = 320;
const BASE_H = 180;

const FAR_BUILDINGS: Building[] = [
  { x: 6, w: 34, h: 66, color: "#1e1938", trim: "#2d2552", winColor: "#38bdf8", cols: 3, antenna: true },
  { x: 48, w: 28, h: 48, color: "#191530", trim: "#29224a", winColor: "#fbbf24", cols: 2 },
  { x: 84, w: 42, h: 82, color: "#211c40", trim: "#342c61", winColor: "#38bdf8", cols: 4, antenna: true },
  { x: 134, w: 30, h: 56, color: "#1b1734", trim: "#2c2450", winColor: "#34d399", cols: 3 },
  { x: 172, w: 46, h: 74, color: "#231d45", trim: "#39306b", winColor: "#fbbf24", cols: 4 },
  { x: 226, w: 32, h: 60, color: "#1c1836", trim: "#2d2654", winColor: "#a78bfa", cols: 3, antenna: true },
  { x: 266, w: 44, h: 88, color: "#201b3d", trim: "#332a5e", winColor: "#38bdf8", cols: 4 },
];

const NEAR_BUILDINGS: Building[] = [
  { x: 0, w: 40, h: 44, color: "#131024", trim: "#252042", winColor: "#38bdf8", cols: 3 },
  { x: 46, w: 36, h: 36, color: "#151128", trim: "#292347", winColor: "#34d399", cols: 3 },
  { x: 90, w: 50, h: 52, color: "#120f22", trim: "#221d3d", winColor: "#fbbf24", cols: 4 },
  { x: 148, w: 38, h: 38, color: "#16122b", trim: "#2b244c", winColor: "#38bdf8", cols: 3 },
  { x: 194, w: 52, h: 48, color: "#131024", trim: "#262144", winColor: "#ec4899", cols: 4 },
  { x: 254, w: 58, h: 40, color: "#151128", trim: "#2a234a", winColor: "#34d399", cols: 5 },
];

const STARS = [
  { x: 18, y: 16, phase: 0 },
  { x: 52, y: 28, phase: 17 },
  { x: 94, y: 12, phase: 31 },
  { x: 138, y: 34, phase: 9 },
  { x: 174, y: 18, phase: 45 },
  { x: 218, y: 26, phase: 22 },
  { x: 256, y: 10, phase: 53 },
  { x: 294, y: 30, phase: 12 },
];

const CLOUDS = [
  { x: 24, y: 38, w: 34 },
  { x: 142, y: 26, w: 42 },
  { x: 248, y: 44, w: 28 },
];

const DATA_STREAMS = [
  { x: 10, y: 158, len: 14, color: "#38bdf8" },
  { x: 90, y: 164, len: 20, color: "#34d399" },
  { x: 182, y: 155, len: 12, color: "#fbbf24" },
  { x: 250, y: 166, len: 18, color: "#a78bfa" },
];

export function TitleBackdropCanvas() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let cw = Math.max(320, wrap.clientWidth);
    let ch = Math.max(200, wrap.clientHeight);

    const sync = () => {
      cw = Math.max(320, wrap.clientWidth);
      ch = Math.max(200, wrap.clientHeight);
    };
    const ro = new ResizeObserver(sync);
    ro.observe(wrap);

    const buf = document.createElement("canvas");
    let raf = 0;
    let tick = 0;

    const render = () => {
      tick += 1;
      const aspect = cw / Math.max(1, ch);
      const logH = BASE_H;
      const logW = Math.max(240, Math.ceil(logH * aspect));

      if (buf.width !== logW || buf.height !== logH) {
        buf.width = logW;
        buf.height = logH;
      }
      const bctx = buf.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const outW = Math.round(cw * dpr);
      const outH = Math.round(ch * dpr);
      if (canvas.width !== outW || canvas.height !== outH) {
        canvas.width = outW;
        canvas.height = outH;
      }
      const ctx = canvas.getContext("2d");
      if (!bctx || !ctx) {
        raf = requestAnimationFrame(render);
        return;
      }

      // 1. Stepped night-indigo sky bands
      const skyBands = ["#120f24", "#16122c", "#1b1636", "#211b42", "#28204e"];
      const bandH = Math.ceil(logH / skyBands.length);
      skyBands.forEach((col, i) => {
        bctx.fillStyle = col;
        bctx.fillRect(0, i * bandH, logW, bandH);
      });

      // Pixel moon (slow parallax)
      const moonX = Math.round(logW * 0.78);
      bctx.fillStyle = "#fef08a";
      bctx.fillRect(moonX, 18, 14, 14);
      bctx.fillStyle = "#fde047";
      bctx.fillRect(moonX + 2, 16, 10, 18);
      bctx.fillRect(moonX - 2, 20, 18, 10);
      bctx.fillStyle = "#16122c";
      bctx.fillRect(moonX + 6, 17, 10, 12);

      // 2. Seamless looping Stars & Clouds
      const tilesNeeded = Math.ceil(logW / TILE_W) + 2;
      const cloudScroll = (tick * 0.08) % TILE_W;
      for (let t = -1; t < tilesNeeded; t++) {
        const tx = t * TILE_W;
        for (const st of STARS) {
          const sx = Math.round(tx + st.x - ((tick * 0.03) % TILE_W));
          if (sx < -4 || sx > logW + 4) continue;
          const twinkle = ((tick >> 4) + st.phase) % 5 === 0;
          bctx.fillStyle = twinkle ? "#fde047" : "#a5b4fc";
          bctx.fillRect(sx, st.y, 2, 2);
        }
        for (const cl of CLOUDS) {
          const cx = Math.round(tx + cl.x - cloudScroll);
          if (cx + cl.w < 0 || cx > logW) continue;
          bctx.fillStyle = "rgba(99, 102, 241, 0.22)";
          bctx.fillRect(cx + 4, cl.y - 3, cl.w - 8, 4);
          bctx.fillRect(cx, cl.y, cl.w, 5);
        }
      }

      // 3. Far Tech City Skyline (medium parallax)
      const farScroll = (tick * 0.22) % TILE_W;
      const horizonY = logH - 26;
      for (let t = 0; t <= tilesNeeded; t++) {
        const baseX = t * TILE_W - farScroll;
        for (const b of FAR_BUILDINGS) {
          const bx = Math.round(baseX + b.x);
          if (bx + b.w < 0 || bx > logW) continue;
          const by = horizonY - b.h;
          bctx.fillStyle = b.color;
          bctx.fillRect(bx, by, b.w, b.h);
          bctx.fillStyle = b.trim;
          bctx.fillRect(bx, by, b.w, 2);
          if (b.antenna) {
            bctx.fillStyle = "#64748b";
            bctx.fillRect(bx + Math.floor(b.w / 2), by - 10, 2, 10);
            bctx.fillStyle = (tick >> 4) % 2 === 0 ? "#f43f5e" : "#475569";
            bctx.fillRect(bx + Math.floor(b.w / 2), by - 12, 2, 2);
          }
          // Lit windows
          for (let wy = by + 6; wy < horizonY - 6; wy += 7) {
            for (let c = 0; c < b.cols; c++) {
              const wx = bx + 5 + c * 8;
              if (wx + 4 >= bx + b.w - 2) continue;
              const lit = ((wx * 7 + wy * 13) % 5) !== 0;
              bctx.fillStyle = lit ? b.winColor : "#120f24";
              bctx.globalAlpha = lit ? 0.55 : 0.6;
              bctx.fillRect(wx, wy, 4, 4);
            }
          }
          bctx.globalAlpha = 1;
        }
      }

      // 4. Near Foreground Server Skyline (faster parallax)
      const nearScroll = (tick * 0.48) % TILE_W;
      for (let t = 0; t <= tilesNeeded; t++) {
        const baseX = t * TILE_W - nearScroll;
        for (const b of NEAR_BUILDINGS) {
          const bx = Math.round(baseX + b.x);
          if (bx + b.w < 0 || bx > logW) continue;
          const by = logH - 22 - b.h;
          bctx.fillStyle = b.color;
          bctx.fillRect(bx, by, b.w, b.h);
          bctx.fillStyle = b.trim;
          bctx.fillRect(bx, by, b.w, 2);
          for (let wy = by + 6; wy < logH - 26; wy += 7) {
            for (let c = 0; c < b.cols; c++) {
              const wx = bx + 6 + c * 9;
              if (wx + 4 >= bx + b.w - 2) continue;
              const on = ((wx + wy + (tick >> 5)) % 4) !== 0;
              bctx.fillStyle = on ? b.winColor : "#1b1829";
              bctx.globalAlpha = on ? 0.75 : 0.7;
              bctx.fillRect(wx, wy, 4, 3);
            }
          }
          bctx.globalAlpha = 1;
        }
      }

      // 5. Scrolling Ground Highway & Data Packet Streaks
      bctx.fillStyle = "#0e0b1a";
      bctx.fillRect(0, logH - 24, logW, 24);
      bctx.fillStyle = "#312e81";
      bctx.fillRect(0, logH - 24, logW, 2);

      const streamScroll = (tick * 1.1) % TILE_W;
      for (let t = 0; t <= tilesNeeded; t++) {
        const baseX = t * TILE_W - streamScroll;
        for (const ds of DATA_STREAMS) {
          const sx = Math.round(baseX + ds.x);
          if (sx + ds.len < 0 || sx > logW) continue;
          bctx.fillStyle = ds.color;
          bctx.globalAlpha = 0.7;
          bctx.fillRect(sx, ds.y, ds.len, 2);
          bctx.fillStyle = "#ffffff";
          bctx.fillRect(sx + ds.len - 2, ds.y, 2, 2);
        }
      }
      bctx.globalAlpha = 1;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(buf, 0, 0, outW, outH);

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#141126]">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(circle at center, rgba(20,17,38,0.18) 0%, rgba(15,12,28,0.58) 100%)" }}
      />
    </div>
  );
}
