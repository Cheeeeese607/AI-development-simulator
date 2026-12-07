import { useEffect, useRef } from "react";
import type { Employee } from "../game/types";
import { drawPixelCharacter } from "./pixelSprites";

export function PixelAvatar({ employee, size = 38 }: { employee: Employee; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.imageSmoothingEnabled = false;
    drawPixelCharacter(ctx, c.width / 2, c.height - 5, employee, 0, false, false, 1.45);
  }, [employee, employee.activity, employee.energy]);

  return (
    <canvas
      ref={ref}
      width={size}
      height={size}
      className="shrink-0 bg-[#27233a] border-2 border-[#1e1b2e]"
      style={{ imageRendering: "pixelated", width: size, height: size }}
    />
  );
}
