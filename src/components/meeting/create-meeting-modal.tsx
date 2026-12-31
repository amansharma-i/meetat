"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { Lock, Radio, Users, X } from "lucide-react";
import {
  cn,
  generateRoomCode,
  MIN_PASSCODE_LENGTH,
} from "@/lib/utils";
import { studioSound } from "@/lib/sounds";
import type { ClientMeetingRecord } from "@/lib/store";

export function CreateMeetingModal({
  open,
  onClose,
  initialMode = "meeting",
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: "meeting" | "webinar";
  onCreated: (meeting: ClientMeetingRecord) => void;
}) {
  const [title, setTitle] = useState("");
  const [passcode, setPasscode] = useState("");
  const [mode, setMode] = useState<"meeting" | "webinar">(initialMode);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setPasscode("");
    setMode(initialMode);
    setWaitingRoom(false);
    setSubmitting(false);
    setError(null);
    setNeedsAuth(false);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Enter a meeting name.");
      return;
    }
    const cleanPasscode = passcode.trim();
    if (!cleanPasscode) {
      setError("Enter a meeting passcode.");
      return;
    }
    if (cleanPasscode.length < MIN_PASSCODE_LENGTH) {
      setError(`Passcode must be at least ${MIN_PASSCODE_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    setNeedsAuth(false);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: cleanTitle,
          roomCode: generateRoomCode(),
          mode,
          waitingRoom,
          passcode: cleanPasscode,
        }),
      });
      if (res.status === 401) {
        setNeedsAuth(true);
        setError(
          "Sign in to create a named meeting with host controls and a passcode."
        );
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create meeting.");
        return;
      }
      studioSound.play("join");
      onCreated(data.meeting as ClientMeetingRecord);
      onClose();
    } catch {
      setError("Network error while creating the meeting.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-meeting-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[480px] max-h-[92dvh] space-y-4 overflow-y-auto rounded-[18px] glass-panel-strong p-5 sm:p-6 studio-scroll"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] text-signal">New meeting</p>
            <h2 id="create-meeting-title" className="text-[19px] font-medium">
              Create a room
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create meeting dialog"
            className="glass-control inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <label
            htmlFor="create-meeting-name"
            className="block text-[13px] font-medium text-studio-secondary"
          >
            Meeting name
          </label>
          <input
            id="create-meeting-name"
            type="text"
            required
            maxLength={100}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Design sync"
            autoComplete="off"
            className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/85 px-3.5 text-[16px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)] sm:text-[14px]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="create-meeting-passcode"
              className="block text-[13px] font-medium text-studio-secondary"
            >
              Passcode
            </label>
            <span className="font-mono text-[10.5px] text-signal">Required</span>
          </div>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-studio-muted"
              strokeWidth={1.7}
            />
            <input
              id="create-meeting-passcode"
              type="text"
              required
              minLength={MIN_PASSCODE_LENGTH}
              maxLength={24}
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Set a passcode for guests"
              autoComplete="off"
              className="h-11 w-full rounded-[10px] bg-studio-deep/85 pl-9 pr-3.5 font-mono text-[16px] text-studio-text placeholder:font-sans placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)] sm:text-[14px]"
            />
          </div>
          <p className="mt-1.5 text-[11.5px] text-studio-muted">
            Guests will be prompted for this passcode before joining. You and co-hosts can join
            without it.
          </p>
        </div>

        <div>
          <span className="block text-[13px] font-medium text-studio-secondary">
            Room format
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["meeting", "webinar"] as const).map((item) => {
              const active = mode === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    studioSound.play("click");
                    setMode(item);
                  }}
                  className={cn(
                    "inline-flex h-11 items-center justify-center gap-1.5 rounded-[10px] text-[13px] font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                      : "bg-studio-deep/70 text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] hover:text-studio-secondary"
                  )}
                >
                  {item === "meeting" ? (
                    <Users className="h-3.5 w-3.5" strokeWidth={1.7} />
                  ) : (
                    <Radio className="h-3.5 w-3.5" strokeWidth={1.7} />
                  )}
                  {item === "meeting" ? "Meeting" : "Webinar (100+)"}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-[13px] text-studio-secondary cursor-pointer">
          <input
            type="checkbox"
            checked={waitingRoom}
            onChange={(e) => setWaitingRoom(e.target.checked)}
            className="h-4 w-4 accent-[#2dd4bf]"
          />
          <span>Enable waiting room (host admits guests)</span>
        </label>

        {error && (
          <div
            role="alert"
            className="rounded-[10px] bg-danger-soft p-3 text-[12.5px] text-studio-text shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]"
          >
            <p>{error}</p>
            {needsAuth && (
              <Link
                href="/login"
                className="mt-2 inline-flex text-[12.5px] font-medium text-signal hover:underline"
              >
                Go to sign in →
              </Link>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="glass-control h-10 rounded-[9px] px-4 text-[13.5px] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !title.trim() || !passcode.trim()}
            className="inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Creating..." : "Create room"}
          </button>
        </div>
      </form>
    </div>
  );
}
