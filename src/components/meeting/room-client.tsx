"use client";

import { useCallback, useEffect, useMemo, useRef, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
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
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  FileText,
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PenTool,
  PhoneOff,
  Pin,
  Send,
  SlidersHorizontal,
  Smile,
  Subtitles,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { PreJoinLobby, type PreJoinPayload } from "@/components/meeting/prejoin-lobby";
import {
  WhiteboardOverlay,
  type BoardStroke,
} from "@/components/meeting/whiteboard-overlay";
import { studioSound } from "@/lib/sounds";
import { cn, formatDuration, getInitials } from "@/lib/utils";

type SessionInfo = {
  token: string;
  url: string;
  room: string;
  name: string;
  mode: "meeting" | "webinar";
  role: "host" | "participant";
  audioEnabled: boolean;
  videoEnabled: boolean;
};

type ChatMessage = {
  id: string;
  sender: string;
  text: string;
  timestamp: number;
  self?: boolean;
};

type FloatingReaction = {
  id: string;
  sender: string;
  symbol: string;
};

type DataPayload =
  | { type: "chat"; id: string; sender: string; text: string; timestamp: number }
  | { type: "hand"; identity: string; raised: boolean; sender: string }
  | { type: "reaction"; id: string; sender: string; symbol: string }
  | { type: "wb_stroke"; stroke: BoardStroke }
  | { type: "wb_snapshot"; strokes: BoardStroke[] }
  | { type: "wb_clear" }
  | { type: "caption"; sender: string; text: string; timestamp: number }
  | { type: "rename"; identity: string; newName: string; avatarColor?: string };

type SummaryData = {
  overview: string;
  highlights: string[];
  actionItems: string[];
  provider: string;
};

const PAGE_SIZE = 16;
const REACTION_SYMBOLS = ["👏", "👍", "🔥", "❤️", "🎉"];
const AVATAR_SWATCHES = ["#171d29", "#134e4a", "#1e3a5f", "#4c1d3d", "#3f3f46"];

function ParticipantVideoTile({
  participant,
  isLocal,
  isSpeaking,
  handRaised,
  displayNameOverride,
  avatarColor,
  mirrorVideo,
  videoFilter,
  pinned,
  onTogglePin,
}: {
  participant: Participant;
  isLocal: boolean;
  isSpeaking: boolean;
  handRaised: boolean;
  displayNameOverride?: string;
  avatarColor?: string;
  mirrorVideo?: boolean;
  videoFilter?: "none" | "soft" | "mono";
  pinned?: boolean;
  onTogglePin?: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasVideo, setHasVideo] = useState(false);

  const syncTracks = useCallback(() => {
    const camPub = participant.getTrackPublication(Track.Source.Camera);
    const camTrack = camPub?.track;
    const isCamActive = Boolean(camTrack && !camPub?.isMuted);
    setHasVideo(isCamActive);

    if (videoRef.current) {
      if (isCamActive && camTrack) {
        camTrack.attach(videoRef.current);
      } else {
        videoRef.current.srcObject = null;
      }
    }

    if (!isLocal && audioRef.current) {
      const micPub = participant.getTrackPublication(Track.Source.Microphone);
      const micTrack = micPub?.track;
      if (micTrack && !micPub?.isMuted) {
        micTrack.attach(audioRef.current);
      } else {
        audioRef.current.srcObject = null;
      }
    }
  }, [participant, isLocal]);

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
    };
  }, [participant, syncTracks]);

  const micMuted = !participant.isMicrophoneEnabled;
  const label = displayNameOverride || participant.name || participant.identity || "Participant";

  return (
    <div
      className={cn(
        "group relative aspect-[16/10] w-full overflow-hidden rounded-[12px] glass-tile transition-shadow duration-200",
        isSpeaking &&
          "shadow-[0_0_0_2px_rgba(45,212,191,0.8),inset_0_1px_0_rgba(255,255,255,0.14)]",
        pinned &&
          "shadow-[0_0_0_2px_rgba(245,185,66,0.75),inset_0_1px_0_rgba(255,255,255,0.14)]"
      )}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal}
        className={cn(
          "h-full w-full object-cover",
          isLocal && mirrorVideo !== false && "-scale-x-100",
          videoFilter === "soft" && "brightness-[1.06] contrast-[0.96] saturate-[1.08]",
          videoFilter === "mono" && "grayscale contrast-[1.08]",
          !hasVideo && "hidden"
        )}
      />

      {!isLocal && <audio ref={audioRef} autoPlay />}

      {!hasVideo && (
        <div className="flex h-full w-full items-center justify-center studio-mesh-lines bg-studio-deep/50">
          <div
            className="flex h-16 w-16 items-center justify-center rounded-full text-[18px] font-medium text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_0_0_1px_rgba(237,241,247,0.12)]"
            style={{ backgroundColor: avatarColor || "#171d29" }}
          >
            {getInitials(label)}
          </div>
        </div>
      )}

      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          aria-label={pinned ? "Unpin participant" : "Pin participant"}
          title={pinned ? "Unpin" : "Pin"}
          className={cn(
            "absolute left-2.5 top-2.5 inline-flex h-7 w-7 items-center justify-center rounded-[7px] bg-studio-deep/75 backdrop-blur-md transition-opacity cursor-pointer",
            pinned ? "opacity-100 text-amber" : "opacity-0 group-hover:opacity-100 text-studio-secondary hover:text-studio-text"
          )}
        >
          <Pin className="h-3.5 w-3.5" strokeWidth={1.7} />
        </button>
      )}

      {handRaised && (
        <div className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-[7px] bg-amber/20 px-2 py-1 text-[11px] font-medium text-amber backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]">
          <Hand className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Raised</span>
        </div>
      )}

      <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2">
        <div className="inline-flex max-w-full items-center gap-1.5 rounded-[7px] bg-studio-deep/75 px-2.5 py-1 backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]">
          {micMuted ? (
            <MicOff className="h-3.5 w-3.5 shrink-0 text-danger" strokeWidth={1.7} />
          ) : (
            <Mic
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                isSpeaking ? "text-signal" : "text-studio-secondary"
              )}
              strokeWidth={1.7}
            />
          )}
          <span className="truncate text-[12px] font-medium text-studio-text">
            {label} {isLocal ? "(You)" : ""}
          </span>
        </div>
      </div>
    </div>
  );
}

function ScreenShareStage({ publication }: { publication: TrackPublication }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const track = publication.track;
    const el = videoRef.current;
    if (!track || !el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [publication]);

  return (
    <div className="relative h-full min-h-[260px] w-full overflow-hidden rounded-[14px] bg-studio-deep shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="h-full w-full object-contain"
      />
      <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-[7px] bg-studio-deep/80 px-2.5 py-1 text-[12px] font-medium text-studio-text backdrop-blur-md shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]">
        <MonitorUp className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
        <span>Shared screen</span>
      </div>
    </div>
  );
}

export function MeetAtRoomClient({
  room,
  initialMode,
  initialRole,
}: {
  room: string;
  initialMode: "meeting" | "webinar";
  initialRole: "host" | "participant";
}) {
  const router = useRouter();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [joining, setJoining] = useState(false);
  const [waitingState, setWaitingState] = useState<{
    entryId: string;
    payload: PreJoinPayload;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const handleJoin = useCallback(
    async (payload: PreJoinPayload, waitingEntryId?: string) => {
      setJoining(true);
      setError(null);
      setErrorCode(null);

      try {
        const res = await fetch("/api/livekit/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            room,
            name: payload.name,
            passcode: payload.passcode,
            mode: payload.mode,
            role: payload.role,
            waitingEntryId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.code === "WAITING_ROOM_REQUIRED") {
            const wRes = await fetch(`/api/meetings/${room}/waiting`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name: payload.name }),
            });
            const wData = await wRes.json();
            if (wRes.ok && wData.entry?.id) {
              setWaitingState({ entryId: wData.entry.id, payload });
              setJoining(false);
              return;
            }
          }
          setError(data.error || "Unable to connect to the meeting.");
          setErrorCode(data.code || null);
          setJoining(false);
          return;
        }

        setWaitingState(null);
        setSession({
          token: data.token,
          url: data.url,
          room: data.room,
          name: data.name,
          mode: data.mode || payload.mode,
          role: data.role || payload.role,
          audioEnabled: payload.audioEnabled,
          videoEnabled: payload.videoEnabled,
        });
      } catch {
        setError("Network error while requesting a session token.");
      } finally {
        setJoining(false);
      }
    },
    [room]
  );

  useEffect(() => {
    if (!waitingState) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/meetings/${room}/waiting?entryId=${encodeURIComponent(waitingState.entryId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.entry?.status === "admitted") {
          window.clearInterval(timer);
          studioSound.play("join");
          void handleJoin(waitingState.payload, waitingState.entryId);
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
  }, [waitingState, room, handleJoin]);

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
            Asking the host to let <span className="text-studio-text">{waitingState.payload.name}</span> into{" "}
            <span className="font-mono text-signal">{room}</span>. You will join automatically once admitted.
          </p>
          <button
            type="button"
            onClick={() => setWaitingState(null)}
            className="glass-control mt-6 h-10 w-full rounded-[9px] text-[13px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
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
        joining={joining}
        error={error}
        errorCode={errorCode}
        onJoin={handleJoin}
      />
    );
  }

  return (
    <ActiveMeetingRoom
      session={session}
      onLeave={() => {
        studioSound.play("leave");
        setSession(null);
        router.push("/");
      }}
    />
  );
}

function ActiveMeetingRoom({
  session,
  onLeave,
}: {
  session: SessionInfo;
  onLeave: () => void;
}) {
  const roomRef = useRef<Room | null>(null);
  const [connected, setConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [participantsVersion, setParticipantsVersion] = useState(0);
  const [activeSpeakers, setActiveSpeakers] = useState<Set<string>>(new Set());

  const [micOn, setMicOn] = useState(session.audioEnabled);
  const [camOn, setCamOn] = useState(session.videoEnabled);
  const [screenOn, setScreenOn] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<Set<string>>(new Set());

  const [drawer, setDrawer] = useState<"chat" | "participants" | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [unreadChat, setUnreadChat] = useState(0);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [showReactionPicker, setShowReactionPicker] = useState(false);

  // Phase 3: Whiteboard, Live Captions, Recording & AI Summary
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [strokes, setStrokes] = useState<BoardStroke[]>([]);
  const strokesRef = useRef<BoardStroke[]>([]);
  strokesRef.current = strokes;
  const [waitingQueue, setWaitingQueue] = useState<
    Array<{ id: string; name: string; requestedAt: string }>
  >([]);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [transcript, setTranscript] = useState<
    Array<{ speaker: string; text: string; timestamp: number }>
  >([]);
  const [activeCaption, setActiveCaption] = useState<{
    speaker: string;
    text: string;
  } | null>(null);
  const [recording, setRecording] = useState(false);
  const [egressId, setEgressId] = useState<string | null>(null);
  const [phase3Notice, setPhase3Notice] = useState<string | null>(null);
  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Zoom & Meet Parity: Rename, Personalization & Pin
  const [localName, setLocalName] = useState(session.name);
  const [renameDraft, setRenameDraft] = useState(session.name);
  const [nameOverrides, setNameOverrides] = useState<Record<string, string>>({});
  const [avatarColors, setAvatarColors] = useState<Record<string, string>>({});
  const [myAvatarColor, setMyAvatarColor] = useState("#134e4a");
  const [mirrorVideo, setMirrorVideo] = useState(true);
  const [videoFilter, setVideoFilter] = useState<"none" | "soft" | "mono">("none");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  // Hydrate saved personalization preferences
  useEffect(() => {
    try {
      const savedColor = window.localStorage.getItem("meetat:avatar-color");
      if (savedColor) setMyAvatarColor(savedColor);
      const savedMirror = window.localStorage.getItem("meetat:mirror-video");
      if (savedMirror === "false") setMirrorVideo(false);
      const savedFilter = window.localStorage.getItem("meetat:video-filter");
      if (savedFilter === "none" || savedFilter === "soft" || savedFilter === "mono") {
        setVideoFilter(savedFilter);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const [page, setPage] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);

  const canPublish = session.mode === "meeting" || session.role === "host";
  const drawerRef = useRef(drawer);
  drawerRef.current = drawer;

  const publishDataPayload = useCallback(async (payload: DataPayload) => {
    const lkRoom = roomRef.current;
    if (!lkRoom) return;
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    await lkRoom.localParticipant.publishData(encoded, { reliable: true });
  }, []);

  useEffect(() => {
    const lkRoom = new Room({
      adaptiveStream: true,
      dynacast: true,
      videoCaptureDefaults: {
        resolution: VideoPresets.h720.resolution,
      },
      publishDefaults: {
        simulcast: true,
        dtx: true,
        red: true,
      },
    });
    roomRef.current = lkRoom;

    const bump = () => setParticipantsVersion((v) => v + 1);

    lkRoom
      .on(RoomEvent.Connected, () => {
        setConnected(true);
        studioSound.play("join");
        bump();
      })
      .on(RoomEvent.Disconnected, () => {
        setConnected(false);
      })
      .on(RoomEvent.ParticipantConnected, () => {
        bump();
        // Replay existing whiteboard snapshot so late joiners see prior drawings
        if (strokesRef.current.length > 0) {
          const snapshot = strokesRef.current.slice(-400);
          const encoded = new TextEncoder().encode(
            JSON.stringify({ type: "wb_snapshot", strokes: snapshot } as DataPayload)
          );
          void lkRoom.localParticipant.publishData(encoded, { reliable: true });
        }
      })
      .on(RoomEvent.ParticipantDisconnected, (p: RemoteParticipant) => {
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
      .on(RoomEvent.LocalTrackPublished, bump)
      .on(RoomEvent.LocalTrackUnpublished, bump)
      .on(RoomEvent.TrackMuted, bump)
      .on(RoomEvent.TrackUnmuted, bump)
      .on(RoomEvent.ActiveSpeakersChanged, (speakers: Participant[]) => {
        setActiveSpeakers(new Set(speakers.map((s) => s.identity)));
      })
      .on(RoomEvent.DataReceived, (bytes: Uint8Array) => {
        try {
          const decoded = JSON.parse(new TextDecoder().decode(bytes)) as DataPayload;
          if (decoded.type === "chat") {
            setMessages((prev) => [
              ...prev,
              {
                id: decoded.id,
                sender: decoded.sender,
                text: decoded.text,
                timestamp: decoded.timestamp,
              },
            ]);
            if (drawerRef.current !== "chat") {
              setUnreadChat((c) => c + 1);
            }
            studioSound.play("message");
          } else if (decoded.type === "hand") {
            setRaisedHands((prev) => {
              const next = new Set(prev);
              if (decoded.raised) next.add(decoded.identity);
              else next.delete(decoded.identity);
              return next;
            });
            if (decoded.raised) studioSound.play("hand");
          } else if (decoded.type === "reaction") {
            setReactions((prev) => [
              ...prev.slice(-8),
              { id: decoded.id, sender: decoded.sender, symbol: decoded.symbol },
            ]);
            studioSound.play("reaction");
            window.setTimeout(() => {
              setReactions((prev) => prev.filter((r) => r.id !== decoded.id));
            }, 2600);
          } else if (decoded.type === "wb_stroke") {
            setStrokes((prev) => [...prev.slice(-1500), decoded.stroke]);
          } else if (decoded.type === "wb_snapshot") {
            setStrokes((prev) => (prev.length === 0 ? decoded.strokes.slice(-1500) : prev));
          } else if (decoded.type === "wb_clear") {
            setStrokes([]);
          } else if (decoded.type === "caption") {
            setTranscript((prev) => [
              ...prev.slice(-300),
              {
                speaker: decoded.sender,
                text: decoded.text,
                timestamp: decoded.timestamp,
              },
            ]);
            setActiveCaption({ speaker: decoded.sender, text: decoded.text });
          } else if (decoded.type === "rename") {
            setNameOverrides((prev) => ({ ...prev, [decoded.identity]: decoded.newName }));
            if (decoded.avatarColor) {
              setAvatarColors((prev) => ({ ...prev, [decoded.identity]: decoded.avatarColor! }));
            }
          }
        } catch {
          // Ignore malformed data channel packets.
        }
      });

    const connectRoom = async () => {
      try {
        await lkRoom.connect(session.url, session.token);
        if (canPublish) {
          if (session.audioEnabled) {
            await lkRoom.localParticipant.setMicrophoneEnabled(true);
          }
          if (session.videoEnabled) {
            await lkRoom.localParticipant.setCameraEnabled(true);
          }
        }
        bump();
      } catch (err) {
        console.error("LiveKit connection error:", err);
        setConnectionError(
          "Could not connect to the LiveKit server. Check your credentials and network."
        );
      }
    };

    connectRoom();

    return () => {
      lkRoom.disconnect();
      roomRef.current = null;
    };
  }, [session, canPublish]);

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  // Host polls waiting room queue
  useEffect(() => {
    if (session.role !== "host" || !connected) return;
    const poll = async () => {
      try {
        const res = await fetch(`/api/meetings/${session.room}/waiting`);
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
  }, [session.role, session.room, connected]);

  const handleWaitingDecision = useCallback(
    async (entryId: string, status: "admitted" | "denied") => {
      const res = await fetch(`/api/meetings/${session.room}/waiting`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId, status }),
      });
      if (res.ok) {
        studioSound.play("click");
        setWaitingQueue((prev) => prev.filter((e) => e.id !== entryId));
      }
    },
    [session.room]
  );

  // Phase 3: Live captions via Web Speech API broadcast over LiveKit DataChannel
  useEffect(() => {
    if (!captionsOn || typeof window === "undefined") return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setPhase3Notice("Live captions require Chrome or Edge Web Speech API.");
      setCaptionsOn(false);
      return;
    }

    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: (ev: {
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (!last?.isFinal) return;
      const text = last[0]?.transcript?.trim();
      if (!text) return;
      const timestamp = Date.now();
      setTranscript((prev) => [...prev.slice(-300), { speaker: session.name, text, timestamp }]);
      setActiveCaption({ speaker: session.name, text });
      void publishDataPayload({ type: "caption", sender: session.name, text, timestamp });
    };

    try {
      rec.start();
    } catch {
      // Ignore already-started recognition errors.
    }

    return () => {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors.
      }
    };
  }, [captionsOn, publishDataPayload, session.name]);

  const handleBoardStroke = useCallback(
    (stroke: BoardStroke) => {
      setStrokes((prev) => [...prev.slice(-1500), stroke]);
      void publishDataPayload({ type: "wb_stroke", stroke });
    },
    [publishDataPayload]
  );

  const handleBoardClear = useCallback(() => {
    setStrokes([]);
    void publishDataPayload({ type: "wb_clear" });
  }, [publishDataPayload]);

  const toggleRecording = useCallback(async () => {
    setPhase3Notice(null);
    const res = await fetch(`/api/meetings/${session.room}/recording`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: recording ? "stop" : "start",
        egressId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPhase3Notice(data.error || "Could not toggle cloud recording.");
      return;
    }
    setRecording(Boolean(data.recording));
    setEgressId(data.egressId || null);
    studioSound.play("click");
  }, [session.room, recording, egressId]);

  const generateSummary = useCallback(async () => {
    setSummaryLoading(true);
    setPhase3Notice(null);
    try {
      const res = await fetch(`/api/meetings/${session.room}/summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room: session.room, transcript }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPhase3Notice(data.error || "Could not generate AI summary.");
        return;
      }
      setSummary(data.summary);
      studioSound.play("message");
    } finally {
      setSummaryLoading(false);
    }
  }, [session.room, transcript]);

  const toggleMic = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    const next = !micOn;
    try {
      await roomRef.current.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
      studioSound.play(next ? "unmute" : "mute");
    } catch {
      // Ignore permission failures.
    }
  }, [canPublish, micOn]);

  const toggleCam = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    const next = !camOn;
    try {
      await roomRef.current.localParticipant.setCameraEnabled(next);
      setCamOn(next);
      studioSound.play(next ? "cam-on" : "cam-off");
    } catch {
      // Ignore permission failures.
    }
  }, [canPublish, camOn]);

  const toggleScreen = useCallback(async () => {
    if (!canPublish || !roomRef.current) return;
    const next = !screenOn;
    try {
      await roomRef.current.localParticipant.setScreenShareEnabled(next);
      setScreenOn(next);
      studioSound.play(next ? "share-on" : "share-off");
    } catch {
      // User cancelled screen picker.
    }
  }, [canPublish, screenOn]);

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
      sender: session.name,
    });
  }, [handRaised, publishDataPayload, session.name]);

  const sendReaction = useCallback(
    async (symbol: string) => {
      const id = crypto.randomUUID();
      setShowReactionPicker(false);
      setReactions((prev) => [
        ...prev.slice(-8),
        { id, sender: session.name, symbol },
      ]);
      studioSound.play("reaction");
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2600);
      await publishDataPayload({
        type: "reaction",
        id,
        sender: session.name,
        symbol,
      });
    },
    [publishDataPayload, session.name]
  );

  const applyPersonalization = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const nextName = renameDraft.trim().slice(0, 64);
      if (!nextName) return;
      setLocalName(nextName);
      try {
        window.localStorage.setItem("meetat:display-name", nextName);
        window.localStorage.setItem("meetat:avatar-color", myAvatarColor);
        window.localStorage.setItem("meetat:mirror-video", String(mirrorVideo));
        window.localStorage.setItem("meetat:video-filter", videoFilter);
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
        });
      }
      studioSound.play("click");
      setSettingsOpen(false);
    },
    [renameDraft, myAvatarColor, mirrorVideo, videoFilter, publishDataPayload]
  );

  const sendChat = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      sender: localName,
      text,
      timestamp: Date.now(),
      self: true,
    };
    setDraft("");
    setMessages((prev) => [...prev, msg]);
    studioSound.play("click");
    await publishDataPayload({
      type: "chat",
      id: msg.id,
      sender: msg.sender,
      text: msg.text,
      timestamp: msg.timestamp,
    });
  };

  // Studio keyboard shortcuts (M / V / S / C / H)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "m") toggleMic();
      else if (key === "v") toggleCam();
      else if (key === "s") toggleScreen();
      else if (key === "h") toggleHand();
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
  }, [toggleMic, toggleCam, toggleScreen, toggleHand]);

  const participants = useMemo(() => {
    const lkRoom = roomRef.current;
    if (!lkRoom) return [] as Participant[];
    void participantsVersion;
    const list: Participant[] = [lkRoom.localParticipant];
    lkRoom.remoteParticipants.forEach((p) => list.push(p));
    return list;
  }, [participantsVersion]);

  const screenSharePub = useMemo(() => {
    void participantsVersion;
    for (const p of participants) {
      const pub = p.getTrackPublication(Track.Source.ScreenShare);
      if (pub?.track && !pub.isMuted) return pub;
    }
    return null;
  }, [participants, participantsVersion]);

  const totalPages = Math.max(1, Math.ceil(participants.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedParticipants = participants.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE
  );

  const gridCols =
    pagedParticipants.length <= 1
      ? "grid-cols-1 max-w-[920px] mx-auto"
      : pagedParticipants.length <= 2
      ? "grid-cols-1 md:grid-cols-2"
      : pagedParticipants.length <= 4
      ? "grid-cols-1 sm:grid-cols-2"
      : pagedParticipants.length <= 9
      ? "grid-cols-2 lg:grid-cols-3"
      : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4";

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      studioSound.play("click");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures.
    }
  };

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-studio-deep text-studio-text">
      {/* Top Studio Header */}
      <header className="z-20 flex h-14 shrink-0 items-center justify-between border-b border-hairline bg-studio-bg/85 px-4 backdrop-blur-xl sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <BrandMark showWordmark={false} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  connected ? "bg-signal" : "bg-amber"
                )}
                aria-hidden="true"
              />
              <span className="truncate font-mono text-[13px] font-medium text-studio-text">
                {session.room}
              </span>
            </div>
          </div>
          <span className="hidden sm:inline font-mono text-[12px] tabular-nums text-studio-muted">
            {formatDuration(elapsed)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyInvite}
            className="glass-control inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-signal" strokeWidth={1.8} />
            ) : (
              <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
            )}
            <span className="hidden sm:inline">{copied ? "Copied" : "Invite"}</span>
          </button>

          <SoundToggle compact className="h-8 w-8" />

          <button
            type="button"
            onClick={() => {
              setRenameDraft(localName);
              setSettingsOpen(true);
            }}
            aria-label="Rename and personalize"
            title="Personalize & settings"
            className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-studio-secondary hover:text-studio-text cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() =>
              setDrawer((prev) => (prev === "participants" ? null : "participants"))
            }
            aria-label="Toggle participants panel"
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 font-mono text-[12px] tabular-nums cursor-pointer transition-colors",
              drawer === "participants"
                ? "bg-studio-raised text-studio-text shadow-[inset_0_0_0_1px_rgba(45,212,191,0.4)]"
                : "glass-control text-studio-secondary hover:text-studio-text"
            )}
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span>{participants.length}</span>
          </button>
        </div>
      </header>

      {/* Main Stage + Optional Drawer */}
      <div className="relative flex flex-1 overflow-hidden">
        <main className="relative flex flex-1 flex-col overflow-hidden p-3 sm:p-4 studio-dot-grid">
          {connectionError ? (
            <div className="m-auto max-w-[440px] rounded-[16px] glass-panel p-6 text-center">
              <h1 className="text-[18px] font-medium text-studio-text">
                Connection unavailable
              </h1>
              <p className="mt-2 text-[14px] text-studio-secondary">
                {connectionError}
              </p>
              <button
                type="button"
                onClick={onLeave}
                className="mt-5 inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep cursor-pointer"
              >
                Return home
              </button>
            </div>
          ) : whiteboardOpen ? (
            <div className="grid h-full gap-3 lg:grid-cols-[1fr_240px]">
              <WhiteboardOverlay
                strokes={strokes}
                onStroke={handleBoardStroke}
                onClear={handleBoardClear}
                onClose={() => setWhiteboardOpen(false)}
              />
              <div className="hidden lg:flex flex-col gap-2.5 overflow-y-auto studio-scroll">
                {pagedParticipants.slice(0, 4).map((p) => (
                  <ParticipantVideoTile
                    key={p.identity}
                    participant={p}
                    isLocal={p instanceof LocalParticipant}
                    isSpeaking={activeSpeakers.has(p.identity)}
                    handRaised={raisedHands.has(p.identity)}
                  />
                ))}
              </div>
            </div>
          ) : screenSharePub ? (
            <div className="grid h-full gap-3 lg:grid-cols-[1fr_260px]">
              <ScreenShareStage publication={screenSharePub} />
              <div className="flex gap-2.5 overflow-x-auto lg:flex-col lg:overflow-y-auto studio-scroll">
                {pagedParticipants.slice(0, 6).map((p) => (
                  <div key={p.identity} className="w-[210px] shrink-0 lg:w-full">
                    <ParticipantVideoTile
                      participant={p}
                      isLocal={p instanceof LocalParticipant}
                      isSpeaking={activeSpeakers.has(p.identity)}
                      handRaised={raisedHands.has(p.identity)}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-center gap-3 overflow-y-auto studio-scroll">
              <div className={cn("grid w-full gap-3", gridCols)}>
                {pagedParticipants.map((p) => {
                  const isLocal = p instanceof LocalParticipant;
                  return (
                    <ParticipantVideoTile
                      key={p.identity}
                      participant={p}
                      isLocal={isLocal}
                      isSpeaking={activeSpeakers.has(p.identity)}
                      handRaised={raisedHands.has(p.identity)}
                      displayNameOverride={isLocal ? localName : nameOverrides[p.identity]}
                      avatarColor={isLocal ? myAvatarColor : avatarColors[p.identity]}
                      mirrorVideo={mirrorVideo}
                      videoFilter={isLocal ? videoFilter : "none"}
                      pinned={pinnedId === p.identity}
                      onTogglePin={() =>
                        setPinnedId((prev) => (prev === p.identity ? null : p.identity))
                      }
                    />
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="mt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] disabled:opacity-40 cursor-pointer"
                    aria-label="Previous participant page"
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
                  </button>
                  <span className="font-mono text-[12px] tabular-nums text-studio-secondary">
                    Page {safePage + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] disabled:opacity-40 cursor-pointer"
                    aria-label="Next participant page"
                  >
                    <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Live Captions Bar */}
          {activeCaption && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 max-w-[680px] -translate-x-1/2 px-4">
              <div className="rounded-[10px] glass-panel-strong px-4 py-2 text-center text-[13px]">
                <span className="font-medium text-signal">{activeCaption.speaker}: </span>
                <span className="text-studio-text">{activeCaption.text}</span>
              </div>
            </div>
          )}

          {/* Phase 3 Notice Toast */}
          {phase3Notice && (
            <div className="fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-[10px] glass-panel-strong px-4 py-2 text-[12.5px] text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.35)]">
              <div className="flex items-center gap-3">
                <span>{phase3Notice}</span>
                <button
                  type="button"
                  onClick={() => setPhase3Notice(null)}
                  className="text-studio-muted hover:text-studio-text cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Personalization & Rename Modal */}
          <AnimatePresence>
            {settingsOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
              >
                <form
                  onSubmit={applyPersonalization}
                  className="w-full max-w-[420px] rounded-[16px] glass-panel-strong p-6 space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-[11px] text-signal">Personalize</p>
                      <h2 className="text-[18px] font-medium text-studio-text">
                        Identity &amp; camera
                      </h2>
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
                    <label
                      htmlFor="rename-input"
                      className="block text-[13px] font-medium text-studio-secondary"
                    >
                      Display name (visible to everyone)
                    </label>
                    <input
                      id="rename-input"
                      type="text"
                      required
                      maxLength={64}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/80 px-3 text-[13.5px] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
                    />
                  </div>

                  <div>
                    <span className="block text-[13px] font-medium text-studio-secondary">
                      Avatar studio tone
                    </span>
                    <div className="mt-2 flex items-center gap-2.5">
                      {AVATAR_SWATCHES.map((sw) => (
                        <button
                          key={sw}
                          type="button"
                          aria-label={`Select avatar tone ${sw}`}
                          onClick={() => setMyAvatarColor(sw)}
                          className={cn(
                            "h-8 w-8 rounded-full cursor-pointer transition-transform",
                            myAvatarColor === sw &&
                              "ring-2 ring-signal ring-offset-2 ring-offset-studio-bg scale-105"
                          )}
                          style={{ backgroundColor: sw }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-[13px] font-medium text-studio-secondary">
                      Camera look
                    </span>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {(["none", "soft", "mono"] as const).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setVideoFilter(preset)}
                          className={cn(
                            "h-9 rounded-[8px] text-[12px] font-medium capitalize cursor-pointer",
                            videoFilter === preset
                              ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                              : "bg-studio-deep/70 text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.08)]"
                          )}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 text-[13px] text-studio-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mirrorVideo}
                      onChange={(e) => setMirrorVideo(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#2dd4bf]"
                    />
                    <span>Mirror my camera preview</span>
                  </label>

                  <div className="flex items-center justify-between border-t border-hairline pt-4">
                    <span className="text-[13px] font-medium text-studio-secondary">
                      Appearance theme
                    </span>
                    <ThemeToggle showLabel />
                  </div>

                  <button
                    type="submit"
                    className="h-10 w-full rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep hover:bg-white cursor-pointer"
                  >
                    Save &amp; apply
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          {/* AI Meeting Summary Modal */}
          <AnimatePresence>
            {summary && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
              >
                <div className="w-full max-w-[540px] rounded-[16px] glass-panel-strong p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-mono text-[11px] text-signal">
                        AI Summary · {summary.provider}
                      </p>
                      <h2 className="text-[18px] font-medium text-studio-text">
                        Meeting notes
                      </h2>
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
                    <h3 className="text-[12.5px] font-medium text-studio-text">Highlights</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-studio-secondary">
                      {summary.highlights.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-[12.5px] font-medium text-studio-text">Action items</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-studio-secondary">
                      {summary.actionItems.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Floating live reactions */}
          <div className="pointer-events-none fixed bottom-24 left-6 z-30 flex flex-col gap-2">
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
                  <span aria-hidden="true">{r.symbol}</span>
                  <span className="text-studio-secondary">{r.sender}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </main>

        {/* Right Side Drawer: Chat or Participants */}
        <AnimatePresence>
          {drawer && (
            <motion.aside
              initial={{ x: 320, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 320, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex h-full w-full max-w-[320px] shrink-0 flex-col border-l border-hairline bg-studio-bg/92 backdrop-blur-xl max-md:fixed max-md:inset-y-14 max-md:right-0 max-md:z-30"
            >
              <div className="flex h-12 items-center justify-between border-b border-hairline px-4">
                <span className="text-[13.5px] font-medium text-studio-text">
                  {drawer === "chat"
                    ? "In-call chat"
                    : `Participants (${participants.length})`}
                </span>
                <button
                  type="button"
                  onClick={() => setDrawer(null)}
                  aria-label="Close panel"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-studio-muted hover:bg-studio-raised hover:text-studio-text cursor-pointer"
                >
                  <X className="h-4 w-4" strokeWidth={1.6} />
                </button>
              </div>

              {drawer === "chat" ? (
                <>
                  <div className="flex-1 space-y-3 overflow-y-auto p-4 studio-scroll">
                    {messages.length === 0 ? (
                      <p className="text-[13px] text-studio-muted">
                        Messages are visible only to people currently in the room.
                      </p>
                    ) : (
                      messages.map((m) => (
                        <div
                          key={m.id}
                          className={cn(
                            "rounded-[10px] p-3 text-[13px]",
                            m.self
                              ? "bg-studio-raised/85 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.25)]"
                              : "bg-studio-surface/80 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.07)]"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] text-studio-muted">
                            <span className="font-medium text-studio-secondary">
                              {m.self ? "You" : m.sender}
                            </span>
                            <span className="font-mono tabular-nums">
                              {new Date(m.timestamp).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap break-words text-studio-text">
                            {m.text}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={sendChat}
                    className="flex items-center gap-2 border-t border-hairline p-3"
                  >
                    <label htmlFor="chat-input" className="sr-only">
                      Send a message
                    </label>
                    <input
                      id="chat-input"
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message"
                      className="h-9 flex-1 rounded-[8px] bg-studio-deep/80 px-3 text-[13px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.09)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.65)]"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      disabled={!draft.trim()}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] bg-studio-text text-studio-deep disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex-1 space-y-2 overflow-y-auto p-3 studio-scroll">
                  {session.role === "host" && waitingQueue.length > 0 && (
                    <div className="mb-3 rounded-[10px] bg-studio-deep/75 p-2.5 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.3)]">
                      <p className="px-1 font-mono text-[11px] text-signal">
                        Waiting room ({waitingQueue.length})
                      </p>
                      <div className="mt-2 space-y-1.5">
                        {waitingQueue.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 rounded-[8px] bg-studio-raised/70 px-2.5 py-1.5"
                          >
                            <span className="truncate text-[12.5px] text-studio-text">
                              {entry.name}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleWaitingDecision(entry.id, "admitted")}
                                className="rounded-[6px] bg-signal-dim px-2 py-0.5 text-[11px] font-medium text-signal cursor-pointer"
                              >
                                Admit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleWaitingDecision(entry.id, "denied")}
                                className="rounded-[6px] bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger cursor-pointer"
                              >
                                Deny
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {participants.map((p) => {
                    const pName = p.name || p.identity;
                    const isLocal = p instanceof LocalParticipant;
                    const pHand = raisedHands.has(p.identity);
                    return (
                      <div
                        key={p.identity}
                        className="flex items-center justify-between gap-2 rounded-[9px] px-2.5 py-2 hover:bg-studio-raised/60"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-studio-raised text-[11px] font-medium text-studio-text">
                            {getInitials(pName)}
                          </span>
                          <span className="truncate text-[13px] text-studio-text">
                            {pName} {isLocal ? "(You)" : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {pHand && (
                            <Hand className="h-3.5 w-3.5 text-amber" strokeWidth={1.7} />
                          )}
                          {p.isMicrophoneEnabled ? (
                            <Mic className="h-3.5 w-3.5 text-studio-secondary" strokeWidth={1.7} />
                          ) : (
                            <MicOff className="h-3.5 w-3.5 text-danger" strokeWidth={1.7} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Floating Glass Control Dock */}
      <footer className="relative z-20 flex min-h-[70px] shrink-0 items-center justify-center border-t border-hairline bg-studio-bg/90 px-2 pt-2 pb-safe backdrop-blur-xl sm:h-[72px] sm:px-3 sm:py-0">
        <div className="relative flex max-w-full items-center gap-1.5 overflow-x-auto px-1 py-1 sm:gap-2 sm:overflow-visible">
          {canPublish && (
            <>
              <button
                type="button"
                onClick={toggleMic}
                aria-label={micOn ? "Mute microphone (M)" : "Unmute microphone (M)"}
                title="Microphone (M)"
                className={cn(
                  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] cursor-pointer transition-colors sm:h-11 sm:w-11 sm:rounded-[11px]",
                  micOn
                    ? "glass-control text-studio-text"
                    : "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.4)]"
                )}
              >
                {micOn ? (
                  <Mic className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
                ) : (
                  <MicOff className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleCam}
                aria-label={camOn ? "Turn off camera (V)" : "Turn on camera (V)"}
                title="Camera (V)"
                className={cn(
                  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] cursor-pointer transition-colors sm:h-11 sm:w-11 sm:rounded-[11px]",
                  camOn
                    ? "glass-control text-studio-text"
                    : "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.4)]"
                )}
              >
                {camOn ? (
                  <Video className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
                ) : (
                  <VideoOff className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleScreen}
                aria-label={screenOn ? "Stop sharing screen (S)" : "Share screen (S)"}
                title="Share screen (S)"
                className={cn(
                  "hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] cursor-pointer transition-colors",
                  screenOn
                    ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                    : "glass-control text-studio-text"
                )}
              >
                <MonitorUp className="h-4.5 w-4.5" strokeWidth={1.7} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleHand}
            aria-label={handRaised ? "Lower hand (H)" : "Raise hand (H)"}
            title="Raise hand (H)"
            className={cn(
              "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] cursor-pointer transition-colors sm:h-11 sm:w-11 sm:rounded-[11px]",
              handRaised
                ? "bg-amber/15 text-amber shadow-[inset_0_0_0_1px_rgba(245,185,66,0.4)]"
                : "glass-control text-studio-text"
            )}
          >
            <Hand className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
          </button>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowReactionPicker((v) => !v)}
              aria-label="Send reaction"
              title="Reactions"
              className="glass-control inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-studio-text cursor-pointer sm:h-11 sm:w-11 sm:rounded-[11px]"
            >
              <Smile className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
            </button>

            <AnimatePresence>
              {showReactionPicker && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-[12px] glass-panel-strong p-1.5 sm:absolute sm:bottom-14"
                >
                  {REACTION_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => sendReaction(sym)}
                      className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[18px] transition-colors hover:bg-studio-raised cursor-pointer"
                    >
                      {sym}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => {
              studioSound.play("click");
              setWhiteboardOpen((v) => !v);
            }}
            aria-label="Toggle collaborative whiteboard"
            title="Whiteboard"
            className={cn(
              "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] cursor-pointer transition-colors sm:h-11 sm:w-11 sm:rounded-[11px]",
              whiteboardOpen
                ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                : "glass-control text-studio-text"
            )}
          >
            <PenTool className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              studioSound.play("click");
              setCaptionsOn((v) => !v);
            }}
            aria-label="Toggle live captions"
            title="Live captions"
            className={cn(
              "hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] cursor-pointer transition-colors",
              captionsOn
                ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                : "glass-control text-studio-text"
            )}
          >
            <Subtitles className="h-4.5 w-4.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={toggleRecording}
            aria-label={recording ? "Stop recording" : "Start cloud recording"}
            title={recording ? "Stop recording" : "Record"}
            className={cn(
              "hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] cursor-pointer transition-colors",
              recording
                ? "bg-danger-soft text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.45)]"
                : "glass-control text-studio-text"
            )}
          >
            <Circle className={cn("h-4 w-4", recording && "fill-current")} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={generateSummary}
            disabled={summaryLoading}
            aria-label="Generate AI meeting summary"
            title="AI summary"
            className="hidden md:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] glass-control text-studio-text disabled:opacity-50 cursor-pointer"
          >
            <FileText className="h-4.5 w-4.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawer((prev) => {
                const next = prev === "chat" ? null : "chat";
                if (next === "chat") setUnreadChat(0);
                return next;
              });
            }}
            aria-label="Toggle chat (C)"
            title="Chat (C)"
            className={cn(
              "relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] cursor-pointer transition-colors sm:h-11 sm:w-11 sm:rounded-[11px]",
              drawer === "chat"
                ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_rgba(45,212,191,0.45)]"
                : "glass-control text-studio-text"
            )}
          >
            <MessageSquare className="h-4 w-4 sm:h-4.5 sm:w-4.5" strokeWidth={1.7} />
            {unreadChat > 0 && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-signal" />
            )}
          </button>

          <span className="mx-0.5 h-6 w-px shrink-0 bg-hairline sm:mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={onLeave}
            aria-label="Leave meeting"
            title="Leave room"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-danger px-3 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-[#d53c41] active:scale-[0.98] cursor-pointer sm:h-11 sm:rounded-[11px] sm:px-4"
          >
            <PhoneOff className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
