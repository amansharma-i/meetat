"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  Check,
  Copy,
  Lock,
  LogOut,
  Plus,
  Radio,
  Shield,
  Trash2,
  Unlock,
  Users,
  Video,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { studioSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";
import type { MeetingRecord, RecordingRecord } from "@/lib/store";

type PublicUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  providers: string[];
};

export function DashboardClient({
  user,
  initialMeetings,
  initialRecordings,
}: {
  user: PublicUser;
  initialMeetings: MeetingRecord[];
  initialRecordings: RecordingRecord[];
}) {
  const router = useRouter();
  const [meetings, setMeetings] = useState<MeetingRecord[]>(initialMeetings);
  const [recordings, setRecordings] = useState<RecordingRecord[]>(initialRecordings);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"meeting" | "webinar">("meeting");
  const [scheduledAt, setScheduledAt] = useState("");
  const [passcode, setPasscode] = useState("");
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/meetings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          mode,
          scheduledAt: scheduledAt || null,
          passcode: passcode.trim() || null,
          waitingRoom,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create meeting.");
        return;
      }
      studioSound.play("click");
      setMeetings((prev) => [data.meeting, ...prev]);
      setTitle("");
      setScheduledAt("");
      setPasscode("");
    } catch {
      setError("Network error while creating meeting.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (roomCode: string, roomMode: string) => {
    const url = `${window.location.origin}/room/${roomCode}?mode=${roomMode}`;
    try {
      await navigator.clipboard.writeText(url);
      studioSound.play("click");
      setCopiedCode(roomCode);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const toggleLock = async (m: MeetingRecord) => {
    const res = await fetch(`/api/meetings/${m.roomCode}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: !m.locked }),
    });
    if (res.ok) {
      const data = await res.json();
      studioSound.play("click");
      setMeetings((prev) =>
        prev.map((item) => (item.id === m.id ? data.meeting : item))
      );
    }
  };

  const handleDelete = async (m: MeetingRecord) => {
    const res = await fetch(`/api/meetings/${m.roomCode}`, {
      method: "DELETE",
    });
    if (res.ok) {
      studioSound.play("click");
      setMeetings((prev) => prev.filter((item) => item.id !== m.id));
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    studioSound.play("leave");
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-dvh bg-studio-bg text-studio-text">
      <header className="sticky top-0 z-20 border-b border-hairline bg-studio-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link href="/">
              <BrandMark />
            </Link>
            <nav className="hidden sm:flex items-center gap-5 text-[13.5px]">
              <Link href="/dashboard" className="text-studio-text font-medium">
                Meetings
              </Link>
              <Link
                href="/settings/security"
                className="text-studio-secondary hover:text-studio-text transition-colors"
              >
                Security &amp; 2FA
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <SoundToggle compact />
            <Link
              href="/settings/security"
              className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] text-studio-secondary hover:text-studio-text sm:px-3"
            >
              <Shield
                className={cn(
                  "h-3.5 w-3.5",
                  user.twoFactorEnabled ? "text-signal" : "text-studio-muted"
                )}
                strokeWidth={1.7}
              />
              <span className="hidden sm:inline">
                {user.twoFactorEnabled ? "2FA on" : "Security"}
              </span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-2.5 text-[13px] text-studio-secondary hover:text-studio-text cursor-pointer sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
        {/* Mobile navigation strip */}
        <nav
          aria-label="Workspace"
          className="flex sm:hidden items-center gap-2 border-t border-hairline px-4 py-2 text-[13px]"
        >
          <Link
            href="/dashboard"
            className="rounded-[7px] bg-studio-raised px-3 py-1.5 font-medium text-studio-text"
          >
            Meetings
          </Link>
          <Link
            href="/settings/security"
            className="rounded-[7px] px-3 py-1.5 text-studio-secondary hover:text-studio-text"
          >
            Security &amp; 2FA
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[12px] text-signal">Host workspace</p>
            <h1 className="mt-1.5 text-[28px] font-medium tracking-[-0.02em] sm:text-[32px]">
              Meetings
            </h1>
            <p className="mt-1 text-[14px] text-studio-secondary">
              Signed in as {user.email}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="rounded-[12px] glass-tile px-4 py-3">
              <p className="text-[12px] text-studio-muted">Rooms created</p>
              <p className="mt-1 font-mono text-[22px] font-medium tabular-nums text-studio-text">
                {meetings.length}
              </p>
            </div>
            <div className="rounded-[12px] glass-tile px-4 py-3">
              <p className="text-[12px] text-studio-muted">Security</p>
              <p className="mt-1 text-[15px] font-medium text-studio-text">
                {user.twoFactorEnabled ? "2FA active" : "Password"}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
          {/* Create / schedule room */}
          <form
            onSubmit={handleCreate}
            className="rounded-[16px] glass-panel p-5 sm:p-6 space-y-4"
          >
            <h2 className="text-[16px] font-medium text-studio-text">
              Schedule a room
            </h2>

            <div>
              <label
                htmlFor="meeting-title"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Title
              </label>
              <input
                id="meeting-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Weekly design review"
                className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/80 px-3 text-[13.5px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <div>
              <span className="block text-[13px] font-medium text-studio-secondary">
                Room mode
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(["meeting", "webinar"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={cn(
                      "h-9 rounded-[8px] text-[12.5px] font-medium cursor-pointer transition-colors",
                      mode === item
                        ? "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                        : "bg-studio-deep/65 text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]"
                    )}
                  >
                    {item === "meeting" ? "Meeting" : "Webinar (100+)"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="meeting-date"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Start time (optional)
              </label>
              <input
                id="meeting-date"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/80 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <div>
              <label
                htmlFor="meeting-passcode"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Passcode (optional)
              </label>
              <input
                id="meeting-passcode"
                type="text"
                maxLength={24}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="e.g. 482910"
                autoComplete="off"
                className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/80 px-3 font-mono text-[13px] text-studio-text placeholder:font-sans placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <label className="flex items-center gap-2.5 text-[13px] text-studio-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={waitingRoom}
                onChange={(e) => setWaitingRoom(e.target.checked)}
                className="h-4 w-4 rounded accent-[#2dd4bf]"
              />
              <span>Enable waiting room lobby</span>
            </label>

            {error && (
              <p role="alert" className="text-[12.5px] text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              {creating ? "Creating..." : "Create room"}
            </button>
          </form>

          {/* Meetings list */}
          <div className="space-y-3">
            {meetings.length === 0 ? (
              <div className="rounded-[16px] glass-tile p-10 text-center">
                <Video className="mx-auto h-7 w-7 text-studio-muted" strokeWidth={1.5} />
                <p className="mt-3 text-[15px] font-medium text-studio-text">
                  No scheduled meetings yet
                </p>
                <p className="mt-1 text-[13.5px] text-studio-secondary">
                  Create a room on the left to generate an invite link with host controls.
                </p>
              </div>
            ) : (
              meetings.map((m) => (
                <article
                  key={m.id}
                  className="flex flex-col justify-between gap-4 rounded-[14px] glass-tile p-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-[15.5px] font-medium text-studio-text">
                        {m.title}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-[6px] bg-studio-deep/75 px-2 py-0.5 font-mono text-[11px] text-studio-secondary shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]">
                        {m.mode === "webinar" ? (
                          <Radio className="h-3 w-3 text-signal" strokeWidth={1.7} />
                        ) : (
                          <Users className="h-3 w-3 text-signal" strokeWidth={1.7} />
                        )}
                        {m.mode}
                      </span>
                      {m.locked && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-danger-soft px-2 py-0.5 font-mono text-[11px] text-danger">
                          <Lock className="h-3 w-3" strokeWidth={1.7} />
                          Locked
                        </span>
                      )}
                      {m.passcodeHash && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-signal-dim px-2 py-0.5 font-mono text-[11px] text-signal">
                          Passcode
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[12px] text-studio-muted">
                      <span>{m.roomCode}</span>
                      {m.scheduledAt && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" strokeWidth={1.6} />
                          {new Date(m.scheduledAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(m.roomCode, m.mode)}
                      className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[12.5px] text-studio-secondary hover:text-studio-text cursor-pointer"
                    >
                      {copiedCode === m.roomCode ? (
                        <Check className="h-3.5 w-3.5 text-signal" strokeWidth={1.8} />
                      ) : (
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                      )}
                      {copiedCode === m.roomCode ? "Copied" : "Copy"}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleLock(m)}
                      aria-label={m.locked ? "Unlock room" : "Lock room"}
                      title={m.locked ? "Unlock room" : "Lock room"}
                      className="glass-control inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-studio-secondary hover:text-studio-text cursor-pointer"
                    >
                      {m.locked ? (
                        <Lock className="h-3.5 w-3.5 text-danger" strokeWidth={1.7} />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" strokeWidth={1.7} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(m)}
                      aria-label="Delete meeting"
                      className="glass-control inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-studio-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                    </button>

                    <Link
                      href={`/room/${m.roomCode}?mode=${m.mode}&role=host`}
                      className="inline-flex h-9 items-center justify-center rounded-[8px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep hover:bg-white"
                    >
                      Start
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>

        {/* Cloud Recordings Gallery */}
        <section className="mt-10">
          <h2 className="text-[18px] font-medium text-studio-text">
            Cloud recordings ({recordings.length})
          </h2>
          {recordings.length === 0 ? (
            <p className="mt-2 text-[13.5px] text-studio-muted">
              Recordings captured with LiveKit Egress to Backblaze B2 will appear here.
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recordings.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-3 rounded-[14px] glass-tile p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[14px] font-medium text-studio-text">
                        {rec.title}
                      </p>
                      <span
                        className={cn(
                          "rounded-[6px] px-2 py-0.5 font-mono text-[10.5px] uppercase",
                          rec.status === "ready"
                            ? "bg-signal-dim text-signal"
                            : rec.status === "recording"
                            ? "bg-danger-soft text-danger"
                            : "bg-studio-raised text-studio-muted"
                        )}
                      >
                        {rec.status}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11.5px] text-studio-muted">
                      {rec.roomCode} · {new Date(rec.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/recordings?id=${encodeURIComponent(rec.id)}`, {
                          method: "DELETE",
                        });
                        if (res.ok) {
                          setRecordings((prev) => prev.filter((item) => item.id !== rec.id));
                        }
                      }}
                      className="glass-control inline-flex h-8 items-center gap-1 rounded-[7px] px-2.5 text-[12px] text-studio-muted hover:text-danger cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" strokeWidth={1.7} />
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
