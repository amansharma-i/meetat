"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Plus } from "lucide-react";
import { sanitizeRoomCode, cn } from "@/lib/utils";
import { studioSound } from "@/lib/sounds";
import { CreateMeetingModal } from "@/components/meeting/create-meeting-modal";

type RoomLauncherProps = {
  className?: string;
};

export function RoomLauncher({ className }: RoomLauncherProps) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<"meeting" | "webinar">("meeting");
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Join flow: prompt for the passcode when the room is protected
  const [joinPasscode, setJoinPasscode] = useState("");
  const [joinNeedsPasscode, setJoinNeedsPasscode] = useState(false);
  const [joinChecking, setJoinChecking] = useState(false);

  const handleCreate = () => {
    studioSound.play("click");
    setCreateOpen(true);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const clean = sanitizeRoomCode(code);
    if (!clean) {
      setError("Enter a room code or create a new meeting.");
      return;
    }
    setError(null);

    if (!joinNeedsPasscode) {
      setJoinChecking(true);
      try {
        const res = await fetch(`/api/meetings/${encodeURIComponent(clean)}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.meeting?.hasPasscode) {
            setJoinNeedsPasscode(true);
            setJoinChecking(false);
            return;
          }
        }
      } catch {
        // If lookup fails, continue to the lobby which will prompt if needed.
      }
      setJoinChecking(false);
    } else if (!joinPasscode.trim()) {
      setError("Enter the meeting passcode.");
      return;
    }

    studioSound.play("click");
    try {
      if (joinPasscode.trim()) {
        window.sessionStorage.setItem(
          `meetat:room-passcode:${clean}`,
          joinPasscode.trim()
        );
      }
    } catch {
      // Ignore storage errors; the pre-join lobby will still prompt.
    }
    router.push(mode === "webinar" ? `/room/${clean}?mode=webinar` : `/room/${clean}`);
  };

  return (
    <div className={cn("mx-auto w-full max-w-[540px]", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-center">
        <button
          type="button"
          onClick={handleCreate}
          className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-studio-text px-5 text-[14px] font-medium text-studio-deep transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98] cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          New meeting
        </button>

        <form onSubmit={handleJoin} className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor="room-code-input" className="sr-only">
              Room code
            </label>
            <input
              id="room-code-input"
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setJoinNeedsPasscode(false);
                setJoinPasscode("");
                if (error) setError(null);
              }}
              placeholder="Enter room code"
              autoComplete="off"
              className="h-12 w-full rounded-[10px] bg-studio-surface/85 px-4 text-[16px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)] transition-shadow sm:text-[14px]"
            />
          </div>
          <button
            type="submit"
            disabled={joinChecking}
            aria-label="Join room"
            className="glass-control inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[10px] px-4 text-[14px] font-medium text-studio-text disabled:opacity-60 cursor-pointer"
          >
            {joinChecking ? "..." : "Join"}
            <ArrowRight className="h-4 w-4 text-studio-secondary" strokeWidth={1.7} />
          </button>
        </form>
      </div>

      {joinNeedsPasscode && (
        <div className="mx-auto mt-3 max-w-[360px] text-left">
          <label
            htmlFor="room-passcode-input"
            className="flex items-center gap-1.5 text-[12.5px] font-medium text-studio-secondary"
          >
            <Lock className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
            Meeting passcode
          </label>
          <input
            id="room-passcode-input"
            type="password"
            required
            maxLength={24}
            value={joinPasscode}
            onChange={(e) => {
              setJoinPasscode(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter the passcode shared by the host"
            autoComplete="off"
            className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-surface/85 px-3.5 font-mono text-[16px] text-studio-text placeholder:font-sans placeholder:text-studio-muted shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)] sm:text-[14px]"
          />
          <p className="mt-1.5 text-[12px] text-studio-muted">
            This room is passcode protected. Enter the passcode to continue.
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[12px] text-studio-muted">
        <span>Room type</span>
        <div
          role="radiogroup"
          aria-label="Room mode"
          className="inline-flex items-center rounded-[8px] bg-studio-deep/75 p-0.5 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]"
        >
          {(["meeting", "webinar"] as const).map((item) => {
            const active = mode === item;
            return (
              <button
                key={item}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  studioSound.play("click");
                  setMode(item);
                }}
                className={cn(
                  "rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-studio-raised text-studio-text"
                    : "text-studio-muted hover:text-studio-secondary"
                )}
              >
                {item === "meeting" ? "Meeting" : "Webinar (100+)"}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-2.5 text-center text-[13px] text-danger">
          {error}
        </p>
      )}

      <CreateMeetingModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        initialMode={mode}
        onCreated={(meeting) => {
          router.push(
            meeting.mode === "webinar"
              ? `/room/${meeting.roomCode}?mode=webinar`
              : `/room/${meeting.roomCode}`
          );
        }}
      />
    </div>
  );
}
