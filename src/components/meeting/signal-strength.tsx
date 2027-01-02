"use client";

import { ConnectionQuality } from "livekit-client";
import { cn } from "@/lib/utils";

const QUALITY_META: Record<
  ConnectionQuality,
  { bars: number; label: string; colorClass: string; textClass: string }
> = {
  [ConnectionQuality.Excellent]: {
    bars: 4,
    label: "Excellent",
    colorClass: "bg-signal",
    textClass: "text-signal",
  },
  [ConnectionQuality.Good]: {
    bars: 3,
    label: "Good",
    colorClass: "bg-signal/85",
    textClass: "text-signal",
  },
  [ConnectionQuality.Poor]: {
    bars: 2,
    label: "Poor",
    colorClass: "bg-amber",
    textClass: "text-amber",
  },
  [ConnectionQuality.Lost]: {
    bars: 1,
    label: "Lost",
    colorClass: "bg-danger",
    textClass: "text-danger",
  },
  [ConnectionQuality.Unknown]: {
    bars: 0,
    label: "Checking",
    colorClass: "bg-studio-muted/50",
    textClass: "text-studio-muted",
  },
};

const BAR_HEIGHTS_MD = ["h-1.5", "h-2.5", "h-3.5", "h-4"];
const BAR_HEIGHTS_SM = ["h-1", "h-1.5", "h-2.5", "h-3"];

/**
 * Displays LiveKit connection quality as 4 ascending signal bars
 * with an animated hover tooltip showing the live status.
 */
export function SignalStrength({
  quality = ConnectionQuality.Unknown,
  size = "md",
  showLabel = false,
  tooltipPlacement = "bottom",
  className,
}: {
  quality?: ConnectionQuality;
  size?: "sm" | "md";
  showLabel?: boolean;
  tooltipPlacement?: "top" | "bottom";
  className?: string;
}) {
  const meta = QUALITY_META[quality] ?? QUALITY_META[ConnectionQuality.Unknown];
  const heights = size === "sm" ? BAR_HEIGHTS_SM : BAR_HEIGHTS_MD;

  return (
    <div
      className={cn(
        "group/sig relative inline-flex shrink-0 items-center gap-1.5",
        className
      )}
      aria-label={`Connection quality: ${meta.label}`}
    >
      <span className="inline-flex items-end gap-[2px]" aria-hidden="true">
        {heights.map((hClass, idx) => {
          const lit = idx < meta.bars;
          return (
            <span
              key={idx}
              className={cn(
                "block rounded-full transition-colors duration-200",
                size === "sm" ? "w-[2px]" : "w-[2.5px]",
                hClass,
                lit ? meta.colorClass : "bg-studio-muted/30"
              )}
            />
          );
        })}
      </span>

      {showLabel && (
        <span
          className={cn(
            "hidden font-mono text-[11px] font-medium md:inline",
            meta.textClass
          )}
        >
          {meta.label}
        </span>
      )}

      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-50 hidden -translate-x-1/2 scale-95 whitespace-nowrap rounded-[8px] glass-panel-strong px-2.5 py-1 font-mono text-[11px] text-studio-text opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_0_0_1px_rgba(255,255,255,0.12)] transition-all duration-150 ease-out group-hover/sig:translate-y-0 group-hover/sig:scale-100 group-hover/sig:opacity-100 sm:inline-flex sm:items-center sm:gap-1.5",
          tooltipPlacement === "top"
            ? "bottom-[calc(100%+8px)] translate-y-1"
            : "top-[calc(100%+8px)] -translate-y-1"
        )}
      >
        <span className="text-studio-muted">Signal:</span>
        <span className={meta.textClass}>{meta.label}</span>
      </span>
    </div>
  );
}
