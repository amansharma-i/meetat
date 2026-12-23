"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Hand,
  Mic,
  MicOff,
  MonitorUp,
  MessageSquare,
  Users,
  Video,
  Radio,
  Smile,
} from "lucide-react";
import { studioSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

type PreviewTile = {
  id: string;
  name: string;
  role: string;
  initials: string;
  tone: string;
  muted?: boolean;
  speaking?: boolean;
};

const MEETING_TILES: PreviewTile[] = [
  {
    id: "ananya",
    name: "Ananya Rao",
    role: "Host",
    initials: "AR",
    tone: "from-[#1a2c33] via-[#132028] to-[#0d141b]",
    speaking: true,
  },
  {
    id: "marcus",
    name: "Marcus Chen",
    role: "Engineering",
    initials: "MC",
    tone: "from-[#1e2634] via-[#151c27] to-[#0f141c]",
  },
  {
    id: "elena",
    name: "Elena Novak",
    role: "Design",
    initials: "EN",
    tone: "from-[#252430] via-[#191a24] to-[#11131b]",
    muted: true,
  },
  {
    id: "david",
    name: "David Okafor",
    role: "Product",
    initials: "DO",
    tone: "from-[#1d2825] via-[#151d1c] to-[#0e1416]",
  },
  {
    id: "sora",
    name: "Sora Takahashi",
    role: "Operations",
    initials: "ST",
    tone: "from-[#262520] via-[#1b1b18] to-[#111318]",
    muted: true,
  },
  {
    id: "noah",
    name: "Noah Lindqvist",
    role: "Infrastructure",
    initials: "NL",
    tone: "from-[#1c2331] via-[#141a24] to-[#0d121a]",
  },
];

const AUDIO_LEVELS = [0.35, 0.72, 0.54, 0.9, 0.48];

export function StagePreview() {
  const [mode, setMode] = useState<"meeting" | "webinar">("meeting");
  const [micMuted, setMicMuted] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [activeSpeaker, setActiveSpeaker] = useState("ananya");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const speakerTimer = window.setInterval(() => {
      setActiveSpeaker((prev) =>
        prev === "ananya" ? "marcus" : prev === "marcus" ? "david" : "ananya"
      );
    }, 3600);
    const waveTimer = window.setInterval(() => {
      setTick((t) => (t + 1) % 10);
    }, 280);
    return () => {
      window.clearInterval(speakerTimer);
      window.clearInterval(waveTimer);
    };
  }, []);

  const visibleTiles =
    mode === "meeting" ? MEETING_TILES : MEETING_TILES.slice(0, 2);

  return (
    <div className="relative mx-auto w-full max-w-[1080px] rounded-[20px] glass-panel-strong overflow-hidden">
      {/* Top studio header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-2 w-2 rounded-full bg-signal" aria-hidden="true" />
          <span className="truncate text-[13px] font-medium text-studio-text">
            q4-product-townhall
          </span>
          <span className="hidden sm:inline font-mono text-[12px] tabular-nums text-studio-muted">
            00:24:18
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Preview room mode"
            className="inline-flex items-center rounded-[9px] bg-studio-deep/70 p-0.5 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]"
          >
            {(["meeting", "webinar"] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    studioSound.play("click");
                    setMode(tab);
                  }}
                  className={cn(
                    "rounded-[7px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-studio-raised text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                      : "text-studio-muted hover:text-studio-secondary"
                  )}
                >
                  {tab === "meeting" ? "Meeting" : "Webinar"}
                </button>
              );
            })}
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-studio-raised/80 px-2.5 py-1 font-mono text-[12px] tabular-nums text-studio-secondary shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]">
            <Users className="h-3.5 w-3.5 text-studio-muted" strokeWidth={1.6} />
            128
          </span>
        </div>
      </div>

      {/* Video grid stage */}
      <div className="relative p-3 sm:p-4 studio-dot-grid">
        <div
          className={cn(
            "grid gap-3 transition-[grid-template-columns] duration-300",
            mode === "meeting"
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              : "grid-cols-1 sm:grid-cols-2"
          )}
        >
          <AnimatePresence mode="popLayout">
            {visibleTiles.map((tile) => {
              const isSpeaking =
                mode === "webinar"
                  ? tile.id === "ananya"
                  : activeSpeaker === tile.id && !tile.muted;
              return (
                <motion.div
                  key={tile.id}
                  layout
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "relative aspect-[16/10] overflow-hidden rounded-[12px] glass-tile bg-gradient-to-br transition-shadow duration-200",
                    tile.tone,
                    isSpeaking &&
                      "shadow-[0_0_0_1.5px_rgba(45,212,191,0.75),inset_0_1px_0_rgba(255,255,255,0.14)]"
                  )}
                >
                  {/* Subtle geometric pattern inside tile */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.06] studio-mesh-lines"
                  />

                  {/* Center studio avatar */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div
                      className={cn(
                        "flex h-16 w-16 items-center justify-center rounded-full text-[18px] font-medium tracking-[-0.01em] text-studio-text transition-transform duration-300",
                        "bg-studio-deep/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_0_1px_rgba(237,241,247,0.1)]",
                        isSpeaking && "scale-[1.03]"
                      )}
                    >
                      {tile.initials}
                    </div>
                  </div>

                  {/* Top status chip */}
                  {isSpeaking && (
                    <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-[6px] bg-studio-deep/75 px-2 py-1 backdrop-blur-md">
                      <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
                        {AUDIO_LEVELS.map((base, idx) => {
                          const scale = 0.4 + (((tick + idx * 2) % 5) / 5) * base;
                          return (
                            <span
                              key={idx}
                              className="w-[2px] rounded-full bg-signal transition-transform duration-200 origin-bottom"
                              style={{ height: "100%", transform: `scaleY(${scale})` }}
                            />
                          );
                        })}
                      </span>
                      <span className="text-[11px] font-medium text-studio-text">
                        Speaking
                      </span>
                    </div>
                  )}

                  {/* Bottom nameplate */}
                  <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
                    <div className="inline-flex min-w-0 items-center gap-2 rounded-[7px] bg-studio-deep/72 px-2.5 py-1 backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]">
                      {tile.muted ? (
                        <MicOff className="h-3.5 w-3.5 shrink-0 text-danger" strokeWidth={1.7} />
                      ) : (
                        <Mic className="h-3.5 w-3.5 shrink-0 text-studio-secondary" strokeWidth={1.7} />
                      )}
                      <span className="truncate text-[12px] font-medium text-studio-text">
                        {tile.name}
                      </span>
                      <span className="hidden md:inline text-[11px] text-studio-muted">
                        {tile.role}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Webinar listener bar */}
        <AnimatePresence>
          {mode === "webinar" && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-studio-deep/65 px-3.5 py-2.5 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]"
            >
              <div className="flex items-center gap-2 text-[12px] text-studio-secondary">
                <Radio className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                <span>Stage view active</span>
                <span className="text-studio-muted">·</span>
                <span className="font-mono tabular-nums text-studio-text">
                  126 listeners
                </span>
              </div>
              <span className="text-[12px] text-studio-muted">
                Dynacast saves bandwidth by subscribing only to stage speakers
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom floating control dock preview */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-studio-deep/55 px-4 py-3 sm:px-5">
        <div className="hidden md:flex items-center gap-2 text-[12px] text-studio-muted">
          <span className="keycap">M</span>
          <span>Mute</span>
          <span className="ml-2 keycap">H</span>
          <span>Hand</span>
          <span className="ml-2 keycap">C</span>
          <span>Chat</span>
        </div>

        <div className="mx-auto md:mx-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !micMuted;
              setMicMuted(next);
              studioSound.play(next ? "mute" : "unmute");
            }}
            aria-label={micMuted ? "Unmute preview microphone" : "Mute preview microphone"}
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-[10px] cursor-pointer transition-colors",
              micMuted
                ? "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]"
                : "glass-control text-studio-text"
            )}
          >
            {micMuted ? (
              <MicOff className="h-4 w-4" strokeWidth={1.7} />
            ) : (
              <Mic className="h-4 w-4" strokeWidth={1.7} />
            )}
          </button>

          <button
            type="button"
            onClick={() => studioSound.play("cam-on")}
            aria-label="Preview camera toggle"
            className="glass-control inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-text cursor-pointer"
          >
            <Video className="h-4 w-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => studioSound.play("share-on")}
            aria-label="Preview screen share"
            className="glass-control inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-text cursor-pointer"
          >
            <MonitorUp className="h-4 w-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !handRaised;
              setHandRaised(next);
              studioSound.play("hand");
            }}
            aria-label="Preview raise hand"
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-[10px] cursor-pointer transition-colors",
              handRaised
                ? "bg-amber/15 text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.38)]"
                : "glass-control text-studio-text"
            )}
          >
            <Hand className="h-4 w-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => studioSound.play("reaction")}
            aria-label="Preview reaction chime"
            className="glass-control inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-text cursor-pointer"
          >
            <Smile className="h-4 w-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => studioSound.play("message")}
            aria-label="Preview chat chime"
            className="glass-control inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-text cursor-pointer"
          >
            <MessageSquare className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>

        <span className="hidden lg:inline-flex items-center gap-1.5 font-mono text-[11px] text-studio-muted">
          SFU · Adaptive stream
        </span>
      </div>
    </div>
  );
}
