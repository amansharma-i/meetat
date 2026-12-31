"use client";

import { cn } from "@/lib/utils";

const BAR_WEIGHTS_4 = [0.58, 1.0, 0.84, 0.48];
const BAR_WEIGHTS_5 = [0.46, 0.78, 1.0, 0.76, 0.44];

/**
 * Dynamic audio waveform indicator whose bar heights scale directly
 * with the speaker's live amplitude (low voice -> low wave, loud -> high wave).
 */
export function VoiceWave({
  level = 0,
  active = false,
  bars = 4,
  size = "md",
  className,
}: {
  level?: number;
  active?: boolean;
  bars?: 4 | 5;
  size?: "sm" | "md";
  className?: string;
}) {
  const weights = bars === 5 ? BAR_WEIGHTS_5 : BAR_WEIGHTS_4;
  const maxHeight = size === "sm" ? 12 : 16;
  const minHeight = size === "sm" ? 3 : 3.5;
  const clamped = active ? Math.max(0.14, Math.min(1, level)) : 0;

  return (
    <span
      aria-label={active ? "Speaking" : undefined}
      aria-hidden={!active}
      className={cn(
        "inline-flex shrink-0 items-center gap-[2px]",
        size === "sm" ? "h-3.5" : "h-4",
        className
      )}
    >
      {weights.map((weight, i) => {
        const heightPx = active
          ? Math.round((minHeight + (maxHeight - minHeight) * clamped * weight) * 10) / 10
          : minHeight;
        return (
          <span
            key={i}
            style={{ height: `${heightPx}px` }}
            className={cn(
              "block rounded-full transition-[height,opacity,background-color] duration-75 ease-out",
              size === "sm" ? "w-[2px]" : "w-[2.5px]",
              active ? "bg-signal opacity-100" : "bg-studio-muted/50 opacity-60"
            )}
          />
        );
      })}
    </span>
  );
}
