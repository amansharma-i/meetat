"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eraser, PenTool, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { studioSound } from "@/lib/sounds";

export type BoardStroke = {
  id: string;
  color: string;
  width: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

const SWATCHES = ["#edf1f7", "#2dd4bf", "#f5b942", "#e5484d", "#60a5fa"];

export function WhiteboardOverlay({
  strokes,
  onStroke,
  onClear,
  onClose,
}: {
  strokes: BoardStroke[];
  onStroke: (stroke: BoardStroke) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);

  const [color, setColor] = useState("#2dd4bf");
  const [eraser, setEraser] = useState(false);

  const drawSegment = useCallback((ctx: CanvasRenderingContext2D, s: BoardStroke) => {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(s.x1 * w, s.y1 * h);
    ctx.lineTo(s.x2 * w, s.y2 * h);
    ctx.stroke();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle studio dot pattern on board
    ctx.fillStyle = "rgba(237,241,247,0.08)";
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    strokes.forEach((s) => drawSegment(ctx, s));
  }, [strokes, drawSegment]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = getNormalizedPoint(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastRef.current) return;
    const next = getNormalizedPoint(e);
    const stroke: BoardStroke = {
      id: `${Date.now()}-${Math.random()}`,
      color: eraser ? "#0b0e14" : color,
      width: eraser ? 20 : 3,
      x1: lastRef.current.x,
      y1: lastRef.current.y,
      x2: next.x,
      y2: next.y,
    };
    lastRef.current = next;
    onStroke(stroke);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastRef.current = null;
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    studioSound.play("click");
    const link = document.createElement("a");
    link.download = `meetat-whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[14px] glass-panel-strong">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] font-medium text-studio-text">
            Whiteboard
          </span>
          <span className="text-[11px] text-studio-muted">Synced live</span>
        </div>

        <div className="flex items-center gap-1.5">
          {SWATCHES.map((sw) => (
            <button
              key={sw}
              type="button"
              aria-label={`Select color ${sw}`}
              onClick={() => {
                setEraser(false);
                setColor(sw);
              }}
              className={cn(
                "h-6 w-6 rounded-full cursor-pointer transition-transform",
                !eraser && color === sw && "ring-2 ring-studio-text ring-offset-2 ring-offset-studio-bg scale-105"
              )}
              style={{ backgroundColor: sw }}
            />
          ))}

          <span className="mx-1 h-4 w-px bg-hairline" />

          <button
            type="button"
            onClick={() => setEraser(false)}
            aria-label="Pen tool"
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-[7px] cursor-pointer",
              !eraser ? "bg-signal-dim text-signal" : "text-studio-muted hover:text-studio-text"
            )}
          >
            <PenTool className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => setEraser(true)}
            aria-label="Eraser tool"
            className={cn(
              "inline-flex h-8 w-8 items-center justify-center rounded-[7px] cursor-pointer",
              eraser ? "bg-signal-dim text-signal" : "text-studio-muted hover:text-studio-text"
            )}
          >
            <Eraser className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={handleDownload}
            aria-label="Export whiteboard PNG"
            title="Download PNG"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-studio-secondary hover:bg-studio-raised hover:text-studio-text cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              studioSound.play("click");
              onClear();
            }}
            aria-label="Clear whiteboard"
            title="Clear board"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-studio-muted hover:bg-danger-soft hover:text-danger cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close whiteboard"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-studio-muted hover:bg-studio-raised hover:text-studio-text cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden bg-studio-bg">
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="h-full w-full touch-none cursor-crosshair object-contain"
        />
      </div>
    </div>
  );
}
