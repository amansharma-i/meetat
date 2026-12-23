"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "@/components/theme-provider";
import { studioSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

const ORDER: ThemePreference[] = ["dark", "light", "system"];

export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { theme, setTheme } = useTheme();

  const cycle = () => {
    const idx = ORDER.indexOf(theme);
    const next = ORDER[(idx + 1) % ORDER.length];
    studioSound.play("click");
    setTheme(next);
  };

  const Icon = theme === "light" ? Sun : theme === "system" ? Monitor : Moon;
  const label =
    theme === "light" ? "Light" : theme === "system" ? "System" : "Dark";

  return (
    <button
      type="button"
      onClick={cycle}
      aria-label={`Switch theme (current: ${label})`}
      title={`Theme: ${label} (click to switch)`}
      className={cn(
        "glass-control inline-flex h-9 items-center justify-center gap-1.5 rounded-[9px] text-[13px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer",
        showLabel ? "px-3" : "w-9",
        className
      )}
    >
      <Icon className="h-4 w-4" strokeWidth={1.6} />
      {showLabel && <span>{label}</span>}
    </button>
  );
}
