"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  Mic,
  MicOff,
  Radio,
  Users,
  Video,
  VideoOff,
  AlertCircle,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { studioSound } from "@/lib/sounds";
import { cn, getInitials } from "@/lib/utils";

export type PreJoinPayload = {
  name: string;
  passcode?: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  mode: "meeting" | "webinar";
  role: "host" | "participant";
};

type PreJoinLobbyProps = {
  room: string;
  initialMode: "meeting" | "webinar";
  initialRole: "host" | "participant";
  joining: boolean;
  error: string | null;
  errorCode?: string | null;
  onJoin: (payload: PreJoinPayload) => void;
};

export function PreJoinLobby({
  room,
  initialMode,
  initialRole,
  joining,
  error,
  errorCode,
  onJoin,
}: PreJoinLobbyProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [audioEnabled, setAudioEnabled] = useState(
    initialMode === "meeting" || initialRole === "host"
  );
  const [videoEnabled, setVideoEnabled] = useState(
    initialMode === "meeting" || initialRole === "host"
  );
  const [mode, setMode] = useState<"meeting" | "webinar">(initialMode);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const canPublish = mode === "meeting" || initialRole === "host";

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("meetat:display-name");
      if (saved) setName(saved);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };

    const startPreview = async () => {
      stopStream();
      if (!videoEnabled || !canPublish) {
        if (videoRef.current) videoRef.current.srcObject = null;
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError("Camera preview is unavailable in this browser.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setMediaError(null);
      } catch {
        setMediaError("Camera permission denied. You can still join without video.");
        setVideoEnabled(false);
      }
    };

    startPreview();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [videoEnabled, canPublish]);

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      studioSound.play("click");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    try {
      window.localStorage.setItem("meetat:display-name", cleanName);
    } catch {
      // Ignore storage errors.
    }
    studioSound.play("click");
    onJoin({
      name: cleanName,
      passcode: passcode.trim() || undefined,
      audioEnabled: canPublish ? audioEnabled : false,
      videoEnabled: canPublish ? videoEnabled : false,
      mode,
      role: initialRole,
    });
  };

  return (
    <div className="relative min-h-dvh bg-studio-bg text-studio-text flex flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 studio-dot-grid opacity-55 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]"
      />

      {/* Minimal top bar */}
      <header className="relative z-10 flex h-16 items-center justify-between border-b border-hairline px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-studio-secondary hover:text-studio-text transition-colors"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.6} />
            <span className="hidden sm:inline">Back</span>
          </Link>
          <span className="h-4 w-px bg-hairline" aria-hidden="true" />
          <BrandMark />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopyInvite}
            className="glass-control inline-flex h-9 items-center gap-2 rounded-[9px] px-3 text-[13px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
          >
            {copied ? (
              <Check className="h-4 w-4 text-signal" strokeWidth={1.7} />
            ) : (
              <Copy className="h-4 w-4" strokeWidth={1.6} />
            )}
            <span>{copied ? "Link copied" : "Copy link"}</span>
          </button>
          <SoundToggle compact />
        </div>
      </header>

      {/* Main studio pre-join */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1040px] flex-1 items-center px-4 py-10 sm:px-6">
        <div className="grid w-full gap-6 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
          {/* Camera preview frame */}
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[18px] glass-panel-strong">
            {videoEnabled && canPublish ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover -scale-x-100"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 studio-mesh-lines bg-studio-deep/70">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-studio-raised text-[22px] font-medium text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_0_1px_rgba(237,241,247,0.1)]">
                  {getInitials(name || "Guest")}
                </div>
                <p className="text-[13px] text-studio-muted">
                  {canPublish ? "Camera is turned off" : "Joining webinar as listener"}
                </p>
              </div>
            )}

            {/* Room badge */}
            <div className="absolute left-3.5 top-3.5 inline-flex items-center gap-2 rounded-[8px] bg-studio-deep/75 px-2.5 py-1.5 backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
              <span className="font-mono text-[12px] text-studio-text">{room}</span>
            </div>

            {/* Bottom preview controls */}
            {canPublish && (
              <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !audioEnabled;
                    setAudioEnabled(next);
                    studioSound.play(next ? "unmute" : "mute");
                  }}
                  aria-label={audioEnabled ? "Mute microphone" : "Unmute microphone"}
                  className={cn(
                    "inline-flex h-11 w-11 items-center justify-center rounded-[11px] backdrop-blur-md cursor-pointer transition-colors",
                    audioEnabled
                      ? "bg-studio-deep/80 text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_0_1px_rgba(237,241,247,0.12)] hover:bg-studio-raised"
                      : "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.4)]"
                  )}
                >
                  {audioEnabled ? (
                    <Mic className="h-4.5 w-4.5" strokeWidth={1.7} />
                  ) : (
                    <MicOff className="h-4.5 w-4.5" strokeWidth={1.7} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !videoEnabled;
                    setVideoEnabled(next);
                    studioSound.play(next ? "cam-on" : "cam-off");
                  }}
                  aria-label={videoEnabled ? "Turn off camera" : "Turn on camera"}
                  className={cn(
                    "inline-flex h-11 w-11 items-center justify-center rounded-[11px] backdrop-blur-md cursor-pointer transition-colors",
                    videoEnabled
                      ? "bg-studio-deep/80 text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_0_1px_rgba(237,241,247,0.12)] hover:bg-studio-raised"
                      : "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.4)]"
                  )}
                >
                  {videoEnabled ? (
                    <Video className="h-4.5 w-4.5" strokeWidth={1.7} />
                  ) : (
                    <VideoOff className="h-4.5 w-4.5" strokeWidth={1.7} />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Join card */}
          <form
            onSubmit={handleSubmit}
            className="rounded-[18px] glass-panel p-6 sm:p-7"
          >
            <div className="flex items-center gap-2 font-mono text-[12px] text-studio-muted">
              {mode === "webinar" ? (
                <Radio className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
              ) : (
                <Users className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
              )}
              <span>
                {mode === "webinar" ? "Webinar mode" : "Meeting mode"} ·{" "}
                {initialRole === "host" ? "Host" : "Participant"}
              </span>
            </div>

            <h1 className="mt-2 text-[24px] font-medium tracking-[-0.02em] text-studio-text">
              Ready to join?
            </h1>
            <p className="mt-1.5 text-[14px] text-studio-secondary">
              Choose your display name and check your mic and camera before entering.
            </p>

            <div className="mt-6">
              <label
                htmlFor="display-name-input"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Display name
              </label>
              <input
                id="display-name-input"
                type="text"
                required
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                className="mt-2 h-11 w-full rounded-[10px] bg-studio-deep/75 px-3.5 text-[14px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <div className="mt-4">
              <label
                htmlFor="passcode-input"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Meeting passcode (if required)
              </label>
              <input
                id="passcode-input"
                type="password"
                maxLength={24}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter passcode"
                autoComplete="off"
                className="mt-1.5 h-10 w-full rounded-[10px] bg-studio-deep/75 px-3.5 font-mono text-[13.5px] text-studio-text placeholder:font-sans placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            {initialRole === "host" && (
              <div className="mt-5">
                <span className="block text-[13px] font-medium text-studio-secondary">
                  Room format
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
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
                          "h-10 rounded-[9px] text-[13px] font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-studio-raised text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                            : "bg-studio-deep/60 text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)] hover:text-studio-secondary"
                        )}
                      >
                        {item === "meeting" ? "Meeting" : "Webinar (100+)"}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mediaError && (
              <p className="mt-4 text-[12.5px] text-amber">{mediaError}</p>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-[10px] bg-danger-soft p-3 text-[12.5px] text-studio-text shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={1.7} />
                  <div>
                    <p className="text-studio-text">{error}</p>
                    {errorCode === "LIVEKIT_NOT_CONFIGURED" && (
                      <p className="mt-1.5 font-mono text-[11px] text-studio-secondary">
                        Copy .env.example to .env.local and add your free LiveKit Cloud keys.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={joining || !name.trim()}
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep transition-[background-color,transform,opacity] duration-150 hover:bg-white active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {joining ? "Connecting to room..." : "Join room"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
