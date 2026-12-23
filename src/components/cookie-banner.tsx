"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { studioSound } from "@/lib/sounds";

const COOKIE_KEY = "meetat:cookie-consent";

export function CookieBanner() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COOKIE_KEY);
      if (!saved) setOpen(true);
    } catch {
      setOpen(true);
    }
  }, []);

  const save = (choice: "all" | "essential") => {
    try {
      window.localStorage.setItem(
        COOKIE_KEY,
        JSON.stringify({ choice, savedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore storage errors.
    }
    studioSound.play("click");
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-[520px] rounded-[16px] glass-panel-strong p-4 sm:inset-x-auto sm:bottom-5 sm:left-5 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-signal-dim text-signal">
          <Cookie className="h-4 w-4" strokeWidth={1.7} />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-medium text-studio-text">
            Cookie preferences
          </p>
          <p className="mt-1 text-[12.5px] leading-[1.55] text-studio-secondary">
            MeetAt uses essential cookies for sign-in sessions and security, plus optional
            preferences for theme and sound cues. Read our{" "}
            <Link href="/cookies" className="text-signal hover:underline">
              Cookie Policy
            </Link>
            .
          </p>
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => save("all")}
              className="h-8 rounded-[8px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep cursor-pointer"
            >
              Accept all
            </button>
            <button
              type="button"
              onClick={() => save("essential")}
              className="glass-control h-8 rounded-[8px] px-3 text-[12.5px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
            >
              Essential only
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
