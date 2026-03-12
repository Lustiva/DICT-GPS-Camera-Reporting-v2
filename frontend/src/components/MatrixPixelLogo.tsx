import { useCallback, useEffect, useRef, useState } from "react";

interface MatrixPixelLogoProps {
  src?: string;
  size?: number;
  className?: string;
}

const PIXEL_SIZE = 4;
const BUILD_DURATION_MS = 2500;
const BATCH_INTERVAL_MS = 30;

export default function MatrixPixelLogo({
  src = "/dict-logo.png",
  size = 128,
  className = "",
}: MatrixPixelLogoProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);

  const animate = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const img = new Image();
      img.crossOrigin = "anonymous";

      img.onload = () => {
        const offscreen = document.createElement("canvas");
        offscreen.width = w;
        offscreen.height = h;
        const offCtx = offscreen.getContext("2d")!;
        offCtx.drawImage(img, 0, 0, w, h);
        const imageData = offCtx.getImageData(0, 0, w, h);

        const cols = Math.ceil(w / PIXEL_SIZE);
        const rows = Math.ceil(h / PIXEL_SIZE);
        const totalCells = cols * rows;

        const indices = Array.from({ length: totalCells }, (_, i) => i);
        for (let i = indices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [indices[i], indices[j]] = [indices[j], indices[i]];
        }

        const revealed = new Uint8Array(totalCells);
        const batchCount = Math.ceil(BUILD_DURATION_MS / BATCH_INTERVAL_MS);
        const cellsPerBatch = Math.ceil(totalCells / batchCount);
        let pointer = 0;
        let batchNum = 0;

        const getAvgColor = (cx: number, cy: number) => {
          const x0 = cx * PIXEL_SIZE;
          const y0 = cy * PIXEL_SIZE;
          const x1 = Math.min(x0 + PIXEL_SIZE, w);
          const y1 = Math.min(y0 + PIXEL_SIZE, h);
          let r = 0,
            g = 0,
            b = 0,
            a = 0,
            count = 0;
          for (let yy = y0; yy < y1; yy++) {
            for (let xx = x0; xx < x1; xx++) {
              const idx = (yy * w + xx) * 4;
              r += imageData.data[idx];
              g += imageData.data[idx + 1];
              b += imageData.data[idx + 2];
              a += imageData.data[idx + 3];
              count++;
            }
          }
          return {
            r: Math.round(r / count),
            g: Math.round(g / count),
            b: Math.round(b / count),
            a: Math.round(a / count),
          };
        };

        const greenPhase = new Set<number>();

        const drawFrame = () => {
          ctx.clearRect(0, 0, w, h);

          for (let i = 0; i < totalCells; i++) {
            if (!revealed[i]) continue;
            const cx = i % cols;
            const cy = Math.floor(i / cols);
            const { r, g, b, a } = getAvgColor(cx, cy);

            if (greenPhase.has(i)) {
              ctx.fillStyle = `rgba(0, 255, 70, ${(a / 255) * 0.9})`;
            } else {
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a / 255})`;
            }

            ctx.fillRect(
              cx * PIXEL_SIZE,
              cy * PIXEL_SIZE,
              PIXEL_SIZE,
              PIXEL_SIZE
            );
          }
        };

        const tick = () => {
          if (pointer >= totalCells) {
            greenPhase.clear();
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            setDone(true);
            return;
          }

          for (const prev of greenPhase) {
            greenPhase.delete(prev);
          }

          const end = Math.min(pointer + cellsPerBatch, totalCells);
          for (let i = pointer; i < end; i++) {
            revealed[indices[i]] = 1;
            greenPhase.add(indices[i]);
          }
          pointer = end;
          batchNum++;

          drawFrame();

          if (batchNum > 2) {
            for (const idx of greenPhase) {
              greenPhase.delete(idx);
            }
          }

          setTimeout(tick, BATCH_INTERVAL_MS);
        };

        tick();
      };

      img.onerror = () => {
        ctx.fillStyle = "#1f3367";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#fff";
        ctx.font = "bold 14px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("DICT", w / 2, h / 2);
        setDone(true);
      };

      img.src = src;
    },
    [src]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    animate(ctx, size, size);
  }, [size, animate]);

  return (
    <div
      className={`relative overflow-hidden rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      <canvas
        ref={canvasRef}
        className={`h-full w-full ${done ? "animate-[matrixFloat_4s_ease-in-out_infinite]" : ""}`}
        style={{
          width: size,
          height: size,
          filter: done ? "drop-shadow(0 0 8px rgba(58, 101, 244, 0.45))" : "none",
        }}
      />

      {/* Scanline overlay during build phase */}
      {!done && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "repeating-linear-gradient(0deg, transparent 0px, transparent 2px, rgba(0,255,70,0.04) 2px, rgba(0,255,70,0.04) 4px)",
          }}
        />
      )}
    </div>
  );
}
