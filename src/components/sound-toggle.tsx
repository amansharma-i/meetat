"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { studioSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

type SoundToggleProps = {
  className?: string;
  compact?: boolean;
};

export function SoundToggle({ className, compact = false }: SoundToggleProps) {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(studioSound.isEnabled());
  }, []);

  const handleToggle = () => {
    const next = studioSound.toggle();
    setEnabled(next);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={enabled ? "Mute interface sound effects" : "Enable interface sound effects"}
      title={enabled ? "Sound cues on" : "Sound cues muted"}
      className={cn(
        "glass-control inline-flex items-center justify-center gap-2 rounded-[9px] text-[13px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer",
        compact ? "h-9 w-9" : "h-9 px-3",
        className
      )}
    >
      {enabled ? (
        <Volume2 className="h-4 w-4 text-signal" strokeWidth={1.6} />
      ) : (
        <VolumeX className="h-4 w-4 text-studio-muted" strokeWidth={1.6} />
      )}
      {!compact && <span>{enabled ? "Sound on" : "Sound off"}</span>}
    </button>
  );
}
