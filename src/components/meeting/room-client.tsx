"use client";

import { useCallback, useEffect, useMemo, useRef, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ConnectionQuality,
  LocalParticipant,
  Participant,
  ParticipantEvent,
  RemoteParticipant,
  Room,
  RoomEvent,
  Track,
  TrackPublication,
  VideoPresets,
} from "livekit-client";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Download,
  Eye,
  EyeOff,
  Hand,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PenTool,
  PhoneOff,
  Pin,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Smile,
  Subtitles,
  SwitchCamera,
  Unlock,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserAvatar } from "@/components/user-avatar";
import { VoiceWave } from "@/components/meeting/voice-wave";
import { SignalStrength } from "@/components/meeting/signal-strength";
import { PreJoinLobby, type PreJoinPayload } from "@/components/meeting/prejoin-lobby";
import {
  WhiteboardOverlay,
  WHITEBOARD_COLORS,
  type BoardContributor,
  type BoardStroke,
} from "@/components/meeting/whiteboard-overlay";
import { RoomToolsDrawer } from "@/components/meeting/room-tools-drawer";
import {
  sanitizeChatFileAttachment,
  type BreakoutRoom,
  type ChatMessage,
  type DataPayload,
  type DrawerTab,
  type PollItem,
  type QaItem,
  type RoomRole,
  type SummaryData,
  type TranscriptEntry,
} from "@/components/meeting/room-types";
import {
  loadDevicePreferences,
  saveDevicePreferences,
  type DevicePreferences,
} from "@/components/device-check-studio";
import {
  RESOLUTION_MAP,
  VIDEO_OVERLAYS,
  VIRTUAL_BACKGROUNDS,
  getBackgroundCss,
  type VideoOverlayId,
  type VideoResolutionId,
  type VirtualBackgroundId,
} from "@/lib/video-effects";
import { resolveSpeechLang } from "@/lib/languages";
import { studioSound, type StudioSound } from "@/lib/sounds";
import { cn, formatDuration } from "@/lib/utils";

type MeetingPolicy = {
  title: string;
  screenShareLocked: boolean;
  muteOnEntry: boolean;
  allowFileSharing: boolean;
  allowPolls: boolean;
  hasPasscode: boolean;
  waitingRoom: boolean;
  locked: boolean;
};

type SessionInfo = {
  token: string;
  url: string;
  room: string;
  parentRoom: string;
  name: string;
  avatarUrl?: string | null;
  mode: "meeting" | "webinar";
  role: RoomRole;
  audioEnabled: boolean;
  videoEnabled: boolean;
  passcode?: string;
  waitingEntryId?: string;
  policy: MeetingPolicy | null;
};

type FloatingReaction = {
  id: string;
  sender: string;
  symbol: string;
};

const PAGE_SIZE = 16;
const REACTION_SYMBOLS = ["👏", "👍", "🔥", "❤️", "🎉", "😂"];
const AVATAR_SWATCHES = ["#171d29", "#134e4a", "#1e3a5f", "#4c1d3d", "#3f3f46"];

// Data-channel message kinds that only a host/co-host may broadcast.
const MODERATOR_ONLY_DATA_TYPES = new Set<DataPayload["type"]>([
  "lower_all_hands",
  "wb_clear",
  "host_transfer",
  "cohost_update",
  "mute_request",
  "unmute_request",
  "screen_lock",
  "kick_notice",
  "ban_notice",
  "end_meeting",
  "breakout_state",
]);

function participantRole(
  participant?: { metadata?: string } | null
): string | null {
  if (!participant?.metadata) return null;
  try {
    const meta = JSON.parse(participant.metadata) as { role?: unknown };
    return typeof meta.role === "string" ? meta.role : null;
  } catch {
    return null;
  }
}

function participantIsModerator(participant?: {
  metadata?: string;
} | null): boolean {
  const role = participantRole(participant);
  return role === "host" || role === "cohost";
}

function participantEmail(participant?: { metadata?: string } | null): string | null {
  if (!participant?.metadata) return null;
  try {
    const meta = JSON.parse(participant.metadata) as { email?: unknown };
    return typeof meta.email === "string" && meta.email.trim()
      ? meta.email.trim().toLowerCase()
      : null;
  } catch {
    return null;
  }
}

function whiteboardColorFor(identity: string): string {
  let hash = 0;
  for (let i = 0; i < identity.length; i += 1) {
    hash = (hash * 31 + identity.charCodeAt(i)) >>> 0;
  }
  return WHITEBOARD_COLORS[hash % WHITEBOARD_COLORS.length];
}

function getVideoPreset(res: VideoResolutionId) {
  if (res === "360p") return VideoPresets.h360;
  if (res === "1080p") return VideoPresets.h1080;
  return VideoPresets.h720;
}

function DockTip({
  label,
  shortcut,
  children,
}: {
  label: string;
  shortcut?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group/tip relative inline-flex shrink-0 items-center justify-center">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-[calc(100%+10px)] left-1/2 z-50 hidden -translate-x-1/2 translate-y-1.5 scale-95 items-center gap-1.5 whitespace-nowrap rounded-[8px] glass-panel-strong px-2.5 py-1 text-[11.5px] font-medium text-studio-text opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_0_0_1px_rgba(255,255,255,0.12)] transition-all duration-150 ease-out group-hover/tip:translate-y-0 group-hover/tip:scale-100 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:scale-100 group-focus-within/tip:opacity-100 sm:inline-flex"
      >
        <span>{label}</span>
        {shortcut && (
          <kbd className="rounded-[4px] bg-studio-deep/80 px-1 py-0.5 font-mono text-[9.5px] leading-none text-studio-secondary shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]">
            {shortcut}
          </kbd>
        )}
      </span>
    </div>
  );
}

function ParticipantVideoTile({
  participant,
  isLocal,
  isSpeaking,
  audioLevel = 0,
  connectionQuality,
  handRaised,
  displayNameOverride,
  avatarColor,
  avatarUrl,
  isCoHost,
  mirrorVideo,
  videoFilter,
  virtualBg,
  overlay = "none",
  pinned,
  compact = false,
  cameraHidden = false,
  onTogglePin,
  onToggleHideCamera,
}: {
  participant: Participant;
  isLocal: boolean;
  isSpeaking: boolean;
  audioLevel?: number;
  connectionQuality?: ConnectionQuality;
  handRaised: boolean;
  displayNameOverride?: string;
  avatarColor?: string;
  avatarUrl?: string | null;
  isCoHost?: boolean;
  mirrorVideo?: boolean;
  videoFilter?: "none" | "soft" | "mono";
  virtualBg?: VirtualBackgroundId;
  overlay?: VideoOverlayId;
  pinned?: boolean;
  compact?: boolean;
  cameraHidden?: boolean;
  onTogglePin?: () => void;
  onToggleHideCamera?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const camTrackRef = useRef<Track | null>(null);
  const micTrackRef = useRef<Track | null>(null);
  const [hasVideo, setHasVideo] = useState(false);

  const syncTracks = useCallback(() => {
    const camPub = participant.getTrackPublication(Track.Source.Camera);
    const camTrack = camPub?.track;
    const isCamActive = Boolean(camTrack && !camPub?.isMuted && !cameraHidden);
    setHasVideo(isCamActive);

    if (videoRef.current) {
      if (isCamActive && camTrack) {
        if (camTrackRef.current !== camTrack) {
          camTrackRef.current?.detach();
          camTrack.attach(videoRef.current);
          camTrackRef.current = camTrack;
        }
        videoRef.current.play().catch(() => {});
      } else {
        camTrackRef.current?.detach();
        camTrackRef.current = null;
        videoRef.current.srcObject = null;
      }
    }

    if (!isLocal && audioRef.current) {
      const micPub = participant.getTrackPublication(Track.Source.Microphone);
      const micTrack = micPub?.track;
      if (micTrack && !micPub?.isMuted) {
        if (micTrackRef.current !== micTrack) {
          micTrackRef.current?.detach();
          micTrack.attach(audioRef.current);
          micTrackRef.current = micTrack;
        }
        audioRef.current.play().catch(() => {});
      } else {
        micTrackRef.current?.detach();
        micTrackRef.current = null;
        audioRef.current.srcObject = null;
      }
    }
  }, [participant, isLocal, cameraHidden]);

  useEffect(() => {
    syncTracks();
    const handler = () => syncTracks();
    participant
      .on(ParticipantEvent.TrackSubscribed, handler)
      .on(ParticipantEvent.TrackUnsubscribed, handler)
      .on(ParticipantEvent.TrackMuted, handler)
      .on(ParticipantEvent.TrackUnmuted, handler)
      .on(ParticipantEvent.LocalTrackPublished, handler)
      .on(ParticipantEvent.LocalTrackUnpublished, handler);
    return () => {
      participant
        .off(ParticipantEvent.TrackSubscribed, handler)
        .off(ParticipantEvent.TrackUnsubscribed, handler)
        .off(ParticipantEvent.TrackMuted, handler)
        .off(ParticipantEvent.TrackUnmuted, handler)
        .off(ParticipantEvent.LocalTrackPublished, handler)
        .off(ParticipantEvent.LocalTrackUnpublished, handler);
      camTrackRef.current?.detach();
      camTrackRef.current = null;
      micTrackRef.current?.detach();
      micTrackRef.current = null;
    };
  }, [participant, syncTracks]);

  const micMuted = !participant.isMicrophoneEnabled;
  const label =
    displayNameOverride || participant.name || participant.identity || "Participant";
  const bgCss = virtualBg ? getBackgroundCss(virtualBg) : undefined;
  const isBlurBg = virtualBg === "blur-light" || virtualBg === "blur-strong";
  const accentGlow = avatarColor || "#2dd4bf";

  return (
    <div
      className={cn(
        "group relative aspect-video w-full overflow-hidden rounded-[20px] bg-gradient-to-b from-studio-surface/95 via-studio-deep/92 to-studio-deep transition-all duration-300",
        "shadow-[0_14px_34px_-14px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.09),inset_0_0_0_1px_rgba(255,255,255,0.05)]",
        isSpeaking &&
          "shadow-[0_0_0_1.5px_rgba(45,212,191,0.78),0_0_28px_-4px_rgba(45,212,191,0.34),0_16px_36px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)]",
        pinned &&
          "shadow-[0_0_0_1.5px_rgba(245,185,66,0.82),0_0_26px_-6px_rgba(245,185,66,0.3),0_16px_36px_-12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)]"
      )}
      style={bgCss ? { background: bgCss } : undefined}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={cn(
          "h-full w-full object-cover object-[center_35%] transition-[filter] duration-200",
          isLocal && mirrorVideo !== false && "-scale-x-100",
          videoFilter === "soft" && "brightness-[1.06] contrast-[0.96] saturate-[1.08]",
          videoFilter === "mono" && "grayscale contrast-[1.08]",
          !hasVideo && "hidden"
        )}
      />

      {/* Soft/Strong Background Blur Edge Mask for Participants */}
      {hasVideo && isBlurBg && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 transition-opacity",
            virtualBg === "blur-light"
              ? "backdrop-blur-[5px] [mask-image:radial-gradient(ellipse_55%_68%_at_50%_46%,transparent_54%,black_100%)]"
              : "backdrop-blur-[14px] [mask-image:radial-gradient(ellipse_48%_60%_at_50%_46%,transparent_48%,black_96%)]"
          )}
        />
      )}

      {/* Participant Studio Overlays */}
      {hasVideo && overlay === "vignette" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(0,0,0,0.62)_100%)]"
        />
      )}
      {hasVideo && overlay === "studio-frame" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-[10px] border border-white/20 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.28)]"
        />
      )}
      {hasVideo && overlay === "spotlight" && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(45,212,191,0.08)_0%,transparent_45%,rgba(0,0,0,0.58)_100%)]"
        />
      )}
      {hasVideo && overlay === "letterbox" && (
        <>
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[10%] bg-black/85" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[10%] bg-black/85" />
        </>
      )}

      {!isLocal && <audio ref={audioRef} autoPlay />}

      {!hasVideo && (
        <div
          className={cn(
            "relative flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden",
            compact && "pb-8"
          )}
        >
          {/* Soft unique ambient glow behind avatar (no grid lines) */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute left-1/2 top-1/2 h-[68%] w-[68%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-opacity duration-300",
              isSpeaking ? "opacity-55" : "opacity-28"
            )}
            style={{
              background: isSpeaking
                ? `radial-gradient(circle, rgba(45,212,191,0.58) 0%, ${accentGlow}40 48%, transparent 76%)`
                : `radial-gradient(circle, ${accentGlow}66 0%, transparent 72%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.045] to-transparent"
          />
          <div
            className={cn(
              "relative inline-flex shrink-0 items-center justify-center rounded-full p-[3px] transition-shadow duration-300",
              isSpeaking
                ? "shadow-[0_0_26px_rgba(45,212,191,0.4)]"
                : "shadow-[0_8px_24px_-6px_rgba(0,0,0,0.22)]"
            )}
          >
            <UserAvatar
              name={label}
              src={avatarUrl}
              color={avatarColor || "#171d29"}
              size={compact ? "md" : "lg"}
              speaking={isSpeaking}
            />
          </div>
          {cameraHidden && !isLocal && onToggleHideCamera && (
            <button
              type="button"
              onClick={onToggleHideCamera}
              className="relative glass-control inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
            >
              <Eye className="h-3 w-3" strokeWidth={1.7} />
              <span>Show camera</span>
            </button>
          )}
        </div>
      )}

      {(onTogglePin || (!isLocal && onToggleHideCamera)) && (
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              aria-label={pinned ? "Unpin participant" : "Pin participant"}
              title={pinned ? "Unpin" : "Pin"}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-studio-deep/75 backdrop-blur-md transition-opacity cursor-pointer sm:h-7 sm:w-7",
                pinned
                  ? "opacity-100 text-amber"
                  : "opacity-100 text-studio-secondary hover:text-studio-text sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              )}
            >
              <Pin className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
          {!isLocal && onToggleHideCamera && (
            <button
              type="button"
              onClick={onToggleHideCamera}
              aria-label={cameraHidden ? "Show camera" : "Hide camera"}
              title={cameraHidden ? "Show camera" : "Hide camera"}
              className={cn(
                "inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-studio-deep/75 backdrop-blur-md transition-opacity cursor-pointer sm:h-7 sm:w-7",
                cameraHidden
                  ? "opacity-100 text-signal"
                  : "opacity-100 text-studio-secondary hover:text-studio-text sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
              )}
            >
              {cameraHidden ? (
                <Eye className="h-3.5 w-3.5" strokeWidth={1.7} />
              ) : (
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
            </button>
          )}
        </div>
      )}

      {handRaised && (
        <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-[7px] bg-amber/20 px-2 py-1 text-[11px] font-medium text-amber backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]">
          <Hand className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Raised</span>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 via-black/15 to-transparent" />
      <div
        className={cn(
          "absolute flex items-center justify-between gap-2",
          compact ? "inset-x-2 bottom-2" : "inset-x-3 bottom-3"
        )}
      >
        <div
          className={cn(
            "inline-flex max-w-full items-center rounded-full bg-studio-deep/75 backdrop-blur-xl shadow-[0_6px_18px_rgba(0,0,0,0.38),inset_0_1px_0_rgba(255,255,255,0.12),inset_0_0_0_1px_rgba(255,255,255,0.06)]",
            compact ? "gap-1.5 px-2.5 py-1" : "gap-2 px-3 py-1.5"
          )}
        >
          {micMuted ? (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-danger" strokeWidth={1.8} />
          ) : isSpeaking ? (
            <VoiceWave active level={audioLevel} size="sm" />
          ) : (
            <Mic
              className="h-3.5 w-3.5 shrink-0 text-studio-secondary"
              strokeWidth={1.7}
            />
          )}
          <span
            className={cn(
              "truncate font-medium tracking-[-0.01em] text-studio-text",
              compact ? "text-[11px]" : "text-[12px]"
            )}
          >
            {label} {isLocal ? "(You)" : ""}
          </span>
          {isCoHost && (
            <span className="rounded-full bg-signal-dim px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wide text-signal">
              CO-HOST
            </span>
          )}
          {connectionQuality !== undefined &&
            connectionQuality !== ConnectionQuality.Unknown && (
              <SignalStrength
                quality={connectionQuality}
                size="sm"
                tooltipPlacement="top"
              />
            )}
        </div>
      </div>
    </div>
  );
}

function ScreenShareStage({
  publication,
  isLocal,
  presenterName,
  onStopSharing,
  onHide,
}: {
  publication: TrackPublication;
  isLocal: boolean;
  presenterName: string;
  onStopSharing?: () => void;
  onHide?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [previewLocal, setPreviewLocal] = useState(false);

  const shouldRenderVideo = !isLocal || previewLocal;

  useEffect(() => {
    const track = publication.track;
    const el = videoRef.current;
    if (!track || !el || !shouldRenderVideo) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [publication, shouldRenderVideo]);

  if (isLocal && !previewLocal) {
    return (
      <div className="relative flex h-full min-h-[260px] w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-[14px] studio-mesh-lines bg-studio-deep/85 p-6 text-center shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-signal-dim text-signal shadow-[0_0_40px_rgba(45,212,191,0.2)]">
          <MonitorUp className="h-8 w-8" strokeWidth={1.6} />
        </div>
        <div className="max-w-[380px] space-y-1.5">
          <p className="text-[17px] font-medium text-studio-text">
            You are sharing your screen
          </p>
          <p className="text-[13px] leading-[1.55] text-studio-secondary">
            Preview is paused while viewing this tab to prevent an infinite mirror effect. Everyone else sees your shared screen clearly.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewLocal(true)}
            className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3.5 text-[12.5px] font-medium text-studio-text cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.7} />
            Preview anyway
          </button>
          {onStopSharing && (
            <button
              type="button"
              onClick={onStopSharing}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-danger px-3.5 text-[12.5px] font-medium text-white hover:bg-[#d53c41] cursor-pointer"
            >
              Stop sharing
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-[14px] bg-studio-deep shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="h-full w-full object-contain"
      />
      <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-[7px] bg-studio-deep/80 px-2.5 py-1 text-[12px] font-medium text-studio-text backdrop-blur-md">
        <MonitorUp className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
        <span>{isLocal ? "Your shared screen" : `${presenterName} is sharing`}</span>
      </div>
      <div className="absolute right-3 top-3 flex items-center gap-1.5">
        {isLocal ? (
          <button
            type="button"
            onClick={() => setPreviewLocal(false)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-studio-deep/80 px-2.5 text-[12px] font-medium text-studio-secondary backdrop-blur-md hover:text-studio-text cursor-pointer"
          >
            <EyeOff className="h-3.5 w-3.5" strokeWidth={1.7} />
            Hide preview
          </button>
        ) : (
          onHide && (
            <button
              type="button"
              onClick={onHide}
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-studio-deep/80 px-2.5 text-[12px] font-medium text-studio-secondary backdrop-blur-md hover:text-studio-text cursor-pointer"
            >
              <EyeOff className="h-3.5 w-3.5" strokeWidth={1.7} />
              Hide screen
            </button>
          )
        )}
      </div>
    </div>
  );
}

export function MeetAtRoomClient({
  room,
  initialMode,
  initialRole,
  meetingTitle,
  hasPasscode = false,
  isEnded = false,
  isScheduledMeeting = false,
  initialPasscode = "",
  initialAvatarUrl = null,
}: {
  room: string;
  initialMode: "meeting" | "webinar";
  initialRole: "host" | "participant";
  meetingTitle?: string | null;
  hasPasscode?: boolean;
  isEnded?: boolean;
  isScheduledMeeting?: boolean;
  initialPasscode?: string;
  initialAvatarUrl?: string | null;
}) {
  const router = useRouter();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [joining, setJoining] = useState(false);
  const [waitingState, setWaitingState] = useState<{
    entryId: string;
    payload: PreJoinPayload;
    targetRoom: string;
    parentRoom?: string;
    waitingRoom: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  // Keep public URLs clean — never expose ?role=host or ?passcode in the address bar.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    let dirty = false;
    if (url.searchParams.has("passcode") || url.searchParams.has("pwd")) {
      url.searchParams.delete("passcode");
      url.searchParams.delete("pwd");
      dirty = true;
    }
    if (url.searchParams.has("role") && isScheduledMeeting) {
      url.searchParams.delete("role");
      if (url.searchParams.get("mode") === "meeting") {
        url.searchParams.delete("mode");
      }
      dirty = true;
    }
    if (dirty) {
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, [isScheduledMeeting]);

  const requestTokenAndJoin = useCallback(
    async (
      targetRoom: string,
      payload: PreJoinPayload,
      opts?: { waitingEntryId?: string; parentRoom?: string }
    ): Promise<"joined" | "waiting" | "error"> => {
      setJoining(true);
      setError(null);
      setErrorCode(null);

      try {
        const res = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            room: targetRoom,
            parentRoom: opts?.parentRoom,
            name: payload.name,
            passcode: payload.passcode,
            mode: payload.mode,
            role: payload.role,
            waitingEntryId: opts?.waitingEntryId,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.code === "WAITING_ROOM_REQUIRED") {
            const waitingRoom = opts?.parentRoom || targetRoom;
            const wRes = await fetch(`/api/meetings/${waitingRoom}/waiting`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: payload.name }),
            });
            const wData = await wRes.json().catch(() => ({}));
            if (wRes.ok && wData.entry?.id) {
              setWaitingState({
                entryId: wData.entry.id,
                payload,
                targetRoom,
                parentRoom: opts?.parentRoom,
                waitingRoom,
              });
              return "waiting";
            }
            const wError = wData.error || data.error || "Unable to request waiting-room admission.";
            setError(wError);
            setErrorCode(wData.code || data.code || null);
            return "error";
          }
          setError(data.error || "Unable to connect to the meeting.");
          setErrorCode(data.code || null);
          return "error";
        }

        setWaitingState(null);
        setSession({
          token: data.token,
          url: data.url,
          room: data.room,
          parentRoom: opts?.parentRoom || room,
          name: data.name,
          avatarUrl: initialAvatarUrl,
          mode: data.mode || payload.mode,
          role: data.role || payload.role,
          audioEnabled: data.meetingPolicy?.muteOnEntry
            ? false
            : payload.audioEnabled,
          videoEnabled: payload.videoEnabled,
          passcode: payload.passcode,
          waitingEntryId: opts?.waitingEntryId,
          policy: data.meetingPolicy ?? null,
        });
        return "joined";
      } catch {
        setError("Network error while requesting a meeting token.");
        return "error";
      } finally {
        setJoining(false);
      }
    },
    [room, initialAvatarUrl]
  );

  const handleJoin = useCallback(
    (payload: PreJoinPayload) => void requestTokenAndJoin(room, payload),
    [room, requestTokenAndJoin]
  );

  useEffect(() => {
    if (!waitingState) return;
    let admissionInFlight = false;
    const timer = window.setInterval(async () => {
      if (admissionInFlight) return;
      try {
        const res = await fetch(
          `/api/meetings/${waitingState.waitingRoom}/waiting?entryId=${encodeURIComponent(
            waitingState.entryId
          )}`
        );
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.entry?.status === "admitted") {
          admissionInFlight = true;
          window.clearInterval(timer);
          studioSound.play("join");
          const outcome = await requestTokenAndJoin(
            waitingState.targetRoom,
            waitingState.payload,
            {
              waitingEntryId: waitingState.entryId,
              parentRoom: waitingState.parentRoom,
            }
          );
          if (outcome === "error") {
            // Surface the token/network error on the pre-join lobby with a retry.
            setWaitingState(null);
          }
        } else if (data.entry?.status === "denied") {
          window.clearInterval(timer);
          setWaitingState(null);
          setError("The host declined your request to join.");
        }
      } catch {
        // Retry on next poll tick.
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [waitingState, requestTokenAndJoin]);

  const handleSwitchRoom = useCallback(
    (
      targetRoomSlug: string,
      media?: { audioEnabled: boolean; videoEnabled: boolean }
    ) => {
      if (!session) return;
      void requestTokenAndJoin(
        targetRoomSlug,
        {
          name: session.name,
          passcode: session.passcode,
          audioEnabled: media ? media.audioEnabled : session.audioEnabled,
          videoEnabled: media ? media.videoEnabled : session.videoEnabled,
          mode: "meeting",
          role: session.role === "host" ? "host" : "participant",
        },
        {
          parentRoom: session.parentRoom,
          waitingEntryId: session.waitingEntryId,
        }
      );
    },
    [requestTokenAndJoin, session]
  );

  const handleLeave = useCallback(() => {
    studioSound.play("leave");
    setSession(null);
    router.push("/");
  }, [router]);

  if (waitingState) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-studio-bg px-4 text-studio-text studio-dot-grid">
        <div className="w-full max-w-[420px] rounded-[18px] glass-panel-strong p-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-signal-dim text-signal">
            <Users className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <h1 className="mt-4 text-[22px] font-medium tracking-[-0.02em]">
            Waiting room
          </h1>
          <p className="mt-2 text-[14px] leading-[1.6] text-studio-secondary">
            Asking the host to admit{" "}
            <span className="text-studio-text">{waitingState.payload.name}</span> into{" "}
            <span className="font-mono text-signal">{waitingState.waitingRoom}</span>. You will enter automatically once approved.
          </p>
          <button
            type="button"
            onClick={() => setWaitingState(null)}
            className="glass-control mt-6 h-10 w-full rounded-[9px] text-[13px] font-medium cursor-pointer"
          >
            Cancel request
          </button>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <PreJoinLobby
        room={room}
        initialMode={initialMode}
        initialRole={initialRole}
        meetingTitle={meetingTitle}
        initialHasPasscode={hasPasscode}
        initialIsEnded={isEnded}
        initialPasscode={initialPasscode}
        initialAvatarUrl={initialAvatarUrl}
        joining={joining}
        error={error}
        errorCode={errorCode}
        onReopen={async () => {
          const res = await fetch(`/api/meetings/${encodeURIComponent(room)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endedAt: null }),
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            setError(data.error || "Could not reopen meeting.");
            throw new Error(data.error || "Could not reopen meeting.");
          }
          setError(null);
        }}
        onJoin={handleJoin}
      />
    );
  }

  return (
    <ActiveMeetingRoom
      key={`${session.room}-${session.token.slice(-12)}`}
      session={session}
      onSwitchRoom={handleSwitchRoom}
      onLeave={handleLeave}
    />
  );
}

function ActiveMeetingRoom({
  session,
  onSwitchRoom,
  onLeave,
}: {
  session: SessionInfo;
  onSwitchRoom: (
    targetRoomSlug: string,
    media?: { audioEnabled: boolean; videoEnabled: boolean }
  ) => void;
  onLeave: () => void;
}) {
  const roomRef = useRef<Room | null>(null);
  const localRecorderRef = useRef<MediaRecorder | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const leaveTimersRef = useRef<number[]>([]);
  const captionTimerRef = useRef<number | null>(null);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  const scheduleOnLeave = useCallback((ms: number) => {
    const timer = window.setTimeout(() => {
      leaveTimersRef.current = leaveTimersRef.current.filter((t) => t !== timer);
      onLeaveRef.current();
    }, ms);
    leaveTimersRef.current.push(timer);
  }, []);

  const [connectAttempt, setConnectAttempt] = useState(0);
  const [connected, setConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState("Connecting...");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [connectionQuality, setConnectionQuality] = useState<ConnectionQuality>(
    ConnectionQuality.Unknown
  );
  const [peerQualities, setPeerQualities] = useState<
    Record<string, ConnectionQuality>
  >({});
  const [participantsVersion, setParticipantsVersion] = useState(0);
  const [remoteActiveSpeakers, setRemoteActiveSpeakers] = useState<Set<string>>(
    new Set()
  );
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [localAudioLevel, setLocalAudioLevel] = useState(0);
  const [remoteAudioLevels, setRemoteAudioLevels] = useState<Record<string, number>>({});
  const localAnalyserActiveRef = useRef(false);
  const nameOverridesRef = useRef<Record<string, string>>({});
  const filmstripRef = useRef<HTMLDivElement | null>(null);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [hiddenCamIds, setHiddenCamIds] = useState<Set<string>>(new Set());
  const [screenShareHidden, setScreenShareHidden] = useState(false);
  const speakerAttributionRef = useRef<{
    localAt: number;
    localLevel: number;
    localName: string;
    micOn: boolean;
    remote: Map<string, { name: string; at: number; level: number }>;
  }>({
    localAt: 0,
    localLevel: 0,
    localName: session.name,
    micOn: session.audioEnabled,
    remote: new Map(),
  });

  const [micOn, setMicOn] = useState(session.audioEnabled);
  const [camOn, setCamOn] = useState(session.videoEnabled);
  const [screenOn, setScreenOn] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Set<string>>(new Set());

  const [coHostIds, setCoHostIds] = useState<Set<string>>(new Set());
  const [myRole, setMyRole] = useState<RoomRole>(session.role);
  const isModerator = myRole === "host" || myRole === "cohost";

  const [roomLocked, setRoomLocked] = useState(Boolean(session.policy?.locked));
  const [screenShareLocked, setScreenShareLocked] = useState(
    Boolean(session.policy?.screenShareLocked)
  );
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(
    Boolean(session.policy?.waitingRoom)
  );
  const [securityMenuOpen, setSecurityMenuOpen] = useState(false);
  const [recordMenuOpen, setRecordMenuOpen] = useState(false);

  const [drawer, setDrawer] = useState<DrawerTab | null>(null);
  const drawerRef = useRef<DrawerTab | null>(null);
  drawerRef.current = drawer;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [dmTargetId, setDmTargetId] = useState<string | null>(null);
  const [unreadChat, setUnreadChat] = useState(0);
  const [notes, setNotes] = useState("");
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showSoundboardPop, setShowSoundboardPop] = useState(false);

  // Whiteboard, Captions, Transcript, Polls, Q&A, Breakouts
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [strokes, setStrokes] = useState<BoardStroke[]>([]);
  const strokesRef = useRef<BoardStroke[]>([]);
  strokesRef.current = strokes;
  const [myWbColor, setMyWbColor] = useState<string | null>(null);
  const [wbPresence, setWbPresence] = useState<
    Record<
      string,
      { name: string; color: string; active: boolean; timestamp: number }
    >
  >({});

  const [waitingQueue, setWaitingQueue] = useState<
    Array<{ id: string; name: string; requestedAt: string }>
  >([]);
  const [bannedEntries, setBannedEntries] = useState<
    Array<{ identity?: string; email?: string; name: string; bannedAt: string }>
  >([]);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [transcriptLang, setTranscriptLang] = useState("auto");
  const [summaryLang, setSummaryLang] = useState("auto");
  const [transcriptStatus, setTranscriptStatus] = useState<string | null>(null);
  const [interimCaption, setInterimCaption] = useState<{
    speaker: string;
    text: string;
  } | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [activeCaption, setActiveCaption] = useState<{
    speaker: string;
    text: string;
  } | null>(null);

  const [polls, setPolls] = useState<PollItem[]>([]);
  const [qaItems, setQaItems] = useState<QaItem[]>([]);
  const [breakoutRooms, setBreakoutRooms] = useState<BreakoutRoom[]>([]);
  const [breakoutOpen, setBreakoutOpen] = useState(false);

  // Cloud + Local Recording
  const [cloudRecording, setCloudRecording] = useState(false);
  const [egressId, setEgressId] = useState<string | null>(null);
  const [localRecording, setLocalRecording] = useState(false);

  // Notices & Prompts
  const [toast, setToast] = useState<string | null>(null);
  const [unmutePromptFrom, setUnmutePromptFrom] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Identity, Devices & Personalization
  const [devPrefs, setDevPrefs] = useState<DevicePreferences>(loadDevicePreferences);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [activeCamId, setActiveCamId] = useState("");
  const [switchingCam, setSwitchingCam] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [localName, setLocalName] = useState(session.name);
  const [renameDraft, setRenameDraft] = useState(session.name);
  const [nameOverrides, setNameOverrides] = useState<Record<string, string>>({});
  const [avatarColors, setAvatarColors] = useState<Record<string, string>>({});
  const [avatarUrlOverrides, setAvatarUrlOverrides] = useState<Record<string, string>>({});
  const [overlayOverrides, setOverlayOverrides] = useState<Record<string, VideoOverlayId>>({});
  const [bgOverrides, setBgOverrides] = useState<Record<string, VirtualBackgroundId>>({});
  const [myAvatarColor, setMyAvatarColor] = useState("#134e4a");
  const [videoFilter, setVideoFilter] = useState<"none" | "soft" | "mono">("none");
  const [videoOverlay, setVideoOverlay] = useState<VideoOverlayId>("none");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveStep, setLeaveStep] = useState<"menu" | "transfer" | "end">("menu");
  const [transferTargetId, setTransferTargetId] = useState("");
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  const [page, setPage] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);

  const canPublish = session.mode === "meeting" || isModerator;
  const canPublishRef = useRef(canPublish);
  canPublishRef.current = canPublish;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  }, []);

  useEffect(() => {
    setDevPrefs(loadDevicePreferences());
    try {
      const savedColor = window.localStorage.getItem("meetat:avatar-color");
      if (savedColor) setMyAvatarColor(savedColor);
      const savedFilter = window.localStorage.getItem("meetat:video-filter");
      if (savedFilter === "none" || savedFilter === "soft" || savedFilter === "mono") {
        setVideoFilter(savedFilter);
      }
      const savedOverlay = window.localStorage.getItem("meetat:video-overlay") as VideoOverlayId | null;
      if (savedOverlay && ["none", "vignette", "studio-frame", "spotlight", "letterbox"].includes(savedOverlay)) {
        setVideoOverlay(savedOverlay);
      }
      const savedTxLang = window.localStorage.getItem("meetat:transcript-lang");
      if (savedTxLang) setTranscriptLang(savedTxLang);
      const savedSumLang = window.localStorage.getItem("meetat:summary-lang");
      if (savedSumLang) setSummaryLang(savedSumLang);
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const refreshCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setCameras(list.filter((d) => d.kind === "videoinput"));
    } catch {
      // Device enumeration can fail in restricted contexts.
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(pointer: coarse)");
    const update = () => setIsTouchDevice(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!connected) return;
    void refreshCameras();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    md.addEventListener("devicechange", refreshCameras);
    return () => md.removeEventListener("devicechange", refreshCameras);
  }, [connected, camOn, refreshCameras]);

  const publishDataPayload = useCallback(async (payload: DataPayload) => {
    const lkRoom = roomRef.current;
    if (!lkRoom || lkRoom.state !== "connected") return;
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    await lkRoom.localParticipant.publishData(encoded, { reliable: true });
  }, []);

  // CRITICAL FIX: Strict-Mode-safe LiveKit connection with decoupled media error handling
  useEffect(() => {
    let cancelled = false;
    const prefs = loadDevicePreferences();
    const preset = getVideoPreset(prefs.resolution);

    const lkRoom = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: preset.resolution,
        deviceId: prefs.videoDeviceId || undefined,
      },
      audioCaptureDefaults: {
        deviceId: prefs.audioDeviceId || undefined,
        echoCancellation: true,
        noiseSuppression: prefs.noiseCancellation,
        autoGainControl: true,
      },
      publishDefaults: {
        simulcast: true,
        dtx: true,
        red: true,
      },
    });
    roomRef.current = lkRoom;

    const bump = () => {
      if (!cancelled) setParticipantsVersion((v) => v + 1);
    };

    lkRoom
      .on(RoomEvent.Connected, () => {
        if (cancelled) return;
        setConnected(true);
        setConnectionError(null);
        setConnectionStatus("Connected");
        studioSound.play("join");
        const existingCoHosts = new Set<string>();
        lkRoom.remoteParticipants.forEach((p) => {
          if (participantRole(p) === "cohost") existingCoHosts.add(p.identity);
        });
        if (existingCoHosts.size > 0) setCoHostIds(existingCoHosts);
        if (participantRole(lkRoom.localParticipant)) {
          setMyRole(participantRole(lkRoom.localParticipant) as RoomRole);
        }
        bump();
      })
      .on(RoomEvent.Reconnecting, () => {
        if (!cancelled) setConnectionStatus("Reconnecting...");
      })
      .on(RoomEvent.Reconnected, () => {
        if (!cancelled) {
          setConnectionStatus("Connected");
          notify("Reconnected to meeting.");
        }
      })
      .on(RoomEvent.ConnectionQualityChanged, (quality: ConnectionQuality, p: Participant) => {
        if (cancelled) return;
        if (p instanceof LocalParticipant) {
          setConnectionQuality(quality);
        } else {
          setPeerQualities((prev) =>
            prev[p.identity] === quality ? prev : { ...prev, [p.identity]: quality }
          );
        }
      })
      .on(RoomEvent.Disconnected, () => {
        if (cancelled) return;
        setConnected(false);
        setConnectionStatus("Disconnected");
        setConnectionQuality(ConnectionQuality.Lost);
        setConnectionError(
          "Disconnected from the meeting. Check your connection and try again."
        );
      })
      .on(RoomEvent.ParticipantConnected, (p: RemoteParticipant) => {
        if (cancelled) return;
        if (participantRole(p) === "cohost") {
          setCoHostIds((prev) => {
            if (prev.has(p.identity)) return prev;
            const next = new Set(prev);
            next.add(p.identity);
            return next;
          });
        }
        bump();
        notify(`${p.name || "Someone"} joined the room.`);
        if (strokesRef.current.length > 0) {
          const snapshot = strokesRef.current.slice(-1500);
          const encoded = new TextEncoder().encode(
            JSON.stringify({ type: "wb_snapshot", strokes: snapshot } as DataPayload)
          );
          void lkRoom.localParticipant.publishData(encoded, { reliable: true });
        }
      })
      .on(RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => {
        if (cancelled) return;
        setPinnedId((prev) => (prev === p.identity ? null : prev));
        setDmTargetId((prev) => (prev === p.identity ? null : prev));
        setWbPresence((prev) =>
          prev[p.identity]
            ? {
                ...prev,
                [p.identity]: { ...prev[p.identity], active: false },
              }
            : prev
        );
        setRaisedHands((prev) => {
          if (!prev.has(p.identity)) return prev;
          const next = new Set(prev);
          next.delete(p.identity);
          return next;
        });
        bump();
      })
      .on(RoomEvent.TrackSubscribed, bump)
      .on(RoomEvent.TrackUnsubscribed, bump)
      .on(RoomEvent.LocalTrackPublished, (pub) => {
        bump();
        if (pub.source === Track.Source.ScreenShare) setScreenOn(true);
      })
      .on(RoomEvent.LocalTrackUnpublished, (pub) => {
        bump();
        if (pub.source === Track.Source.ScreenShare) setScreenOn(false);
      })
      .on(RoomEvent.TrackMuted, bump)
      .on(RoomEvent.TrackUnmuted, bump)
      .on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        if (!cancelled) {
          setRemoteActiveSpeakers(new Set(speakers.map((s) => s.identity)));
        }
      })
      .on(RoomEvent.DataReceived, (bytes: Uint8Array, sender?: RemoteParticipant) => {
        if (cancelled) return;
        try {
          const decoded = JSON.parse(new TextDecoder().decode(bytes)) as DataPayload;
          const myId = lkRoom.localParticipant.identity;
          const senderIsModerator = participantIsModerator(sender);
          const senderId = sender?.identity;
          const senderName = sender?.name || sender?.identity || "Participant";

          // Privileged control messages are only honoured when they come over
          // LiveKit from a participant whose signed token metadata is host/co-host.
          if (
            MODERATOR_ONLY_DATA_TYPES.has(decoded.type) &&
            !senderIsModerator
          ) {
            return;
          }

          switch (decoded.type) {
            case "chat": {
              if (decoded.targetId && decoded.targetId !== myId) return;
              const safeFile = sanitizeChatFileAttachment(decoded.file);
              const fileDiscarded = Boolean(decoded.file) && !safeFile;
              setMessages((prev) => [
                ...prev,
                {
                  id: typeof decoded.id === "string" ? decoded.id : crypto.randomUUID(),
                  sender: senderName,
                  senderId: senderId || decoded.senderId,
                  targetId: decoded.targetId,
                  targetName: decoded.targetName,
                  text: typeof decoded.text === "string" ? decoded.text : "",
                  timestamp: typeof decoded.timestamp === "number" ? decoded.timestamp : Date.now(),
                  file: safeFile,
                },
              ]);
              if (drawerRef.current !== "chat") setUnreadChat((c) => c + 1);
              studioSound.play(decoded.targetId ? "dm" : "message");
              if (decoded.targetId) {
                notify(`Private message from ${senderName}`);
              } else if (fileDiscarded) {
                notify(`${senderName} sent an attachment that was blocked for safety.`);
              }
              break;
            }
            case "hand": {
              const handId = senderId || decoded.identity;
              setRaisedHands((prev) => {
                const next = new Set(prev);
                if (decoded.raised) next.add(handId);
                else next.delete(handId);
                return next;
              });
              if (decoded.raised) {
                studioSound.play("hand");
                notify(`${senderName} raised their hand`);
              }
              break;
            }
            case "lower_all_hands":
              setRaisedHands(new Set());
              setHandRaised(false);
              notify("Host lowered all raised hands.");
              break;
            case "reaction":
              setReactions((prev) => [
                ...prev.slice(-8),
                { id: decoded.id, sender: senderName, symbol: decoded.symbol },
              ]);
              studioSound.play("reaction");
              window.setTimeout(() => {
                setReactions((prev) => prev.filter((r) => r.id !== decoded.id));
              }, 2600);
              break;
            case "wb_stroke":
              setStrokes((prev) => [...prev.slice(-1500), decoded.stroke]);
              break;
            case "wb_snapshot":
              setStrokes((prev) => {
                if (prev.length === 0) return decoded.strokes.slice(-1500);
                const existing = new Set(prev.map((s) => s.id));
                const extra = decoded.strokes.filter((s) => !existing.has(s.id));
                return [...extra, ...prev].slice(-1500);
              });
              break;
            case "wb_clear":
              setStrokes([]);
              break;
            case "wb_presence": {
              const presenceId = senderId || decoded.identity;
              setWbPresence((prev) => ({
                ...prev,
                [presenceId]: {
                  name: decoded.name,
                  color: decoded.color,
                  active: decoded.active,
                  timestamp: decoded.timestamp,
                },
              }));
              break;
            }
            case "host_transfer":
              if (senderId && decoded.fromId !== senderId) break;
              setCoHostIds((prev) => {
                if (!prev.has(decoded.toId)) return prev;
                const next = new Set(prev);
                next.delete(decoded.toId);
                return next;
              });
              if (decoded.toId === myId) {
                setMyRole("host");
                studioSound.play("cohost");
                notify(
                  `${decoded.fromName} transferred host controls to you. You are now the host.`
                );
              } else if (decoded.fromId === myId) {
                setMyRole("participant");
              }
              break;
            case "caption": {
              const timestamp =
                typeof decoded.timestamp === "number" ? decoded.timestamp : Date.now();
              const captionSpeaker =
                senderId && nameOverridesRef.current[senderId]
                  ? nameOverridesRef.current[senderId]
                  : senderName;
              setTranscript((prev) => [
                ...prev.slice(-400),
                { speaker: captionSpeaker, text: decoded.text, timestamp },
              ]);
              setActiveCaption({ speaker: captionSpeaker, text: decoded.text });
              if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
              captionTimerRef.current = window.setTimeout(() => {
                setActiveCaption(null);
                captionTimerRef.current = null;
              }, 7000);
              break;
            }
            case "rename": {
              const renameId = senderId || decoded.identity;
              const nextName = typeof decoded.newName === "string" ? decoded.newName.trim().slice(0, 64) : "";
              if (!nextName) break;
              setNameOverrides((prev) => ({ ...prev, [renameId]: nextName }));
              if (
                typeof decoded.avatarColor === "string" &&
                /^#[0-9a-f]{3,8}$/i.test(decoded.avatarColor)
              ) {
                setAvatarColors((prev) => ({ ...prev, [renameId]: decoded.avatarColor! }));
              }
              if (typeof decoded.avatarUrl === "string" && /^https:\/\//i.test(decoded.avatarUrl)) {
                setAvatarUrlOverrides((prev) => ({ ...prev, [renameId]: decoded.avatarUrl! }));
              }
              if (
                typeof decoded.overlay === "string" &&
                ["none", "vignette", "studio-frame", "spotlight", "letterbox"].includes(
                  decoded.overlay
                )
              ) {
                setOverlayOverrides((prev) => ({
                  ...prev,
                  [renameId]: decoded.overlay as VideoOverlayId,
                }));
              }
              if (
                typeof decoded.virtualBg === "string" &&
                VIRTUAL_BACKGROUNDS.some((bg) => bg.id === decoded.virtualBg)
              ) {
                setBgOverrides((prev) => ({
                  ...prev,
                  [renameId]: decoded.virtualBg as VirtualBackgroundId,
                }));
              }
              break;
            }
            case "poll_create":
              if (
                !decoded.poll ||
                typeof decoded.poll.question !== "string" ||
                !Array.isArray(decoded.poll.options)
              ) {
                break;
              }
              setPolls((prev) => [decoded.poll, ...prev]);
              studioSound.play("poll");
              notify(`New poll: ${decoded.poll.question}`);
              break;
            case "poll_vote": {
              const voterId = senderId || decoded.voterId;
              setPolls((prev) =>
                prev.map((poll) =>
                  poll.id !== decoded.pollId
                    ? poll
                    : {
                        ...poll,
                        options: poll.options.map((o) => {
                          const without = o.votes.filter((v) => v !== voterId);
                          return o.id === decoded.optionId
                            ? { ...o, votes: [...without, voterId] }
                            : { ...o, votes: without };
                        }),
                      }
                )
              );
              break;
            }
            case "poll_close":
              setPolls((prev) =>
                prev.map((poll) => (poll.id === decoded.pollId ? { ...poll, closed: true } : poll))
              );
              break;
            case "qa_create":
              if (!decoded.item || typeof decoded.item.text !== "string") break;
              setQaItems((prev) => [decoded.item, ...prev]);
              studioSound.play("qa");
              break;
            case "qa_upvote": {
              const voterId = senderId || decoded.voterId;
              setQaItems((prev) =>
                prev.map((q) =>
                  q.id !== decoded.id
                    ? q
                    : {
                        ...q,
                        upvotes: q.upvotes.includes(voterId)
                          ? q.upvotes.filter((v) => v !== voterId)
                          : [...q.upvotes, voterId],
                      }
                )
              );
              break;
            }
            case "qa_answer":
              setQaItems((prev) =>
                prev.map((q) => (q.id === decoded.id ? { ...q, answered: !q.answered } : q))
              );
              break;
            case "qa_delete":
              setQaItems((prev) => prev.filter((q) => q.id !== decoded.id));
              break;
            case "sound_fx":
              studioSound.play(decoded.sound);
              notify(`${senderName} played ${decoded.sound}`);
              break;
            case "cohost_update":
              setCoHostIds((prev) => {
                const next = new Set(prev);
                if (decoded.isCoHost) next.add(decoded.identity);
                else next.delete(decoded.identity);
                return next;
              });
              if (decoded.identity === myId) {
                setMyRole(decoded.isCoHost ? "cohost" : "participant");
                studioSound.play("cohost");
                notify(
                  decoded.isCoHost
                    ? "You were promoted to Co-Host."
                    : "Co-Host permissions were removed."
                );
              }
              break;
            case "mute_request":
              if (!decoded.targetId || decoded.targetId === myId) {
                void lkRoom.localParticipant.setMicrophoneEnabled(false);
                setMicOn(false);
                studioSound.play("mute");
                notify(`${senderName} muted your microphone.`);
              }
              break;
            case "unmute_request":
              if (!decoded.targetId || decoded.targetId === myId) {
                setUnmutePromptFrom(senderName);
                studioSound.play("notification");
              }
              break;
            case "screen_lock":
              setScreenShareLocked(decoded.locked);
              notify(
                decoded.locked
                  ? `${senderName} locked screen sharing.`
                  : `${senderName} unlocked screen sharing.`
              );
              break;
            case "kick_notice":
              if (decoded.targetId === myId) {
                notify(`${senderName} removed you from the meeting.`);
                scheduleOnLeave(700);
              }
              break;
            case "ban_notice":
              if (decoded.targetId === myId) {
                notify(`${senderName} banned you from this meeting.`);
                scheduleOnLeave(700);
              }
              break;
            case "end_meeting":
              notify(`${senderName} ended the meeting.`);
              scheduleOnLeave(900);
              break;
            case "breakout_state":
              if (!Array.isArray(decoded.rooms)) break;
              setBreakoutRooms(decoded.rooms);
              setBreakoutOpen(Boolean(decoded.open));
              if (decoded.announcement) {
                studioSound.play("breakout");
                notify(`Breakout broadcast: ${decoded.announcement}`);
              }
              break;
            case "notes_sync":
              if (typeof decoded.notes === "string") {
                setNotes(decoded.notes.slice(0, 20_000));
              }
              break;
          }
        } catch {
          // Ignore malformed data packets.
        }
      });

    const connectRoom = async () => {
      setConnectionError(null);
      setConnectionStatus("Connecting...");

      try {
        await lkRoom.connect(session.url.trim(), session.token.trim());
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/client initiated disconnect|abort/i.test(msg)) return;
        console.error("LiveKit connect error:", err);
        setConnectionError(
          `Could not connect to LiveKit (${msg || "check network or firewall"}).`
        );
        return;
      }

      if (cancelled) return;

      // Decouple camera/mic errors so missing hardware never fakes a server failure.
      // Publish sequentially only while still connected to avoid LiveKit track resolver races.
      if (canPublishRef.current && lkRoom.state === "connected") {
        if (session.audioEnabled) {
          try {
            await lkRoom.localParticipant.setMicrophoneEnabled(true);
          } catch {
            if (!cancelled) {
              setMicOn(false);
              notify("Microphone unavailable or denied — joined muted.");
            }
          }
        }
        if (!cancelled && lkRoom.state === "connected" && session.videoEnabled) {
          try {
            await lkRoom.localParticipant.setCameraEnabled(true);
            const active = lkRoom.getActiveDevice("videoinput");
            if (active) setActiveCamId(active);
          } catch {
            if (!cancelled) {
              setCamOn(false);
              notify("Camera unavailable or denied — joined without video.");
            }
          }
        }
      }
      bump();
    };

    // Defer connect by one tick so React 19 Strict Mode's immediate unmount cancels
    // before opening a WebSocket — eliminating "missing track resolver" & ghost peers.
    const connectTimer = window.setTimeout(() => {
      if (!cancelled) void connectRoom();
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(connectTimer);
      for (const timer of leaveTimersRef.current) window.clearTimeout(timer);
      leaveTimersRef.current = [];
      if (lkRoom.state !== "disconnected") {
        lkRoom.disconnect().catch(() => {});
      }
      roomRef.current = null;
    };
  }, [session, connectAttempt, notify, scheduleOnLeave]);

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  // Host/Co-host polls waiting room queue
  useEffect(() => {
    if (!isModerator || !connected) return;
    const poll = async () => {
      try {
        const res = await fetch(`/api/meetings/${session.parentRoom}/waiting`);
        if (res.ok) {
          const data = await res.json();
          setWaitingQueue(data.entries || []);
        }
      } catch {
        // Ignore transient poll errors.
      }
    };
    void poll();
    const timer = window.setInterval(poll, 4000);
    return () => window.clearInterval(timer);
  }, [isModerator, session.parentRoom, connected]);

  const prevWaitingCountRef = useRef(0);
  useEffect(() => {
    const prev = prevWaitingCountRef.current;
    const next = waitingQueue.length;
    prevWaitingCountRef.current = next;
    if (next > prev) {
      studioSound.play("notification");
      notify(
        `${next} guest${next === 1 ? "" : "s"} waiting in the lobby. Open People to admit or deny.`
      );
    }
  }, [waitingQueue.length, notify]);

  // Fast multilingual live captions / transcript via Web Speech API with interim streaming
  useEffect(() => {
    if (!captionsOn || typeof window === "undefined") {
      setInterimCaption(null);
      setTranscriptStatus(null);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      const msg = "Live transcription requires Chrome, Edge, or Safari.";
      setTranscriptStatus(msg);
      notify(msg);
      setCaptionsOn(false);
      return;
    }

    type SpeechResultLike = {
      isFinal: boolean;
      0?: { transcript?: string };
    };
    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      maxAlternatives: number;
      lang: string;
      onstart: (() => void) | null;
      onresult: (ev: {
        resultIndex: number;
        results: ArrayLike<SpeechResultLike>;
      }) => void;
      onend: (() => void) | null;
      onerror: ((ev: { error?: string }) => void) | null;
      start: () => void;
      stop: () => void;
    };

    const resolvedLang = resolveSpeechLang(transcriptLang);
    let stopped = false;
    let fatalError = false;
    let restartTimer: number | null = null;
    let restartDelay = 180;

    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = resolvedLang;

    rec.onstart = () => {
      if (stopped) return;
      restartDelay = 180;
      setTranscriptStatus(`Listening (${resolvedLang})`);
    };

    rec.onresult = (ev) => {
      if (stopped) return;
      const resolveSpeaker = (): { speaker: string; isLocalSpeaker: boolean } => {
        const attr = speakerAttributionRef.current;
        const now = Date.now();
        const LOOKBACK_MS = 2200;
        const localRecent = attr.micOn && now - attr.localAt <= LOOKBACK_MS;

        let bestRemote: { name: string; at: number; level: number } | null = null;
        for (const [id, entry] of attr.remote.entries()) {
          if (now - entry.at > LOOKBACK_MS) {
            attr.remote.delete(id);
            continue;
          }
          if (
            !bestRemote ||
            entry.at > bestRemote.at + 250 ||
            (Math.abs(entry.at - bestRemote.at) <= 250 && entry.level > bestRemote.level)
          ) {
            bestRemote = entry;
          }
        }

        if (bestRemote && !localRecent) {
          return { speaker: bestRemote.name, isLocalSpeaker: false };
        }
        if (bestRemote && localRecent) {
          // If a remote participant is noticeably louder or spoke more recently, credit them.
          if (bestRemote.level > attr.localLevel * 1.15 && bestRemote.at >= attr.localAt - 400) {
            return { speaker: bestRemote.name, isLocalSpeaker: false };
          }
        }
        return { speaker: attr.localName || localName, isLocalSpeaker: true };
      };

      let interimText = "";
      let lastResolved = { speaker: localName, isLocalSpeaker: true };
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const phrase = res?.[0]?.transcript?.trim();
        if (!phrase) continue;
        lastResolved = resolveSpeaker();
        if (res.isFinal) {
          const timestamp = Date.now();
          setTranscript((prev) => [
            ...prev.slice(-400),
            { speaker: lastResolved.speaker, text: phrase, timestamp },
          ]);
          setInterimCaption(null);
          setActiveCaption({ speaker: lastResolved.speaker, text: phrase });
          if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
          captionTimerRef.current = window.setTimeout(() => {
            setActiveCaption(null);
            captionTimerRef.current = null;
          }, 6000);
          // Only broadcast as our own caption when we are the speaker so remote
          // peers don't receive misattributed echo lines.
          if (lastResolved.isLocalSpeaker) {
            void publishDataPayload({
              type: "caption",
              sender: localName,
              text: phrase,
              timestamp,
            });
          }
        } else {
          interimText += (interimText ? " " : "") + phrase;
        }
      }
      if (interimText) {
        setInterimCaption({ speaker: lastResolved.speaker, text: interimText });
      }
    };

    rec.onerror = (ev) => {
      const code = ev?.error || "";
      if (code === "no-speech" || code === "aborted") return;
      if (code === "not-allowed" || code === "service-not-allowed") {
        fatalError = true;
        const msg = "Microphone/speech permission denied. Allow mic access to transcribe.";
        setTranscriptStatus(msg);
        notify(msg);
        setCaptionsOn(false);
        return;
      }
      if (code === "audio-capture") {
        fatalError = true;
        const msg = "No microphone detected for live transcription.";
        setTranscriptStatus(msg);
        notify(msg);
        setCaptionsOn(false);
        return;
      }
      if (code === "language-not-supported") {
        fatalError = true;
        const msg = `Speech language "${resolvedLang}" is not supported by this browser.`;
        setTranscriptStatus(msg);
        notify(msg);
        setCaptionsOn(false);
        return;
      }
      setTranscriptStatus("Reconnecting speech engine...");
    };

    rec.onend = () => {
      if (stopped || fatalError) return;
      // Backoff restart avoids InvalidStateError and hot CPU loops after silence.
      restartTimer = window.setTimeout(() => {
        if (stopped || fatalError) return;
        try {
          rec.start();
          restartDelay = Math.min(restartDelay * 1.4, 1500);
        } catch {
          // Ignore transient restart race.
        }
      }, restartDelay);
    };

    setTranscriptStatus(`Starting (${resolvedLang})...`);
    try {
      rec.start();
    } catch {
      setTranscriptStatus("Could not start speech recognition.");
    }

    return () => {
      stopped = true;
      if (restartTimer) window.clearTimeout(restartTimer);
      if (captionTimerRef.current) {
        window.clearTimeout(captionTimerRef.current);
        captionTimerRef.current = null;
      }
      setInterimCaption(null);
      try {
        rec.stop();
      } catch {
        // Ignore stop errors.
      }
    };
  }, [captionsOn, transcriptLang, publishDataPayload, localName, notify]);

  const toggleMic = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    const next = !micOn;
    try {
      await roomRef.current.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      setUnmutePromptFrom(null);
      studioSound.play(next ? "unmute" : "mute");
    } catch {
      notify("Could not access microphone.");
    }
  }, [canPublish, micOn, notify]);

  const toggleCam = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    const next = !camOn;
    try {
      await roomRef.current.localParticipant.setCameraEnabled(next);
      setCamOn(next);
      if (next) {
        const active = roomRef.current.getActiveDevice("videoinput");
        if (active) setActiveCamId(active);
        void refreshCameras();
      }
      studioSound.play(next ? "cam-on" : "cam-off");
    } catch {
      notify("Could not access camera.");
    }
  }, [canPublish, camOn, notify, refreshCameras]);

  const switchCamera = useCallback(
    async (deviceId?: string) => {
      const lkRoom = roomRef.current;
      if (!canPublish || !lkRoom || switchingCam) return;
      setSwitchingCam(true);
      try {
        let devices = cameras;
        if (devices.length < 2 && navigator.mediaDevices?.enumerateDevices) {
          const list = await navigator.mediaDevices.enumerateDevices();
          devices = list.filter((d) => d.kind === "videoinput");
          setCameras(devices);
        }
        if (devices.length === 0) {
          notify("No camera found on this device.");
          return;
        }
        const currentId =
          lkRoom.getActiveDevice("videoinput") || activeCamId || devPrefs.videoDeviceId;
        let target: MediaDeviceInfo | undefined;
        if (deviceId) {
          target = devices.find((d) => d.deviceId === deviceId);
        } else if (devices.length > 1) {
          const currentIdx = devices.findIndex((d) => d.deviceId === currentId);
          const nextIdx = currentIdx >= 0 ? (currentIdx + 1) % devices.length : 1;
          target = devices[nextIdx];
        }
        if (!target) {
          if (!deviceId) notify("No alternate camera detected on this device.");
          return;
        }
        const ok = await lkRoom.switchActiveDevice("videoinput", target.deviceId, true);
        if (!ok) throw new Error("Camera switch failed");
        setActiveCamId(target.deviceId);
        const nextPrefs = { ...devPrefs, videoDeviceId: target.deviceId };
        setDevPrefs(nextPrefs);
        saveDevicePreferences(nextPrefs);
        void refreshCameras();
        notify(
          camOn
            ? `Switched camera to ${target.label || "alternate camera"}.`
            : `Camera set to ${target.label || "alternate camera"} for next time.`
        );
      } catch {
        notify("Could not switch camera. Check camera permissions and try again.");
      } finally {
        setSwitchingCam(false);
      }
    },
    [
      canPublish,
      switchingCam,
      cameras,
      activeCamId,
      devPrefs,
      camOn,
      notify,
      refreshCameras,
    ]
  );

  const showCameraSwitch = canPublish && (cameras.length > 1 || isTouchDevice);

  const toggleScreen = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    if (screenShareLocked && !isModerator && !screenOn) {
      notify("Screen sharing is locked by the host.");
      return;
    }
    const next = !screenOn;
    try {
      await roomRef.current.localParticipant.setScreenShareEnabled(next, {
        audio: true,
      });
      setScreenOn(next);
      studioSound.play(next ? "share-on" : "share-off");
    } catch {
      // Cancelled screen picker.
    }
  }, [canPublish, screenShareLocked, isModerator, screenOn, notify]);

  const toggleHand = useCallback(async () => {
    const lkRoom = roomRef.current;
    if (!lkRoom) return;
    const next = !handRaised;
    setHandRaised(next);
    const id = lkRoom.localParticipant.identity;
    setRaisedHands((prev) => {
      const copy = new Set(prev);
      if (next) copy.add(id);
      else copy.delete(id);
      return copy;
    });
    studioSound.play("hand");
    await publishDataPayload({
      type: "hand",
      identity: id,
      raised: next,
      sender: localName,
    });
  }, [handRaised, publishDataPayload, localName]);

  const sendReaction = useCallback(
    async (symbol: string) => {
      const id = crypto.randomUUID();
      setShowReactionPicker(false);
      setReactions((prev) => [...prev.slice(-8), { id, sender: localName, symbol }]);
      studioSound.play("reaction");
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2600);
      await publishDataPayload({ type: "reaction", id, sender: localName, symbol });
    },
    [publishDataPayload, localName]
  );

  // Free Local Recording via browser MediaRecorder
  const toggleLocalRecording = useCallback(async () => {
    setRecordMenuOpen(false);
    const current = localRecorderRef.current;
    if (localRecording || current) {
      if (current && current.state !== "inactive") {
        try {
          current.stop();
        } catch {
          // Recorder already stopped; state is reset below.
        }
        studioSound.play("record-off");
        notify("Local recording saved to your computer.");
      }
      setLocalRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      recordedChunksRef.current = [];
      const mimeType =
        typeof MediaRecorder.isTypeSupported === "function" &&
        MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";
      const rec = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined
      );
      localStreamRef.current = stream;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (localStreamRef.current === stream) localStreamRef.current = null;
        if (localRecorderRef.current === rec) localRecorderRef.current = null;
        setLocalRecording(false);
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (chunks.length === 0) return;
        const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `meetat-${session.room}-${Date.now()}.webm`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      };
      const videoTrack = stream.getVideoTracks()[0];
      videoTrack?.addEventListener("ended", () => {
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {
            // Ignore stop race.
          }
        }
      });
      rec.start();
      localRecorderRef.current = rec;
      setLocalRecording(true);
      studioSound.play("record-on");
      notify("Local recording started — click Record again to save.");
    } catch {
      notify("Local recording cancelled.");
    }
  }, [localRecording, session.room, notify]);

  // Stop any active local capture when leaving/unmounting the room.
  useEffect(() => {
    return () => {
      const rec = localRecorderRef.current;
      if (rec) {
        rec.onstop = null;
        if (rec.state !== "inactive") {
          try {
            rec.stop();
          } catch {
            // Ignore stop race during teardown.
          }
        }
      }
      localRecorderRef.current = null;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      if (captionTimerRef.current) window.clearTimeout(captionTimerRef.current);
    };
  }, []);

  const toggleCloudRecording = useCallback(async () => {
    setRecordMenuOpen(false);
    const res = await fetch(`/api/meetings/${session.room}/recording`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: cloudRecording ? "stop" : "start", egressId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(data.error || "Could not toggle cloud recording.");
      return;
    }
    setCloudRecording(Boolean(data.recording));
    setEgressId(data.egressId || null);
    studioSound.play(data.recording ? "record-on" : "record-off");
    notify(
      data.recording
        ? "Cloud recording started (saving to Backblaze B2)."
        : data.finalizing
        ? "Recording stopped — finalizing upload in Backblaze B2."
        : "Cloud recording stopped."
    );
  }, [session.room, cloudRecording, egressId, notify]);

  const generateSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await fetch(`/api/meetings/${session.room}/summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: session.room,
          transcript,
          language: summaryLang,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "Could not generate AI summary.");
        return;
      }
      setSummary(data.summary);
      studioSound.play("notification");
      if (data.summary?.provider === "local-extractive") {
        notify("Summary ready (used instant local fallback).");
      } else if (typeof data.summary?.latencyMs === "number") {
        notify(`AI summary ready in ${(data.summary.latencyMs / 1000).toFixed(1)}s.`);
      }
    } catch {
      notify("Network error while generating AI summary.");
    } finally {
      setSummaryLoading(false);
    }
  }, [session.room, transcript, summaryLang, notify]);

  const applyPersonalization = async (e: FormEvent) => {
    e.preventDefault();
    const nextName = renameDraft.trim().slice(0, 64);
    if (!nextName) return;
    setLocalName(nextName);
    saveDevicePreferences(devPrefs);
    try {
      window.localStorage.setItem("meetat:display-name", nextName);
      window.localStorage.setItem("meetat:avatar-color", myAvatarColor);
      window.localStorage.setItem("meetat:video-filter", videoFilter);
      window.localStorage.setItem("meetat:video-overlay", videoOverlay);
    } catch {
      // Ignore storage errors.
    }
    const id = roomRef.current?.localParticipant.identity;
    if (id) {
      setNameOverrides((prev) => ({ ...prev, [id]: nextName }));
      setAvatarColors((prev) => ({ ...prev, [id]: myAvatarColor }));
      await publishDataPayload({
        type: "rename",
        identity: id,
        newName: nextName,
        avatarColor: myAvatarColor,
        avatarUrl: session.avatarUrl,
        overlay: videoOverlay,
        virtualBg: devPrefs.virtualBg,
      });
    }
    studioSound.play("click");
    setSettingsOpen(false);
    notify("Identity and preferences saved.");
  };

  // Host & Co-Host API helpers
  const callHostApi = useCallback(
    async (body: Record<string, unknown>) => {
      return fetch(`/api/meetings/${session.parentRoom}/host`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    [session.parentRoom]
  );

  const participants = useMemo(() => {
    const lkRoom = roomRef.current;
    if (!lkRoom) return [] as Participant[];
    void participantsVersion;
    const list: Participant[] = [lkRoom.localParticipant];
    lkRoom.remoteParticipants.forEach((p) => list.push(p));
    return list;
  }, [participantsVersion]);

  const avatarUrls = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of participants) {
      if (p.metadata) {
        try {
          const meta = JSON.parse(p.metadata) as { avatarUrl?: string };
          if (meta.avatarUrl && /^https:\/\//i.test(meta.avatarUrl)) {
            map[p.identity] = meta.avatarUrl;
          }
        } catch {
          // Ignore invalid metadata JSON.
        }
      }
      if (avatarUrlOverrides[p.identity]) {
        map[p.identity] = avatarUrlOverrides[p.identity];
      }
    }
    const localId = roomRef.current?.localParticipant.identity;
    if (localId && session.avatarUrl && !map[localId]) {
      map[localId] = session.avatarUrl;
    }
    return map;
  }, [participants, avatarUrlOverrides, session.avatarUrl]);

  // Zero-latency local voice detection via Web Audio AnalyserNode directly on
  // the local mic MediaStreamTrack, bypassing LiveKit SFU round-trip lag.
  const localMicTrack = connected && micOn
    ? roomRef.current?.localParticipant.getTrackPublication(
        Track.Source.Microphone
      )?.track?.mediaStreamTrack ?? null
    : null;
  const localMicTrackId = localMicTrack?.id ?? null;

  useEffect(() => {
    if (!connected || !micOn || !localMicTrack || localMicTrack.readyState !== "live") {
      localAnalyserActiveRef.current = false;
      setLocalSpeaking(false);
      setLocalAudioLevel(0);
      return;
    }
    const AudioCtx =
      typeof window !== "undefined"
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        : undefined;
    if (!AudioCtx) {
      localAnalyserActiveRef.current = false;
      return;
    }

    let cancelled = false;
    let ctx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let timer = 0;

    try {
      ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      const stream = new MediaStream([localMicTrack]);
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.25;
      source.connect(analyser);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const binHz = ctx.sampleRate / analyser.fftSize;
      // Isolate human speech band (300 Hz - 3400 Hz) and low rumble band (< 200 Hz).
      const rumbleEnd = Math.max(1, Math.floor(200 / binHz));
      const speechStart = Math.max(rumbleEnd + 1, Math.floor(300 / binHz));
      const speechEnd = Math.min(
        freqData.length - 1,
        Math.ceil(3400 / binHz)
      );

      let noiseFloor = 0.02;
      let lastVoiceAt = 0;
      let attackHits = 0;
      let currentlySpeaking = false;
      let smoothLevel = 0;
      let lastReportedLevel = 0;
      localAnalyserActiveRef.current = true;

      // 25ms interval gives snappy speech response while working in background tabs.
      timer = window.setInterval(() => {
        if (cancelled || !analyser) return;
        if (ctx && ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        analyser.getByteFrequencyData(freqData);

        let rumbleSum = 0;
        let rumbleCount = 0;
        for (let i = 1; i <= rumbleEnd && i < freqData.length; i++) {
          rumbleSum += freqData[i];
          rumbleCount++;
        }
        let speechSum = 0;
        let speechPeak = 0;
        let speechCount = 0;
        for (let i = speechStart; i <= speechEnd; i++) {
          const val = freqData[i];
          speechSum += val;
          if (val > speechPeak) speechPeak = val;
          speechCount++;
        }

        const rumbleEnergy = rumbleCount > 0 ? rumbleSum / rumbleCount / 255 : 0;
        const speechMean = speechCount > 0 ? speechSum / speechCount / 255 : 0;
        const speechNorm = speechPeak / 255;
        // Blend mean and peak in the speech band so clear voice stands out from flat hiss.
        const speechEnergy = speechMean * 0.55 + speechNorm * 0.45;
        // Reject wind/air/AC rumble dominated by sub-200 Hz energy.
        const isAirRumble = rumbleEnergy > speechEnergy * 1.45 && speechMean < 0.22;

        const now = performance.now();
        const openThreshold = Math.max(0.085, noiseFloor * 2.8);
        const closeThreshold = Math.max(0.052, noiseFloor * 1.9);

        // Adapt ambient noise floor slowly when not speaking so steady fans/air raise the floor.
        if (!currentlySpeaking && speechEnergy < openThreshold) {
          noiseFloor = Math.min(
            0.16,
            Math.max(0.014, noiseFloor * 0.96 + speechEnergy * 0.04)
          );
        }

        const activeThreshold = currentlySpeaking ? closeThreshold : openThreshold;
        const voiceFrame = !isAirRumble && speechEnergy >= activeThreshold;

        // Normalize wave amplitude against the adaptive noise floor.
        const rawLevel = voiceFrame
          ? Math.min(1, Math.max(0.14, (speechEnergy - noiseFloor) * 2.9))
          : 0;
        smoothLevel =
          rawLevel > smoothLevel
            ? rawLevel * 0.68 + smoothLevel * 0.32 // fast attack
            : rawLevel * 0.25 + smoothLevel * 0.75; // smooth decay

        if (voiceFrame) {
          attackHits = Math.min(10, attackHits + 1);
          lastVoiceAt = now;
          // Require 2 consecutive voice frames (~50ms) to eliminate brief air puffs/clicks.
          if (!currentlySpeaking && attackHits >= 2) {
            currentlySpeaking = true;
            setLocalSpeaking(true);
          }
          if (currentlySpeaking && Math.abs(smoothLevel - lastReportedLevel) >= 0.04) {
            lastReportedLevel = smoothLevel;
            setLocalAudioLevel(smoothLevel);
          }
        } else {
          attackHits = 0;
          if (currentlySpeaking && now - lastVoiceAt > 380) {
            currentlySpeaking = false;
            smoothLevel = 0;
            lastReportedLevel = 0;
            setLocalSpeaking(false);
            setLocalAudioLevel(0);
          } else if (currentlySpeaking && Math.abs(smoothLevel - lastReportedLevel) >= 0.04) {
            lastReportedLevel = smoothLevel;
            setLocalAudioLevel(smoothLevel);
          }
        }
      }, 25);
    } catch {
      localAnalyserActiveRef.current = false;
      setLocalSpeaking(false);
      setLocalAudioLevel(0);
    }

    return () => {
      cancelled = true;
      localAnalyserActiveRef.current = false;
      if (timer) window.clearInterval(timer);
      try {
        source?.disconnect();
      } catch {
        // Ignore disconnect errors on teardown.
      }
      if (ctx) {
        void ctx.close().catch(() => {});
      }
    };
  }, [connected, micOn, localMicTrack, localMicTrackId]);

  const localSpeakerId = connected
    ? roomRef.current?.localParticipant.identity ?? null
    : null;

  const activeSpeakers = useMemo(() => {
    const merged = new Set(remoteActiveSpeakers);
    if (localSpeakerId && (localAnalyserActiveRef.current || !micOn)) {
      if (localSpeaking && micOn) {
        merged.add(localSpeakerId);
      } else {
        merged.delete(localSpeakerId);
      }
    }
    return merged;
  }, [remoteActiveSpeakers, localSpeaking, micOn, localSpeakerId]);

  // Sample remote participant audio levels only while someone else is actively speaking.
  useEffect(() => {
    const lkRoom = roomRef.current;
    if (!connected || !lkRoom || remoteActiveSpeakers.size === 0) {
      setRemoteAudioLevels({});
      return;
    }
    const tick = () => {
      const next: Record<string, number> = {};
      for (const p of lkRoom.remoteParticipants.values()) {
        if (remoteActiveSpeakers.has(p.identity)) {
          next[p.identity] = Math.min(1, Math.max(0.14, p.audioLevel * 2.2));
        }
      }
      setRemoteAudioLevels(next);
    };
    tick();
    const id = window.setInterval(tick, 90);
    return () => window.clearInterval(id);
  }, [connected, remoteActiveSpeakers]);

  const audioLevels = useMemo(() => {
    const merged: Record<string, number> = { ...remoteAudioLevels };
    if (localSpeakerId) {
      merged[localSpeakerId] = micOn && localSpeaking ? localAudioLevel : 0;
    }
    return merged;
  }, [remoteAudioLevels, localSpeakerId, micOn, localSpeaking, localAudioLevel]);

  const screenShareInfo = useMemo(() => {
    void participantsVersion;
    for (const p of participants) {
      const pub = p.getTrackPublication(Track.Source.ScreenShare);
      if (pub?.track && !pub.isMuted) {
        const isLocalPresenter = p instanceof LocalParticipant;
        const presenterName = isLocalPresenter
          ? localName
          : nameOverrides[p.identity] || p.name || p.identity;
        return {
          publication: pub,
          presenterId: p.identity,
          presenterName,
          isLocal: isLocalPresenter,
        };
      }
    }
    return null;
  }, [participants, participantsVersion, localName, nameOverrides]);

  const screenPresenterId = screenShareInfo?.presenterId ?? null;

  useEffect(() => {
    nameOverridesRef.current = nameOverrides;
  }, [nameOverrides]);

  // Reset hidden flag automatically whenever a new presenter starts sharing.
  useEffect(() => {
    setScreenShareHidden(false);
  }, [screenPresenterId]);

  // Keep speaker attribution ref fresh for accurate multilingual transcript labels.
  useEffect(() => {
    const attr = speakerAttributionRef.current;
    attr.localName = localName;
    attr.micOn = micOn;
    const now = Date.now();
    if (micOn && localSpeaking) {
      attr.localAt = now;
      attr.localLevel = Math.max(attr.localLevel * 0.5, localAudioLevel, 0.1);
    }
    const lkRoom = roomRef.current;
    if (lkRoom) {
      for (const id of remoteActiveSpeakers) {
        const remoteParticipant = lkRoom.remoteParticipants.get(id);
        if (!remoteParticipant) continue;
        const rName =
          nameOverrides[id] || remoteParticipant.name || remoteParticipant.identity;
        const rLevel = remoteAudioLevels[id] ?? Math.min(1, remoteParticipant.audioLevel * 2.2);
        attr.remote.set(id, {
          name: rName,
          at: now,
          level: Math.max(rLevel, 0.1),
        });
      }
    }
  }, [localName, micOn, localSpeaking, localAudioLevel, remoteActiveSpeakers, remoteAudioLevels, nameOverrides]);

  const toggleHideCamera = useCallback((identity: string) => {
    setHiddenCamIds((prev) => {
      const next = new Set(prev);
      if (next.has(identity)) next.delete(identity);
      else next.add(identity);
      return next;
    });
  }, []);

  // Load banned list for host so they can review and unban right inside the room
  const refreshBannedEntries = useCallback(async () => {
    if (myRole !== "host") return;
    try {
      const res = await fetch(`/api/meetings/${encodeURIComponent(session.parentRoom)}`);
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.meeting?.bannedEntries)) {
        setBannedEntries(data.meeting.bannedEntries);
      }
    } catch {
      // Non-fatal refresh failure.
    }
  }, [myRole, session.parentRoom]);

  useEffect(() => {
    if (connected && myRole === "host") {
      void refreshBannedEntries();
    }
  }, [connected, myRole, refreshBannedEntries]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowReactionPicker(false);
        setShowSoundboardPop(false);
        setRecordMenuOpen(false);
        setSecurityMenuOpen(false);
        if (settingsOpen) setSettingsOpen(false);
        else if (leaveOpen) setLeaveOpen(false);
        else if (summary) setSummary(null);
        return;
      }
      if (e.repeat || settingsOpen || leaveOpen || summary) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable ||
        target?.closest('[role="dialog"]') ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "m") void toggleMic();
      else if (key === "v") void toggleCam();
      else if (key === "s") void toggleScreen();
      else if (key === "h") void toggleHand();
      else if (key === "c") {
        setDrawer((prev) => {
          const next = prev === "chat" ? null : "chat";
          if (next === "chat") setUnreadChat(0);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleMic, toggleCam, toggleScreen, toggleHand, settingsOpen, leaveOpen, summary]);

  const totalPages = Math.max(1, Math.ceil(participants.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedParticipants = participants.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE
  );

  const gridCols =
    pagedParticipants.length <= 1
      ? "grid-cols-1 max-w-[min(820px,calc((100dvh-13.5rem)*1.777))] mx-auto"
      : pagedParticipants.length <= 2
      ? "grid-cols-1 md:grid-cols-2 max-w-[min(1260px,calc((100dvh-13.5rem)*3.5))] mx-auto"
      : pagedParticipants.length <= 4
      ? "grid-cols-1 sm:grid-cols-2 max-w-[min(1120px,calc((100dvh-14.5rem)*1.777))] mx-auto"
      : pagedParticipants.length <= 9
      ? "grid-cols-2 lg:grid-cols-3 max-w-[1320px] mx-auto"
      : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4 max-w-[1440px] mx-auto";

  const pinnedParticipant = pinnedId
    ? participants.find((p) => p.identity === pinnedId) ?? null
    : null;

  const togglePin = (identity: string) =>
    setPinnedId((prev) => (prev === identity ? null : identity));

  const renderTile = (p: Participant, compact = false) => {
    const isLocal = p instanceof LocalParticipant;
    return (
      <ParticipantVideoTile
        key={p.identity}
        participant={p}
        isLocal={isLocal}
        isSpeaking={activeSpeakers.has(p.identity)}
        audioLevel={audioLevels[p.identity] ?? 0}
        connectionQuality={isLocal ? connectionQuality : peerQualities[p.identity]}
        handRaised={raisedHands.has(p.identity)}
        displayNameOverride={isLocal ? localName : nameOverrides[p.identity]}
        avatarColor={isLocal ? myAvatarColor : avatarColors[p.identity]}
        avatarUrl={avatarUrls[p.identity]}
        isCoHost={coHostIds.has(p.identity)}
        mirrorVideo={devPrefs.mirrorVideo}
        videoFilter={isLocal ? videoFilter : "none"}
        virtualBg={isLocal ? devPrefs.virtualBg : bgOverrides[p.identity] || "none"}
        overlay={isLocal ? videoOverlay : overlayOverrides[p.identity] || "none"}
        pinned={pinnedId === p.identity}
        compact={compact}
        cameraHidden={!isLocal && hiddenCamIds.has(p.identity)}
        onTogglePin={() => togglePin(p.identity)}
        onToggleHideCamera={!isLocal ? () => toggleHideCamera(p.identity) : undefined}
      />
    );
  };

  const localIdentity = roomRef.current?.localParticipant.identity ?? "local";
  const inBreakout = session.room !== session.parentRoom;

  const localWbColor = myWbColor || whiteboardColorFor(localIdentity);
  const localAuthor = useMemo(
    () => ({ id: localIdentity, name: localName, color: localWbColor }),
    [localIdentity, localName, localWbColor]
  );
  const wbContributors = useMemo<BoardContributor[]>(() => {
    const map = new Map<string, BoardContributor>();
    for (const s of strokes) {
      if (!s.authorId) continue;
      if (s.tool === "eraser") continue;
      const existing = map.get(s.authorId);
      if (existing) {
        existing.strokes += 1;
        existing.lastAt = Math.max(existing.lastAt, s.createdAt || 0);
        if (s.authorName) existing.name = s.authorName;
      } else {
        map.set(s.authorId, {
          id: s.authorId,
          name: s.authorName || "Guest",
          color: s.authorColor || s.color,
          strokes: 1,
          active: false,
          lastAt: s.createdAt || 0,
        });
      }
    }
    for (const [id, presence] of Object.entries(wbPresence)) {
      const existing = map.get(id);
      if (existing) {
        existing.active = presence.active;
        if (presence.name) existing.name = presence.name;
        if (presence.color) existing.color = presence.color;
      } else if (presence.active) {
        map.set(id, {
          id,
          name: presence.name || "Guest",
          color: presence.color,
          strokes: 0,
          active: true,
          lastAt: presence.timestamp,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Number(b.active) - Number(a.active) || b.lastAt - a.lastAt
    );
  }, [strokes, wbPresence]);

  const publishWbPresence = useCallback(
    (active: boolean, color: string) => {
      const id = roomRef.current?.localParticipant.identity;
      if (!id) return;
      const timestamp = Date.now();
      setWbPresence((prev) => ({
        ...prev,
        [id]: { name: localName, color, active, timestamp },
      }));
      void publishDataPayload({
        type: "wb_presence",
        identity: id,
        name: localName,
        color,
        active,
        timestamp,
      });
    },
    [localName, publishDataPayload]
  );

  const requestLeave = useCallback(() => {
    if (myRole !== "host") {
      onLeave();
      return;
    }
    setLeaveStep("menu");
    setTransferTargetId("");
    setLeaveOpen(true);
  }, [myRole, onLeave]);

  const otherParticipants = useMemo(
    () => participants.filter((p) => p.identity !== localIdentity),
    [participants, localIdentity]
  );
  const transferTarget = otherParticipants.find(
    (p) => p.identity === transferTargetId
  );
  const transferTargetName = transferTarget
    ? nameOverrides[transferTarget.identity] ||
      transferTarget.name ||
      transferTarget.identity
    : "";

  const confirmTransferHost = useCallback(async () => {
    if (!transferTarget) return;
    const targetName = transferTargetName || transferTarget.identity;
    let targetEmail: string | undefined;
    try {
      if (transferTarget.metadata) {
        const meta = JSON.parse(transferTarget.metadata) as { email?: string };
        if (meta.email) targetEmail = meta.email;
      }
    } catch {
      // Ignore invalid metadata.
    }
    const res = await callHostApi({
      action: "transfer_host",
      identity: transferTarget.identity,
      name: targetName,
      email: targetEmail,
    }).catch(() => null);
    if (!res || !res.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      notify(data.error || "Could not transfer host controls.");
      setLeaveStep("menu");
      return;
    }
    await publishDataPayload({
      type: "host_transfer",
      fromId: localIdentity,
      fromName: localName,
      toId: transferTarget.identity,
      toName: targetName,
    });
    setLeaveOpen(false);
    onLeave();
  }, [
    transferTarget,
    transferTargetName,
    callHostApi,
    publishDataPayload,
    localIdentity,
    localName,
    notify,
    onLeave,
  ]);

  const confirmEndMeeting = useCallback(async () => {
    const res = await callHostApi({ action: "end_meeting" }).catch(() => null);
    if (!res || !res.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      notify(data.error || "Could not end the meeting.");
      return;
    }
    await publishDataPayload({ type: "end_meeting", from: localName });
    setLeaveOpen(false);
    onLeave();
  }, [publishDataPayload, callHostApi, localName, notify, onLeave]);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-studio-deep text-studio-text studio-dot-grid">
      {/* Top Studio Header */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-hairline bg-studio-bg/90 px-3 backdrop-blur-xl sm:px-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark showWordmark={false} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  connected ? "bg-signal" : connectionError ? "bg-danger" : "bg-amber"
                )}
              />
              <span className="truncate font-mono text-[13px] font-medium">
                {session.policy?.title || session.room}
              </span>
              {inBreakout && (
                <span className="rounded bg-signal-dim px-1.5 py-0.5 font-mono text-[10px] text-signal">
                  Breakout
                </span>
              )}
            </div>
          </div>
          <span className="hidden md:inline font-mono text-[11.5px] tabular-nums text-studio-muted">
            {formatDuration(elapsed)} · {connectionStatus}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span
            title="Encrypted over WebRTC DTLS-SRTP + TLS"
            className="hidden lg:inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-studio-surface px-2.5 font-mono text-[11px] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]"
          >
            <Shield className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
            Encrypted
          </span>

          {isModerator && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSecurityMenuOpen((v) => !v)}
                className="glass-control inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-signal" />
                <span className="hidden sm:inline">Security</span>
              </button>
              {securityMenuOpen && (
                <div className="absolute right-0 top-10 z-40 w-[230px] rounded-[12px] glass-panel-strong p-2 space-y-1 text-[12.5px]">
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !roomLocked;
                      setRoomLocked(next);
                      await callHostApi({ action: "toggle_lock" });
                      notify(next ? "Room locked." : "Room unlocked.");
                    }}
                    className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 hover:bg-studio-raised cursor-pointer"
                  >
                    <span>Lock room</span>
                    {roomLocked ? <Lock className="h-3.5 w-3.5 text-danger" /> : <Unlock className="h-3.5 w-3.5 text-studio-muted" />}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !screenShareLocked;
                      setScreenShareLocked(next);
                      await callHostApi({ action: "toggle_screen_lock" });
                      await publishDataPayload({
                        type: "screen_lock",
                        locked: next,
                        from: localName,
                      });
                    }}
                    className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 hover:bg-studio-raised cursor-pointer"
                  >
                    <span>Lock screen share</span>
                    <span className="font-mono text-[10px] text-signal">
                      {screenShareLocked ? "ON" : "OFF"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !waitingRoomEnabled;
                      setWaitingRoomEnabled(next);
                      await callHostApi({ action: "toggle_lobby" });
                      notify(next ? "Waiting room enabled." : "Waiting room disabled.");
                    }}
                    className="flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 hover:bg-studio-raised cursor-pointer"
                  >
                    <span>Waiting room</span>
                    <span className="font-mono text-[10px] text-signal">
                      {waitingRoomEnabled ? "ON" : "OFF"}
                    </span>
                  </button>
                  {myRole === "host" && (
                    <>
                      <div className="my-1 border-t border-hairline" />
                      <button
                        type="button"
                        onClick={() => {
                          setSecurityMenuOpen(false);
                          setLeaveStep("end");
                          setLeaveOpen(true);
                        }}
                        className="flex w-full items-center justify-center rounded-[8px] bg-danger-soft py-2 font-medium text-danger cursor-pointer"
                      >
                        End meeting for all
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={async () => {
              const publicUrl = `${window.location.origin}/room/${session.parentRoom}${
                session.mode === "webinar" ? "?mode=webinar" : ""
              }`;
              await navigator.clipboard.writeText(publicUrl);
              studioSound.play("click");
              setCopied(true);
              notify(
                session.policy?.hasPasscode
                  ? "Public link copied (guests will be prompted for passcode)."
                  : "Public meeting link copied."
              );
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="glass-control inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-signal" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Invite"}</span>
          </button>

          <SoundToggle compact className="h-8 w-8" />

          <div className="inline-flex h-8 items-center rounded-[8px] bg-studio-deep/70 px-2.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
            <SignalStrength quality={connectionQuality} size="md" showLabel />
          </div>

          <button
            type="button"
            onClick={() => {
              setRenameDraft(localName);
              setSettingsOpen(true);
            }}
            aria-label="Personalize and device settings"
            className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowReactionPicker(false);
              setShowSoundboardPop(false);
              setRecordMenuOpen(false);
              setSecurityMenuOpen(false);
              setDrawer((prev) => (prev === "people" ? null : "people"));
            }}
            aria-label="Toggle participants panel"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 font-mono text-[12px] cursor-pointer",
              drawer === "people" ? "bg-signal-dim text-signal" : "glass-control"
            )}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>{participants.length}</span>
            {waitingQueue.length > 0 && (
              <span
                title={`${waitingQueue.length} guest${waitingQueue.length === 1 ? "" : "s"} waiting for admission`}
                className="rounded-full bg-amber px-1.5 text-[10px] font-medium text-studio-deep"
              >
                {waitingQueue.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Stage + Right Tools Drawer */}
      <div className="relative flex flex-1 overflow-hidden">
        <main className="relative flex flex-1 flex-col overflow-hidden p-3 sm:p-4">

          {unmutePromptFrom && (
            <div className="mb-3 mx-auto flex flex-wrap items-center gap-3 rounded-[12px] glass-panel-strong px-4 py-2.5 text-[13px] shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
              <span>
                <strong className="text-signal">{unmutePromptFrom}</strong> asked everyone to unmute.
              </span>
              <button
                type="button"
                onClick={() => void toggleMic()}
                className="rounded-[7px] bg-studio-text px-3 py-1 text-[12px] font-medium text-studio-deep cursor-pointer"
              >
                Unmute now
              </button>
              <button
                type="button"
                onClick={() => setUnmutePromptFrom(null)}
                className="text-studio-muted hover:text-studio-text text-[12px] cursor-pointer"
              >
                Stay muted
              </button>
            </div>
          )}

          {connectionError ? (
            <div className="m-auto max-w-[460px] rounded-[18px] glass-panel-strong p-6 text-center space-y-4">
              <h1 className="text-[19px] font-medium">Connection interrupted</h1>
              <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                {connectionError}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConnectAttempt((a) => a + 1)}
                  className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry connection
                </button>
                <button
                  type="button"
                  onClick={onLeave}
                  className="glass-control inline-flex h-10 items-center rounded-[9px] px-4 text-[13px] cursor-pointer"
                >
                  Return home
                </button>
              </div>
            </div>
          ) : whiteboardOpen ? (
            <div className="grid h-full gap-3 lg:grid-cols-[1fr_240px]">
              <WhiteboardOverlay
                strokes={strokes}
                localAuthor={localAuthor}
                contributors={wbContributors}
                canClear={isModerator}
                onStroke={(stroke) => {
                  setStrokes((prev) => [...prev.slice(-1500), stroke]);
                  void publishDataPayload({ type: "wb_stroke", stroke });
                }}
                onClear={() => {
                  setStrokes([]);
                  setWbPresence((prev) => {
                    const next: typeof prev = {};
                    for (const [id, presence] of Object.entries(prev)) {
                      next[id] = { ...presence, active: false };
                    }
                    return next;
                  });
                  void publishDataPayload({ type: "wb_clear" });
                }}
                onClose={() => {
                  if (whiteboardOpen) {
                    publishWbPresence(false, localWbColor);
                  }
                  setWhiteboardOpen(false);
                }}
                onColorChange={(color) => {
                  setMyWbColor(color);
                  publishWbPresence(false, color);
                }}
                onPresenceChange={(active) => publishWbPresence(active, localWbColor)}
              />
              <div className="hidden lg:flex flex-col gap-3 overflow-y-auto px-2 py-2 studio-scroll">
                {pagedParticipants.slice(0, 4).map((p) => renderTile(p, true))}
              </div>
            </div>
          ) : screenShareInfo && (!screenShareHidden || screenShareInfo.isLocal) ? (
            <div className="flex h-full min-h-0 flex-col gap-3 lg:flex-row">
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto studio-scroll lg:flex-row lg:overflow-hidden">
                <div className="h-[240px] shrink-0 sm:h-[320px] lg:h-auto lg:min-h-0 lg:flex-1">
                  <ScreenShareStage
                    publication={screenShareInfo.publication}
                    isLocal={screenShareInfo.isLocal}
                    presenterName={screenShareInfo.presenterName}
                    onStopSharing={screenShareInfo.isLocal ? () => void toggleScreen() : undefined}
                    onHide={!screenShareInfo.isLocal ? () => setScreenShareHidden(true) : undefined}
                  />
                </div>
                {pinnedParticipant && (
                  <div className="mx-auto w-full max-w-[420px] shrink-0 lg:mx-0 lg:w-[240px] lg:max-w-none xl:w-[300px]">
                    {renderTile(pinnedParticipant)}
                  </div>
                )}
              </div>
              <div className="relative flex shrink-0 lg:w-[228px]">
                {participants.length > 3 && (
                  <button
                    type="button"
                    aria-label="Scroll to previous participants"
                    onClick={() => {
                      const el = filmstripRef.current;
                      if (!el) return;
                      if (window.innerWidth >= 1024) {
                        el.scrollBy({ top: -220, behavior: "smooth" });
                      } else {
                        el.scrollBy({ left: -240, behavior: "smooth" });
                      }
                    }}
                    className="absolute left-1 top-1/2 z-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full glass-panel-strong text-studio-text shadow-[0_8px_22px_rgba(0,0,0,0.45)] hover:text-signal cursor-pointer lg:left-1/2 lg:top-1 lg:-translate-x-1/2 lg:translate-y-0"
                  >
                    <ChevronLeft className="h-4 w-4 lg:rotate-90" />
                  </button>
                )}
                <div
                  ref={filmstripRef}
                  className="flex w-full gap-3 overflow-x-auto px-2 py-2 studio-scroll lg:flex-col lg:overflow-y-auto lg:py-10"
                >
                  {participants.map((p) => (
                    <div key={p.identity} className="w-[214px] shrink-0 lg:w-full">
                      {renderTile(p, true)}
                    </div>
                  ))}
                </div>
                {participants.length > 3 && (
                  <button
                    type="button"
                    aria-label="Scroll to next participants"
                    onClick={() => {
                      const el = filmstripRef.current;
                      if (!el) return;
                      if (window.innerWidth >= 1024) {
                        el.scrollBy({ top: 220, behavior: "smooth" });
                      } else {
                        el.scrollBy({ left: 240, behavior: "smooth" });
                      }
                    }}
                    className="absolute right-1 top-1/2 z-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full glass-panel-strong text-studio-text shadow-[0_8px_22px_rgba(0,0,0,0.45)] hover:text-signal cursor-pointer lg:bottom-1 lg:left-1/2 lg:right-auto lg:top-auto lg:-translate-x-1/2 lg:translate-y-0"
                  >
                    <ChevronRight className="h-4 w-4 lg:rotate-90" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="relative flex h-full flex-col justify-center gap-3 overflow-y-auto studio-scroll">
              {screenShareInfo && !screenShareInfo.isLocal && screenShareHidden && (
                <div className="mx-auto flex items-center gap-2.5 rounded-full glass-panel-strong px-3.5 py-1.5 text-[12px] shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
                  <MonitorUp className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                  <span className="text-studio-secondary">
                    <span className="font-medium text-studio-text">
                      {screenShareInfo.presenterName}
                    </span>{" "}
                    is sharing their screen
                  </span>
                  <button
                    type="button"
                    onClick={() => setScreenShareHidden(false)}
                    className="inline-flex items-center gap-1 rounded-full bg-signal-dim px-2.5 py-0.5 font-medium text-signal hover:bg-signal/25 cursor-pointer"
                  >
                    <Eye className="h-3 w-3" strokeWidth={1.8} />
                    Show screen
                  </button>
                </div>
              )}

              {/* Floating slide arrows when there are multiple pages of participants */}
              {totalPages > 1 && (
                <>
                  <button
                    type="button"
                    disabled={safePage === 0}
                    aria-label="Previous participants page"
                    onClick={() => {
                      setSlideDir(-1);
                      setPage((p) => Math.max(0, p - 1));
                    }}
                    className="absolute left-1.5 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full glass-panel-strong text-studio-text shadow-[0_10px_28px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:scale-105 hover:text-signal disabled:pointer-events-none disabled:opacity-25 cursor-pointer sm:left-2.5 sm:h-11 sm:w-11"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    aria-label="Next participants page"
                    onClick={() => {
                      setSlideDir(1);
                      setPage((p) => Math.min(totalPages - 1, p + 1));
                    }}
                    className="absolute right-1.5 top-1/2 z-20 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full glass-panel-strong text-studio-text shadow-[0_10px_28px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:scale-105 hover:text-signal disabled:pointer-events-none disabled:opacity-25 cursor-pointer sm:right-2.5 sm:h-11 sm:w-11"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`page-${safePage}`}
                  initial={{ opacity: 0, x: slideDir * 28 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: slideDir * -28 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "grid w-full gap-3.5 p-2",
                    totalPages > 1 && "px-10 sm:px-14",
                    gridCols
                  )}
                >
                  {pagedParticipants.map((p) => renderTile(p))}
                </motion.div>
              </AnimatePresence>

              {totalPages > 1 && (
                <div className="mt-2 flex items-center justify-center gap-2">
                  {Array.from({ length: totalPages }).map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to participants page ${idx + 1}`}
                      onClick={() => {
                        setSlideDir(idx >= safePage ? 1 : -1);
                        setPage(idx);
                      }}
                      className={cn(
                        "h-2 rounded-full transition-all duration-200 cursor-pointer",
                        idx === safePage
                          ? "w-6 bg-signal shadow-[0_0_10px_rgba(45,212,191,0.55)]"
                          : "w-2 bg-studio-muted/45 hover:bg-studio-secondary"
                      )}
                    />
                  ))}
                  <span className="ml-1.5 font-mono text-[11px] tabular-nums text-studio-muted">
                    {safePage + 1} / {totalPages}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Captions Overlay (instant interim streaming + finalized line) */}
          {(interimCaption || activeCaption) && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 max-w-[680px] -translate-x-1/2 px-4">
              <div className="rounded-[10px] glass-panel-strong px-4 py-2 text-center text-[13px]">
                <span className="font-medium text-signal">
                  {(interimCaption ?? activeCaption)!.speaker}:{" "}
                </span>
                <span
                  className={
                    interimCaption
                      ? "italic text-studio-secondary"
                      : "text-studio-text"
                  }
                >
                  {(interimCaption ?? activeCaption)!.text}
                </span>
              </div>
            </div>
          )}

          {/* In-room Toast Notification */}
          {toast && (
            <div
              role="status"
              className="fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-[10px] glass-panel-strong px-4 py-2 text-[12.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
            >
              {toast}
            </div>
          )}

          {/* Floating Reactions */}
          <div className="pointer-events-none fixed bottom-24 left-5 z-30 flex flex-col gap-2">
            <AnimatePresence>
              {reactions.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 12, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -18, scale: 0.9 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex items-center gap-2 rounded-[10px] glass-panel px-3 py-1.5 text-[13px]"
                >
                  <span>{r.symbol}</span>
                  <span className="text-studio-secondary">{r.sender}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </main>

        {/* Full Tools Drawer */}
        {drawer && (
          <RoomToolsDrawer
            drawer={drawer}
            setDrawer={setDrawer}
            room={session.room}
            parentRoom={session.parentRoom}
            isModerator={isModerator}
            role={myRole}
            localIdentity={localIdentity}
            participants={participants}
            nameOverrides={nameOverrides}
            avatarUrls={avatarUrls}
            avatarColors={avatarColors}
            activeSpeakers={activeSpeakers}
            audioLevels={audioLevels}
            coHostIds={coHostIds}
            raisedHands={raisedHands}
            pinnedId={pinnedId}
            waitingQueue={waitingQueue}
            messages={messages}
            dmTargetId={dmTargetId}
            setDmTargetId={setDmTargetId}
            allowFileSharing={session.policy?.allowFileSharing ?? true}
            notes={notes}
            onNotesChange={(next) => {
              setNotes(next);
              void publishDataPayload({ type: "notes_sync", notes: next });
            }}
            onSendChat={async (text, file) => {
              const target = dmTargetId
                ? participants.find((p) => p.identity === dmTargetId)
                : null;
              const targetName = target
                ? nameOverrides[target.identity] || target.name || target.identity
                : null;
              const msg: ChatMessage = {
                id: crypto.randomUUID(),
                sender: localName,
                senderId: localIdentity,
                targetId: dmTargetId,
                targetName,
                text,
                timestamp: Date.now(),
                self: true,
                file,
              };
              setMessages((prev) => [...prev, msg]);
              studioSound.play("click");
              await publishDataPayload({
                type: "chat",
                id: msg.id,
                sender: msg.sender,
                senderId: msg.senderId,
                targetId: msg.targetId,
                targetName: msg.targetName,
                text: msg.text,
                timestamp: msg.timestamp,
                file,
              });
            }}
            onWaitingDecision={async (entryId, status) => {
              const res = await fetch(`/api/meetings/${session.parentRoom}/waiting`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ entryId, status }),
              });
              if (res.ok) {
                setWaitingQueue((prev) => prev.filter((e) => e.id !== entryId));
                studioSound.play("click");
              }
            }}
            onMuteOne={async (identity) => {
              await callHostApi({ action: "mute_one", identity });
              await publishDataPayload({ type: "mute_request", targetId: identity, from: localName });
            }}
            onMuteAll={async () => {
              await callHostApi({ action: "mute_all" });
              await publishDataPayload({ type: "mute_request", targetId: null, from: localName });
              notify("Muted all participants.");
            }}
            onRequestUnmute={async (identity) => {
              await publishDataPayload({
                type: "unmute_request",
                targetId: identity,
                from: localName,
              });
              notify("Unmute request sent.");
            }}
            onRequestUnmuteAll={async () => {
              await publishDataPayload({
                type: "unmute_request",
                targetId: null,
                from: localName,
              });
              notify("Asked all participants to unmute.");
            }}
            onLowerAllHands={async () => {
              setRaisedHands(new Set());
              setHandRaised(false);
              await publishDataPayload({ type: "lower_all_hands" });
            }}
            onKick={async (identity) => {
              if (!isModerator) return;
              await publishDataPayload({ type: "kick_notice", targetId: identity, from: localName });
              const res = await callHostApi({ action: "kick", identity }).catch(() => null);
              if (!res || !res.ok) {
                const data = res ? await res.json().catch(() => ({})) : {};
                notify(data.error || "Could not remove participant.");
                return;
              }
              notify("Participant removed from meeting.");
            }}
            onBan={async (identity, name) => {
              if (myRole !== "host") return;
              await publishDataPayload({ type: "ban_notice", targetId: identity, from: localName });
              const res = await callHostApi({ action: "ban", identity, name }).catch(() => null);
              if (res && res.ok) {
                const data = await res.json().catch(() => ({}));
                if (Array.isArray(data?.meeting?.bannedEntries)) {
                  setBannedEntries(data.meeting.bannedEntries);
                } else {
                  void refreshBannedEntries();
                }
                notify(`${name} has been banned from this meeting.`);
              } else {
                const data = res ? await res.json().catch(() => ({})) : {};
                notify(data.error || "Could not ban participant.");
              }
            }}
            bannedEntries={bannedEntries}
            onUnban={async (entry) => {
              if (myRole !== "host") return;
              const res = await callHostApi({
                action: "unban",
                email: entry.email,
                name: entry.name,
              }).catch(() => null);
              if (res && res.ok) {
                const data = await res.json().catch(() => ({}));
                if (Array.isArray(data?.meeting?.bannedEntries)) {
                  setBannedEntries(data.meeting.bannedEntries);
                } else {
                  setBannedEntries((prev) =>
                    prev.filter((b) =>
                      entry.email
                        ? b.email?.toLowerCase() !== entry.email.toLowerCase()
                        : b.name.toLowerCase() !== entry.name.toLowerCase()
                    )
                  );
                }
                notify(`${entry.name} has been unbanned.`);
              } else {
                const data = res ? await res.json().catch(() => ({})) : {};
                notify(data.error || "Could not unban participant.");
              }
            }}
            onPromoteSpeaker={async (identity) => {
              try {
                const res = await callHostApi({ action: "promote", identity });
                if (!res.ok) {
                  const data = await res.json().catch(() => ({}));
                  notify(data.error || "Could not promote participant.");
                  return;
                }
                notify("Participant promoted to speaker.");
              } catch {
                notify("Network error while promoting participant.");
              }
            }}
            onDemoteSpeaker={async (identity) => {
              try {
                const res = await callHostApi({ action: "demote", identity });
                if (!res.ok) {
                  const data = await res.json().catch(() => ({}));
                  notify(data.error || "Could not move participant to listener.");
                  return;
                }
                notify("Participant moved to listener.");
              } catch {
                notify("Network error while updating participant.");
              }
            }}
            onToggleCoHost={async (identity) => {
              const target = participants.find((p) => p.identity === identity);
              const email = participantEmail(target);
              if (!email) {
                notify("Only participants signed in with an email can be made co-host.");
                return;
              }
              const next = !coHostIds.has(identity);
              try {
                const res = await callHostApi({
                  action: next ? "add_cohost" : "remove_cohost",
                  email,
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                  notify(data.error || "Could not update co-host permissions.");
                  return;
                }
                setCoHostIds((prev) => {
                  const c = new Set(prev);
                  if (next) c.add(identity);
                  else c.delete(identity);
                  return c;
                });
                if (next) {
                  // Add to local meeting.coHostEmails server-side update; notify peers.
                  await publishDataPayload({
                    type: "cohost_update",
                    identity,
                    isCoHost: true,
                  });
                } else {
                  await publishDataPayload({
                    type: "cohost_update",
                    identity,
                    isCoHost: false,
                  });
                }
                studioSound.play("cohost");
                notify(
                  next
                    ? `${nameOverrides[identity] || target?.name || "Participant"} is now a co-host.`
                    : `${nameOverrides[identity] || target?.name || "Participant"} is no longer a co-host.`
                );
              } catch {
                notify("Network error while updating co-host permissions.");
              }
            }}
            onTogglePin={(identity) =>
              setPinnedId((prev) => (prev === identity ? null : identity))
            }
            transcript={transcript}
            interimCaption={interimCaption}
            transcriptLang={transcriptLang}
            onTranscriptLangChange={(lang) => {
              setTranscriptLang(lang);
              try {
                window.localStorage.setItem("meetat:transcript-lang", lang);
              } catch {}
            }}
            summaryLang={summaryLang}
            onSummaryLangChange={(lang) => {
              setSummaryLang(lang);
              try {
                window.localStorage.setItem("meetat:summary-lang", lang);
              } catch {}
            }}
            transcriptStatus={transcriptStatus}
            onClearTranscript={() => {
              setTranscript([]);
              setInterimCaption(null);
              setActiveCaption(null);
            }}
            captionsOn={captionsOn}
            onToggleCaptions={() => setCaptionsOn((v) => !v)}
            onGenerateSummary={generateSummary}
            summaryLoading={summaryLoading}
            polls={polls}
            onCreatePoll={async (question, options) => {
              const poll: PollItem = {
                id: crypto.randomUUID(),
                question,
                options: options.map((text, idx) => ({ id: `${idx}`, text, votes: [] })),
                createdBy: localName,
                closed: false,
                createdAt: Date.now(),
              };
              setPolls((prev) => [poll, ...prev]);
              studioSound.play("poll");
              await publishDataPayload({ type: "poll_create", poll });
            }}
            onVotePoll={async (pollId, optionId) => {
              setPolls((prev) =>
                prev.map((poll) =>
                  poll.id !== pollId
                    ? poll
                    : {
                        ...poll,
                        options: poll.options.map((o) => {
                          const without = o.votes.filter((v) => v !== localIdentity);
                          return o.id === optionId
                            ? { ...o, votes: [...without, localIdentity] }
                            : { ...o, votes: without };
                        }),
                      }
                )
              );
              await publishDataPayload({
                type: "poll_vote",
                pollId,
                optionId,
                voterId: localIdentity,
              });
            }}
            onClosePoll={async (pollId) => {
              setPolls((prev) =>
                prev.map((p) => (p.id === pollId ? { ...p, closed: true } : p))
              );
              await publishDataPayload({ type: "poll_close", pollId });
            }}
            qaItems={qaItems}
            onAskQuestion={async (text) => {
              const item: QaItem = {
                id: crypto.randomUUID(),
                sender: localName,
                text,
                upvotes: [],
                answered: false,
                createdAt: Date.now(),
              };
              setQaItems((prev) => [item, ...prev]);
              studioSound.play("qa");
              await publishDataPayload({ type: "qa_create", item });
            }}
            onUpvoteQa={async (id) => {
              setQaItems((prev) =>
                prev.map((q) =>
                  q.id !== id
                    ? q
                    : {
                        ...q,
                        upvotes: q.upvotes.includes(localIdentity)
                          ? q.upvotes.filter((v) => v !== localIdentity)
                          : [...q.upvotes, localIdentity],
                      }
                )
              );
              await publishDataPayload({ type: "qa_upvote", id, voterId: localIdentity });
            }}
            onAnswerQa={async (id) => {
              setQaItems((prev) =>
                prev.map((q) => (q.id === id ? { ...q, answered: !q.answered } : q))
              );
              await publishDataPayload({ type: "qa_answer", id });
            }}
            onDeleteQa={async (id) => {
              setQaItems((prev) => prev.filter((q) => q.id !== id));
              await publishDataPayload({ type: "qa_delete", id });
            }}
            breakoutRooms={breakoutRooms}
            breakoutOpen={breakoutOpen}
            inBreakout={inBreakout}
            onCreateBreakouts={async (count) => {
              const rooms: BreakoutRoom[] = Array.from({ length: count }).map((_, i) => ({
                id: i + 1,
                name: `Room ${i + 1}`,
                slug: `${session.parentRoom}-bo-${i + 1}`,
                members: [],
              }));
              participants.forEach((p, idx) => {
                rooms[idx % count].members.push(p.identity);
              });
              setBreakoutRooms(rooms);
              setBreakoutOpen(false);
              await publishDataPayload({ type: "breakout_state", rooms, open: false });
              notify(`Created ${count} breakout rooms.`);
            }}
            onToggleBreakoutOpen={async (open) => {
              setBreakoutOpen(open);
              await publishDataPayload({
                type: "breakout_state",
                rooms: breakoutRooms,
                open,
                announcement: open ? "Breakout rooms are now open!" : "Breakout rooms closing.",
              });
            }}
            onBroadcastBreakout={async (msg) => {
              await publishDataPayload({
                type: "breakout_state",
                rooms: breakoutRooms,
                open: breakoutOpen,
                announcement: msg,
              });
            }}
            onJoinBreakout={(slug) => onSwitchRoom(slug)}
            onLeaveBreakout={() => onSwitchRoom(session.parentRoom)}
            onPlaySoundFx={async (sound: StudioSound) => {
              studioSound.play(sound);
              await publishDataPayload({ type: "sound_fx", sound, sender: localName });
            }}
          />
        )}
      </div>

      {/* Redesigned Floating Acoustic Glass Control Dock */}
      <footer className="relative z-30 flex shrink-0 items-center justify-center px-2 pt-1.5 pb-safe sm:px-4 sm:pb-4">
        <div className="relative flex max-w-full items-center gap-1.5 overflow-x-auto studio-scroll rounded-2xl glass-panel-strong px-2.5 py-2 sm:gap-2 sm:overflow-visible sm:px-3.5 sm:py-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.14)]">
          {/* Media Controls Group */}
          {canPublish && (
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-studio-deep/55 p-1">
              <DockTip label={micOn ? "Mute" : "Unmute"} shortcut="M">
                <button
                  type="button"
                  onClick={() => void toggleMic()}
                  aria-label={micOn ? "Mute microphone" : "Unmute microphone"}
                  className={cn(
                    "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-all cursor-pointer",
                    micOn
                      ? "bg-studio-raised text-studio-text hover:bg-studio-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      : "bg-danger text-white shadow-[0_4px_14px_rgba(229,72,77,0.4)]"
                  )}
                >
                  {micOn ? <Mic className="h-[18px] w-[18px]" strokeWidth={1.8} /> : <MicOff className="h-[18px] w-[18px]" strokeWidth={1.8} />}
                </button>
              </DockTip>

              <DockTip label={camOn ? "Stop camera" : "Start camera"} shortcut="V">
                <button
                  type="button"
                  onClick={() => void toggleCam()}
                  aria-label={camOn ? "Turn off camera" : "Turn on camera"}
                  className={cn(
                    "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-all cursor-pointer",
                    camOn
                      ? "bg-studio-raised text-studio-text hover:bg-studio-surface shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      : "bg-danger text-white shadow-[0_4px_14px_rgba(229,72,77,0.4)]"
                  )}
                >
                  {camOn ? <Video className="h-[18px] w-[18px]" strokeWidth={1.8} /> : <VideoOff className="h-[18px] w-[18px]" strokeWidth={1.8} />}
                </button>
              </DockTip>

              {showCameraSwitch && (
                <DockTip label="Switch camera">
                  <button
                    type="button"
                    onClick={() => void switchCamera()}
                    disabled={switchingCam}
                    aria-label="Switch camera"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-secondary transition-colors hover:bg-studio-raised hover:text-studio-text disabled:opacity-60 cursor-pointer"
                  >
                    <SwitchCamera
                      className={cn("h-[18px] w-[18px]", switchingCam && "animate-pulse")}
                      strokeWidth={1.8}
                    />
                  </button>
                </DockTip>
              )}

              <DockTip label={screenOn ? "Stop sharing" : "Share screen"} shortcut="S">
                <button
                  type="button"
                  onClick={() => void toggleScreen()}
                  aria-label="Share screen"
                  className={cn(
                    "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-all cursor-pointer",
                    screenOn
                      ? "bg-signal text-studio-deep shadow-[0_4px_14px_rgba(45,212,191,0.35)]"
                      : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                  )}
                >
                  <MonitorUp className="h-[18px] w-[18px]" strokeWidth={1.8} />
                </button>
              </DockTip>
            </div>
          )}

          {/* Collaboration & FX Group */}
          <div className="flex shrink-0 items-center gap-1 rounded-xl bg-studio-deep/40 p-1">
            <DockTip label={handRaised ? "Lower hand" : "Raise hand"} shortcut="H">
              <button
                type="button"
                onClick={() => void toggleHand()}
                aria-label="Raise hand"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  handRaised
                    ? "bg-amber text-studio-deep"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <Hand className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Reactions">
              <button
                type="button"
                onClick={() => {
                  setShowSoundboardPop(false);
                  setRecordMenuOpen(false);
                  setShowReactionPicker((v) => !v);
                }}
                aria-label="Reactions"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  showReactionPicker
                    ? "bg-studio-raised text-signal"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <Smile className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Soundboard FX">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setRecordMenuOpen(false);
                  setShowSoundboardPop((v) => !v);
                }}
                aria-label="Soundboard"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  showSoundboardPop
                    ? "bg-signal-dim text-signal"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <Volume2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Whiteboard">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setShowSoundboardPop(false);
                  setRecordMenuOpen(false);
                  setWhiteboardOpen((v) => !v);
                }}
                aria-label="Whiteboard"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  whiteboardOpen
                    ? "bg-signal-dim text-signal"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <PenTool className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Captions & Transcript">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setShowSoundboardPop(false);
                  setRecordMenuOpen(false);
                  setDrawer((d) => (d === "transcript" ? null : "transcript"));
                }}
                aria-label="Captions and Transcript"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  captionsOn || drawer === "transcript"
                    ? "bg-signal-dim text-signal"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <Subtitles className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Polls, Q&A & Breakouts">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setShowSoundboardPop(false);
                  setRecordMenuOpen(false);
                  setDrawer((d) => (d === "polls" ? null : "polls"));
                }}
                aria-label="Polls Q&A and Breakouts"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  drawer === "polls" || drawer === "qa" || drawer === "breakout"
                    ? "bg-signal-dim text-signal"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <BarChart3 className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </DockTip>

            <DockTip label="Record meeting">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setShowSoundboardPop(false);
                  setRecordMenuOpen((v) => !v);
                }}
                aria-label="Recording options"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  cloudRecording || localRecording
                    ? "bg-danger/20 text-danger"
                    : "text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
                )}
              >
                <Circle
                  className={cn("h-4 w-4", (cloudRecording || localRecording) && "fill-current animate-pulse")}
                />
              </button>
            </DockTip>
          </div>

          {/* Right Panel & Leave Group */}
          <div className="flex shrink-0 items-center gap-1.5">
            <DockTip label="Chat & DMs" shortcut="C">
              <button
                type="button"
                onClick={() => {
                  setShowReactionPicker(false);
                  setShowSoundboardPop(false);
                  setRecordMenuOpen(false);
                  setDrawer((prev) => {
                    const next = prev === "chat" ? null : "chat";
                    if (next === "chat") setUnreadChat(0);
                    return next;
                  });
                }}
                aria-label="Chat"
                className={cn(
                  "relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] transition-colors cursor-pointer",
                  drawer === "chat"
                    ? "bg-signal-dim text-signal"
                    : "bg-studio-raised/80 text-studio-secondary hover:text-studio-text"
                )}
              >
                <MessageSquare className="h-[18px] w-[18px]" strokeWidth={1.75} />
                {unreadChat > 0 && (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-signal" />
                )}
              </button>
            </DockTip>

            <DockTip label={myRole === "host" ? "Leave or end meeting" : "Leave meeting"}>
              <button
                type="button"
                onClick={requestLeave}
                aria-label="Leave meeting"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-danger px-3.5 text-[13px] font-medium text-white shadow-[0_6px_20px_rgba(229,72,77,0.35)] hover:bg-[#d53c41] active:scale-[0.98] transition-all cursor-pointer sm:px-5"
              >
                <PhoneOff className="h-4 w-4" strokeWidth={1.9} />
                <span className="hidden sm:inline">Leave</span>
              </button>
            </DockTip>
          </div>
        </div>
      </footer>

      {/* Top-level dock popovers so they are never clipped by the scrollable dock on phones */}
      {(showReactionPicker || showSoundboardPop || recordMenuOpen) && (
        <>
          <button
            type="button"
            aria-label="Close open menu"
            onClick={() => {
              setShowReactionPicker(false);
              setShowSoundboardPop(false);
              setRecordMenuOpen(false);
            }}
            className="fixed inset-0 z-20 cursor-default bg-transparent"
          />
          <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-3 sm:bottom-24">
            {showReactionPicker && (
              <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl glass-panel-strong p-1.5 studio-scroll">
                {REACTION_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => void sendReaction(sym)}
                    aria-label={`Send reaction ${sym}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] text-[18px] hover:bg-studio-raised active:scale-95 cursor-pointer"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            )}
            {showSoundboardPop && (
              <div className="pointer-events-auto w-[236px] max-w-full rounded-2xl glass-panel-strong p-2">
                <p className="px-2 pb-1.5 font-mono text-[10px] uppercase tracking-wider text-studio-muted">
                  Soundboard
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[11.5px]">
                  {(
                    [
                      { sound: "applause", label: "Applause" },
                      { sound: "ding", label: "Bell Ding" },
                      { sound: "fanfare", label: "Celebrate" },
                      { sound: "notification", label: "Chime" },
                      { sound: "poll", label: "Poll Cue" },
                      { sound: "alert", label: "Attention" },
                    ] as const
                  ).map((fx) => (
                    <button
                      key={fx.sound}
                      type="button"
                      onClick={async () => {
                        setShowSoundboardPop(false);
                        studioSound.play(fx.sound);
                        await publishDataPayload({
                          type: "sound_fx",
                          sound: fx.sound,
                          sender: localName,
                        });
                      }}
                      className="glass-control h-9 rounded-[8px] px-2 font-medium cursor-pointer"
                    >
                      {fx.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {recordMenuOpen && (
              <div className="pointer-events-auto w-[230px] max-w-full space-y-1 rounded-xl glass-panel-strong p-1.5 text-[12.5px]">
                <button
                  type="button"
                  onClick={() => void toggleLocalRecording()}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 hover:bg-studio-raised cursor-pointer"
                >
                  <span>{localRecording ? "Stop local save" : "Record to device"}</span>
                  <Download className="h-3.5 w-3.5 text-signal" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleCloudRecording()}
                  className="flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 hover:bg-studio-raised cursor-pointer"
                >
                  <span>{cloudRecording ? "Stop B2 cloud" : "Record to B2 cloud"}</span>
                  <Circle className="h-3.5 w-3.5 text-danger" />
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* Host Leave Guard: transfer host or end meeting before leaving */}
      {leaveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-dialog-title"
            className="w-full max-w-[440px] space-y-4 rounded-[18px] glass-panel-strong p-5 sm:p-6 max-h-[90dvh] overflow-y-auto studio-scroll"
          >
            {leaveStep === "menu" && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[11px] text-amber">
                      You&apos;re the host
                    </p>
                    <h2 id="leave-dialog-title" className="mt-1 text-[18px] font-medium">
                      Before you leave
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLeaveOpen(false)}
                    aria-label="Close leave dialog"
                    className="glass-control inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                  A meeting can&apos;t continue without a host. Transfer host controls to
                  another participant, or end the meeting for everyone.
                </p>

                <div>
                  <label
                    htmlFor="transfer-host-select"
                    className="block text-[12.5px] font-medium text-studio-secondary"
                  >
                    Transfer host to
                  </label>
                  {otherParticipants.length === 0 ? (
                    <p className="mt-2 rounded-[9px] bg-studio-deep/70 px-3 py-2.5 text-[12.5px] text-studio-muted">
                      No other participants are in the room yet. You can end the meeting.
                    </p>
                  ) : (
                    <select
                      id="transfer-host-select"
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                    >
                      <option value="">Select a signed-in participant</option>
                      {otherParticipants.map((p) => {
                        const eligible = Boolean(participantEmail(p));
                        const display = nameOverrides[p.identity] || p.name || p.identity;
                        return (
                          <option
                            key={p.identity}
                            value={p.identity}
                            disabled={!eligible}
                          >
                            {display}
                            {eligible ? "" : " (guest — must sign in)"}
                          </option>
                        );
                      })}
                    </select>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!transferTarget}
                    onClick={() => setLeaveStep("transfer")}
                    className="h-10 w-full rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                  >
                    Transfer host &amp; leave
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeaveStep("end")}
                    className="h-10 w-full rounded-[9px] bg-danger-soft text-[13.5px] font-medium text-danger cursor-pointer"
                  >
                    End meeting for all
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeaveOpen(false)}
                    className="glass-control h-10 w-full rounded-[9px] text-[13.5px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}

            {leaveStep === "transfer" && (
              <>
                <div>
                  <p className="font-mono text-[11px] text-amber">Confirm host transfer</p>
                  <h2 id="leave-dialog-title" className="mt-1 text-[18px] font-medium">
                    Make {transferTargetName || "this participant"} the host?
                  </h2>
                </div>
                <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                  <span className="font-medium text-studio-text">{transferTargetName}</span>{" "}
                  will receive host controls immediately, and you will leave the meeting.
                  This cannot be undone after you leave.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLeaveStep("menu")}
                    className="glass-control h-10 rounded-[9px] px-4 text-[13.5px] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmTransferHost()}
                    className="inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-4 text-[13.5px] font-medium text-studio-deep cursor-pointer"
                  >
                    Confirm transfer &amp; leave
                  </button>
                </div>
              </>
            )}

            {leaveStep === "end" && (
              <>
                <div>
                  <p className="font-mono text-[11px] text-danger">End meeting</p>
                  <h2 id="leave-dialog-title" className="mt-1 text-[18px] font-medium">
                    End the meeting for everyone?
                  </h2>
                </div>
                <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                  All participants will be removed from the room and the meeting will close.
                  This cannot be undone.
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setLeaveStep("menu")}
                    className="glass-control h-10 rounded-[9px] px-4 text-[13.5px] cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={() => void confirmEndMeeting()}
                    className="inline-flex h-10 items-center justify-center rounded-[9px] bg-danger px-4 text-[13.5px] font-medium text-white hover:bg-[#d53c41] cursor-pointer"
                  >
                    End meeting for all
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Personalize & Audio/Video Settings Modal */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={applyPersonalization}
            className="w-full max-w-[460px] rounded-[18px] glass-panel-strong p-6 space-y-4 max-h-[90dvh] overflow-y-auto studio-scroll"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[11px] text-signal">Personalize &amp; AV</p>
                <h2 className="text-[18px] font-medium">Identity, camera &amp; theme</h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-studio-secondary">
                Display name
              </label>
              <input
                type="text"
                required
                maxLength={64}
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13.5px] shadow-[inset_0_0_0_1px_var(--line-subtle)]"
              />
            </div>

            <div>
              <span className="block text-[12.5px] font-medium text-studio-secondary">
                Avatar studio tone
              </span>
              <div className="mt-2 flex items-center gap-2.5">
                {AVATAR_SWATCHES.map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => setMyAvatarColor(sw)}
                    className={cn(
                      "h-8 w-8 rounded-full cursor-pointer",
                      myAvatarColor === sw && "ring-2 ring-signal ring-offset-2 ring-offset-studio-bg"
                    )}
                    style={{ backgroundColor: sw }}
                  />
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[12.5px] font-medium text-studio-secondary">
                HD Resolution
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(["360p", "720p", "1080p"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDevPrefs((p) => ({ ...p, resolution: r }))}
                    className={cn(
                      "h-9 rounded-[8px] font-mono text-[12px] cursor-pointer",
                      devPrefs.resolution === r
                        ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                        : "bg-studio-deep/70 text-studio-muted"
                    )}
                  >
                    {RESOLUTION_MAP[r].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="block text-[12.5px] font-medium text-studio-secondary">
                  Camera device
                </span>
                <button
                  type="button"
                  onClick={() => void refreshCameras()}
                  className="text-[11px] font-medium text-signal hover:underline cursor-pointer"
                >
                  Refresh list
                </button>
              </div>
              {cameras.length > 0 ? (
                <select
                  value={
                    cameras.some((c) => c.deviceId === (activeCamId || devPrefs.videoDeviceId))
                      ? activeCamId || devPrefs.videoDeviceId
                      : cameras[0]?.deviceId ?? ""
                  }
                  onChange={(e) => void switchCamera(e.target.value)}
                  aria-label="Select camera device"
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                >
                  {cameras.map((cam, idx) => (
                    <option key={cam.deviceId || idx} value={cam.deviceId}>
                      {cam.label || `Camera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 text-[12px] text-studio-muted">
                  Camera devices appear here after camera permission is granted.
                </p>
              )}
            </div>

            <div>
              <span className="block text-[12.5px] font-medium text-studio-secondary">
                Virtual background &amp; blur
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {VIRTUAL_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setDevPrefs((p) => ({ ...p, virtualBg: bg.id }))}
                    className={cn(
                      "rounded-[8px] p-1.5 text-[10.5px] cursor-pointer",
                      devPrefs.virtualBg === bg.id
                        ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                        : "bg-studio-deep/70 text-studio-muted"
                    )}
                  >
                    <span
                      className="block h-5 rounded-[4px] border border-hairline mb-1"
                      style={{ background: bg.cssPreview }}
                    />
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[12.5px] font-medium text-studio-secondary">
                Studio overlay frame (visible to everyone)
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {VIDEO_OVERLAYS.map((ov) => (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() => setVideoOverlay(ov.id)}
                    className={cn(
                      "h-8 rounded-[8px] text-[11px] font-medium cursor-pointer",
                      videoOverlay === ov.id
                        ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                        : "bg-studio-deep/70 text-studio-muted"
                    )}
                  >
                    {ov.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[12.5px] font-medium text-studio-secondary">
                Camera look
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(["none", "soft", "mono"] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setVideoFilter(preset)}
                    className={cn(
                      "h-9 rounded-[8px] text-[12px] capitalize cursor-pointer",
                      videoFilter === preset
                        ? "bg-signal-dim text-signal"
                        : "bg-studio-deep/70 text-studio-muted"
                    )}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 text-[13px] text-studio-secondary">
              <label className="flex items-center justify-between cursor-pointer">
                <span>Mirror camera preview</span>
                <input
                  type="checkbox"
                  checked={devPrefs.mirrorVideo}
                  onChange={(e) =>
                    setDevPrefs((p) => ({ ...p, mirrorVideo: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#2dd4bf]"
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>Noise cancellation</span>
                <input
                  type="checkbox"
                  checked={devPrefs.noiseCancellation}
                  onChange={(e) =>
                    setDevPrefs((p) => ({ ...p, noiseCancellation: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#2dd4bf]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between border-t border-hairline pt-3">
              <span className="text-[13px] text-studio-secondary">Theme</span>
              <ThemeToggle showLabel />
            </div>

            <button
              type="submit"
              className="h-10 w-full rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep cursor-pointer"
            >
              Save &amp; apply
            </button>
          </form>
        </div>
      )}

      {/* AI Summary Modal */}
      {summary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[540px] rounded-[16px] glass-panel-strong p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[11px] text-signal">
                  AI Summary · {summary.provider} (saved to Dashboard)
                </p>
                <h2 className="text-[18px] font-medium">Meeting notes</h2>
              </div>
              <button
                type="button"
                onClick={() => setSummary(null)}
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[14px] text-studio-secondary">{summary.overview}</p>
            <div>
              <h3 className="text-[12.5px] font-medium">Highlights</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-studio-secondary">
                {summary.highlights.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[12.5px] font-medium">Action items</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-studio-secondary">
                {summary.actionItems.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
