"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eraser, PenTool, Trash2, X } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";
import { studioSound } from "@/lib/sounds";

const BOARD_BG_DARK = "#0b0e14";
const BOARD_BG_LIGHT = "#f8fafc";
const BOARD_DOT_DARK = "rgba(237,241,247,0.08)";
const BOARD_DOT_LIGHT = "rgba(15,23,42,0.12)";

export const WHITEBOARD_COLORS = [
  "#2dd4bf",
  "#f5b942",
  "#e5484d",
  "#60a5fa",
  "#c084fc",
  "#f472b6",
  "#4ade80",
];

export type BoardStroke = {
  id: string;
  color: string;
  width: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Author attribution — optional for strokes created before attribution existed. */
  authorId?: string;
  authorName?: string;
  authorColor?: string;
  tool?: "pen" | "eraser";
  createdAt?: number;
};

export type BoardContributor = {
  id: string;
  name: string;
  color: string;
  strokes: number;
  active: boolean;
  lastAt: number;
};

export type WhiteboardAuthor = {
  id: string;
  name: string;
  color: string;
};

export function WhiteboardOverlay({
  strokes,
  localAuthor,
  contributors,
  canClear = true,
  onStroke,
  onClear,
  onClose,
  onColorChange,
  onPresenceChange,
}: {
  strokes: BoardStroke[];
  localAuthor: WhiteboardAuthor;
  contributors: BoardContributor[];
  canClear?: boolean;
  onStroke: (stroke: BoardStroke) => void;
  onClear: () => void;
  onClose: () => void;
  onColorChange: (color: string) => void;
  onPresenceChange?: (active: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastRef = useRef<{ x: number; y: number } | null>(null);

  const { resolved } = useTheme();
  const isLight = resolved === "light";
  const boardBg = isLight ? BOARD_BG_LIGHT : BOARD_BG_DARK;
  const boardDot = isLight ? BOARD_DOT_LIGHT : BOARD_DOT_DARK;

  const [eraser, setEraser] = useState(false);

  const drawSegment = useCallback(
    (ctx: CanvasRenderingContext2D, s: BoardStroke) => {
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      const isEraser =
        s.tool === "eraser" ||
        (!s.tool && (s.color === BOARD_BG_DARK || s.color === BOARD_BG_LIGHT));
      ctx.beginPath();
      ctx.strokeStyle = isEraser ? boardBg : s.authorColor || s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.moveTo(s.x1 * w, s.y1 * h);
      ctx.lineTo(s.x2 * w, s.y2 * h);
      ctx.stroke();
    },
    [boardBg]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = boardBg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle studio dot pattern on board
    ctx.fillStyle = boardDot;
    for (let x = 24; x < canvas.width; x += 28) {
      for (let y = 24; y < canvas.height; y += 28) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    strokes.forEach((s) => drawSegment(ctx, s));
  }, [strokes, drawSegment, boardBg, boardDot]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const intrinsicWidth = canvas.width || 1280;
    const intrinsicHeight = canvas.height || 720;
    // The canvas is styled with `object-contain`, so the bitmap is centered
    // inside the element box with letterboxing when aspect ratios differ.
    const scale = Math.min(
      rect.width / intrinsicWidth,
      rect.height / intrinsicHeight
    );
    const renderedWidth = intrinsicWidth * scale;
    const renderedHeight = intrinsicHeight * scale;
    const offsetX = rect.left + (rect.width - renderedWidth) / 2;
    const offsetY = rect.top + (rect.height - renderedHeight) / 2;
    return {
      x: Math.min(1, Math.max(0, (e.clientX - offsetX) / renderedWidth)),
      y: Math.min(1, Math.max(0, (e.clientY - offsetY) / renderedHeight)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = getNormalizedPoint(e);
    onPresenceChange?.(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastRef.current) return;
    const next = getNormalizedPoint(e);
    const isEraser = eraser;
    const stroke: BoardStroke = {
      id: `${Date.now()}-${Math.random()}`,
      color: isEraser ? boardBg : localAuthor.color,
      width: isEraser ? 20 : 3,
      x1: lastRef.current.x,
      y1: lastRef.current.y,
      x2: next.x,
      y2: next.y,
      authorId: localAuthor.id,
      authorName: localAuthor.name,
      authorColor: localAuthor.color,
      tool: isEraser ? "eraser" : "pen",
      createdAt: Date.now(),
    };
    lastRef.current = next;
    onStroke(stroke);
  };

  const stopDrawing = () => {
    const wasDrawing = drawingRef.current;
    drawingRef.current = false;
    lastRef.current = null;
    if (wasDrawing) onPresenceChange?.(false);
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

  const activeCount = contributors.filter((c) => c.active).length;

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[14px] glass-panel-strong">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-3 py-2.5 sm:px-3.5">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[12px] font-medium text-studio-text">
            Whiteboard
          </span>
          <span className="text-[11px] text-studio-muted">
            Synced live{activeCount > 0 ? ` · ${activeCount} writing` : ""}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 hidden font-mono text-[10px] uppercase tracking-wider text-studio-muted sm:inline">
            Your color
          </span>
          {WHITEBOARD_COLORS.map((sw) => (
            <button
              key={sw}
              type="button"
              aria-label={`Select color ${sw}`}
              title="Your whiteboard color"
              onClick={() => {
                setEraser(false);
                onColorChange(sw);
              }}
              className={cn(
                "h-6 w-6 rounded-full cursor-pointer transition-transform",
                !eraser &&
                  localAuthor.color.toLowerCase() === sw.toLowerCase() &&
                  "ring-2 ring-studio-text ring-offset-2 ring-offset-studio-bg scale-105"
              )}
              style={{ backgroundColor: sw }}
            />
          ))}

          <span className="mx-1 hidden h-4 w-px bg-hairline sm:inline-block" />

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

          {canClear && (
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
          )}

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

      {/* Contributor legend — shows who is writing / wrote and in their color */}
      <div className="flex min-h-[40px] flex-wrap items-center gap-1.5 border-b border-hairline px-3 py-2 sm:px-3.5">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-studio-muted">
          On this board
        </span>
        {contributors.length === 0 ? (
          <span className="text-[11.5px] text-studio-muted">
            No one has drawn yet — your strokes will be labeled with your name.
          </span>
        ) : (
          contributors.map((c) => (
            <span
              key={c.id}
              className={cn(
                "inline-flex max-w-[210px] items-center gap-1.5 rounded-full px-2 py-1 text-[11px] shadow-[inset_0_0_0_1px_var(--line-subtle)]",
                c.active ? "bg-studio-raised text-studio-text" : "bg-studio-deep/60 text-studio-secondary"
              )}
              title={`${c.name}: ${c.strokes} stroke${c.strokes === 1 ? "" : "s"}`}
            >
              <span
                className={cn(
                  "h-2.5 w-2.5 shrink-0 rounded-full",
                  c.active && "animate-pulse"
                )}
                style={{ backgroundColor: c.color }}
              />
              <span className="truncate font-medium">
                {c.id === localAuthor.id ? `${c.name} (You)` : c.name}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-studio-muted">
                {c.active ? "writing…" : `${c.strokes}`}
              </span>
            </span>
          ))
        )}
      </div>

      <div
        className="relative min-h-0 flex-1 overflow-hidden"
        style={{ backgroundColor: boardBg }}
      >
        <canvas
          ref={canvasRef}
          width={1280}
          height={720}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={stopDrawing}
          onPointerLeave={stopDrawing}
          onPointerCancel={stopDrawing}
          className="h-full w-full touch-none cursor-crosshair object-contain"
        />
      </div>
    </div>
  );
}
