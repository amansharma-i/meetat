"use client";

import { useRef, useState, FormEvent } from "react";
import { LocalParticipant, type Participant } from "livekit-client";
import {
  Ban,
  BarChart3,
  Check,
  Copy,
  Download,
  FileUp,
  Hand,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  Mic,
  MicOff,
  Pin,
  Send,
  Shield,
  Sparkles,
  Subtitles,
  ThumbsUp,
  Trash2,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";
import { VoiceWave } from "@/components/meeting/voice-wave";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { downloadTextFile } from "@/lib/video-effects";
import { SUMMARY_LANGUAGES, TRANSCRIPT_LANGUAGES } from "@/lib/languages";
import { studioSound, type StudioSound } from "@/lib/sounds";
import {
  sanitizeChatFileAttachment,
  type BreakoutRoom,
  type ChatMessage,
  type DrawerTab,
  type PollItem,
  type QaItem,
  type RoomRole,
  type TranscriptEntry,
} from "@/components/meeting/room-types";

const MAX_FILE_BYTES = 180_000; // safe WebRTC DataChannel payload cap

function renderSafeLinks(text: string) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-signal underline break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function toSrt(lines: TranscriptEntry[]): string {
  return lines
    .map((l, idx) => {
      const startSec = idx * 4;
      const endSec = startSec + 3;
      const fmt = (sec: number) => {
        const h = String(Math.floor(sec / 3600)).padStart(2, "0");
        const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
        const s = String(sec % 60).padStart(2, "0");
        return `${h}:${m}:${s},000`;
      };
      return `${idx + 1}\n${fmt(startSec)} --> ${fmt(endSec)}\n${l.speaker}: ${l.text}\n`;
    })
    .join("\n");
}

const SOUNDBOARD_ITEMS: Array<{ sound: StudioSound; label: string }> = [
  { sound: "applause", label: "Applause" },
  { sound: "ding", label: "Bell Ding" },
  { sound: "fanfare", label: "Celebrate" },
  { sound: "notification", label: "Chime" },
  { sound: "poll", label: "Poll Cue" },
  { sound: "alert", label: "Attention" },
];

export function RoomToolsDrawer({
  drawer,
  setDrawer,
  room,
  parentRoom,
  isModerator,
  role,
  localIdentity,
  participants,
  nameOverrides,
  avatarUrls,
  avatarColors,
  activeSpeakers,
  audioLevels = {},
  coHostIds,
  raisedHands,
  pinnedId,
  waitingQueue,
  messages,
  dmTargetId,
  setDmTargetId,
  allowFileSharing,
  notes,
  onNotesChange,
  onSendChat,
  onWaitingDecision,
  onMuteOne,
  onMuteAll,
  onRequestUnmute,
  onRequestUnmuteAll,
  onLowerAllHands,
  onKick,
  onBan,
  bannedEntries = [],
  onUnban,
  onPromoteSpeaker,
  onDemoteSpeaker,
  onToggleCoHost,
  onTogglePin,
  transcript,
  interimCaption,
  transcriptLang,
  onTranscriptLangChange,
  summaryLang,
  onSummaryLangChange,
  transcriptStatus,
  onClearTranscript,
  captionsOn,
  onToggleCaptions,
  onGenerateSummary,
  summaryLoading,
  polls,
  onCreatePoll,
  onVotePoll,
  onClosePoll,
  qaItems,
  onAskQuestion,
  onUpvoteQa,
  onAnswerQa,
  onDeleteQa,
  breakoutRooms,
  breakoutOpen,
  inBreakout,
  onCreateBreakouts,
  onToggleBreakoutOpen,
  onBroadcastBreakout,
  onJoinBreakout,
  onLeaveBreakout,
  onPlaySoundFx,
}: {
  drawer: DrawerTab;
  setDrawer: (d: DrawerTab | null) => void;
  room: string;
  parentRoom: string;
  isModerator: boolean;
  role: RoomRole;
  localIdentity: string;
  participants: Participant[];
  nameOverrides: Record<string, string>;
  avatarUrls: Record<string, string>;
  avatarColors: Record<string, string>;
  activeSpeakers: Set<string>;
  audioLevels?: Record<string, number>;
  coHostIds: Set<string>;
  raisedHands: Set<string>;
  pinnedId: string | null;
  waitingQueue: Array<{ id: string; name: string; requestedAt: string }>;
  messages: ChatMessage[];
  dmTargetId: string | null;
  setDmTargetId: (id: string | null) => void;
  allowFileSharing: boolean;
  notes: string;
  onNotesChange: (next: string) => void;
  onSendChat: (text: string, file?: ChatMessage["file"]) => Promise<void>;
  onWaitingDecision: (id: string, status: "admitted" | "denied") => Promise<void>;
  onMuteOne: (identity: string) => Promise<void>;
  onMuteAll: () => Promise<void>;
  onRequestUnmute: (identity: string) => Promise<void>;
  onRequestUnmuteAll: () => Promise<void>;
  onLowerAllHands: () => Promise<void>;
  onKick: (identity: string) => Promise<void>;
  onBan: (identity: string, name: string) => Promise<void>;
  bannedEntries?: Array<{ identity?: string; email?: string; name: string; bannedAt: string }>;
  onUnban?: (entry: { email?: string; name: string }) => Promise<void>;
  onPromoteSpeaker: (identity: string) => Promise<void>;
  onDemoteSpeaker: (identity: string) => Promise<void>;
  onToggleCoHost: (identity: string) => Promise<void>;
  onTogglePin: (identity: string) => void;
  transcript: TranscriptEntry[];
  interimCaption?: { speaker: string; text: string } | null;
  transcriptLang: string;
  onTranscriptLangChange: (lang: string) => void;
  summaryLang: string;
  onSummaryLangChange: (lang: string) => void;
  transcriptStatus?: string | null;
  onClearTranscript: () => void;
  captionsOn: boolean;
  onToggleCaptions: () => void;
  onGenerateSummary: () => Promise<void>;
  summaryLoading: boolean;
  polls: PollItem[];
  onCreatePoll: (question: string, options: string[]) => Promise<void>;
  onVotePoll: (pollId: string, optionId: string) => Promise<void>;
  onClosePoll: (pollId: string) => Promise<void>;
  qaItems: QaItem[];
  onAskQuestion: (text: string) => Promise<void>;
  onUpvoteQa: (id: string) => Promise<void>;
  onAnswerQa: (id: string) => Promise<void>;
  onDeleteQa: (id: string) => Promise<void>;
  breakoutRooms: BreakoutRoom[];
  breakoutOpen: boolean;
  inBreakout: boolean;
  onCreateBreakouts: (count: number) => Promise<void>;
  onToggleBreakoutOpen: (open: boolean) => Promise<void>;
  onBroadcastBreakout: (msg: string) => Promise<void>;
  onJoinBreakout: (slug: string) => void;
  onLeaveBreakout: () => void;
  onPlaySoundFx: (sound: StudioSound) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [chatView, setChatView] = useState<"messages" | "notes">("messages");
  const [transcriptQuery, setTranscriptQuery] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollOpts, setPollOpts] = useState("Yes\nNo");
  const [qaInput, setQaInput] = useState("");
  const [boCount, setBoCount] = useState(2);
  const [boMsg, setBoMsg] = useState("");
  const [soundVol, setSoundVol] = useState(() => studioSound.getVolume());
  const [fileError, setFileError] = useState<string | null>(null);
  const [copiedTx, setCopiedTx] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const tabs: Array<{ id: DrawerTab; label: string; icon: typeof MessageSquare }> = [
    { id: "chat", label: "Chat", icon: MessageSquare },
    { id: "people", label: "People", icon: Users },
    { id: "transcript", label: "Notes", icon: Subtitles },
    { id: "polls", label: "Polls", icon: BarChart3 },
    { id: "qa", label: "Q&A", icon: HelpCircle },
    { id: "breakout", label: "Rooms", icon: LayoutGrid },
    { id: "sounds", label: "FX", icon: Volume2 },
  ];

  const getName = (p: Participant) =>
    nameOverrides[p.identity] || p.name || p.identity || "Participant";

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const t = draft.trim();
    setDraft("");
    await onSendChat(t);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError("Max attachment size over live WebRTC chat is 180 KB.");
      return;
    }
    setFileError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === "string") {
        await onSendChat(`Shared file: ${file.name}`, {
          name: file.name,
          size: file.size,
          mime: file.type || "application/octet-stream",
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredTranscript = transcript.filter((l) => {
    const q = transcriptQuery.trim().toLowerCase();
    if (!q) return true;
    return l.speaker.toLowerCase().includes(q) || l.text.toLowerCase().includes(q);
  });

  const visibleMessages = messages.filter((m) => {
    if (!dmTargetId) return !m.targetId;
    return (
      m.targetId === dmTargetId ||
      (m.senderId === dmTargetId && m.targetId === localIdentity)
    );
  });

  return (
    <aside className="flex h-full w-full max-w-[360px] shrink-0 flex-col border-l border-hairline bg-studio-bg/95 backdrop-blur-xl max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-20 max-md:shadow-[-18px_0_40px_rgba(0,0,0,0.35)]">
      {/* Header + close */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-hairline px-3">
        <span className="text-[13px] font-medium text-studio-text capitalize">
          {drawer === "people"
            ? `People (${participants.length})`
            : drawer === "transcript"
            ? "Transcript & AI Notes"
            : drawer === "breakout"
            ? "Breakout Rooms"
            : drawer === "sounds"
            ? "Sound Effects"
            : drawer}
        </span>
        <div className="flex items-center gap-1">
          <ThemeToggle className="h-8 w-8" />
          <button
            type="button"
            onClick={() => setDrawer(null)}
            aria-label="Close panel"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-studio-muted hover:bg-studio-raised hover:text-studio-text cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      {/* Tab rail */}
      <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-hairline px-2 py-1.5 studio-scroll">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setDrawer(id)}
            className={cn(
              "flex shrink-0 items-center gap-1 rounded-[7px] px-2 py-1.5 text-[11px] font-medium cursor-pointer transition-colors",
              drawer === id
                ? "bg-signal-dim text-signal"
                : "text-studio-muted hover:bg-studio-raised hover:text-studio-text"
            )}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* CHAT & PRIVATE DM */}
      {drawer === "chat" && (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-hairline px-3 py-2 text-[12px]">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setChatView("messages")}
                className={cn(
                  "rounded-[6px] px-2 py-1 cursor-pointer",
                  chatView === "messages" ? "bg-studio-raised text-studio-text" : "text-studio-muted"
                )}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setChatView("notes")}
                className={cn(
                  "rounded-[6px] px-2 py-1 cursor-pointer",
                  chatView === "notes" ? "bg-studio-raised text-studio-text" : "text-studio-muted"
                )}
              >
                Shared notes
              </button>
            </div>
            {chatView === "messages" && (
              <select
                value={dmTargetId ?? ""}
                onChange={(e) => setDmTargetId(e.target.value || null)}
                aria-label="Message recipient"
                className="max-w-[140px] rounded-[6px] bg-studio-deep px-2 py-1 text-[11.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
              >
                <option value="">To: Everyone</option>
                {participants
                  .filter((p) => !(p instanceof LocalParticipant))
                  .map((p) => (
                    <option key={p.identity} value={p.identity}>
                      DM: {getName(p)}
                    </option>
                  ))}
              </select>
            )}
          </div>

          {chatView === "notes" ? (
            <div className="flex flex-1 flex-col p-3 gap-2">
              <p className="text-[11.5px] text-studio-muted">
                Synced live across everyone in the meeting.
              </p>
              <textarea
                value={notes}
                onChange={(e) => onNotesChange(e.target.value)}
                placeholder="Type shared meeting agenda, links, or decisions..."
                className="flex-1 resize-none rounded-[10px] bg-studio-deep/75 p-3 text-[13px] leading-[1.6] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
              />
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(`${room}-shared-notes.md`, notes || "# Meeting Notes\n", "text/markdown")
                }
                className="glass-control inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-[12px] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download notes (.md)
              </button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-2.5 overflow-y-auto p-3 studio-scroll">
                {dmTargetId && (
                  <p className="rounded-[8px] bg-amber/10 px-2.5 py-1.5 text-[11px] text-amber">
                    Private DM conversation — visible only to you and recipient.
                  </p>
                )}
                {visibleMessages.length === 0 ? (
                  <p className="text-[12.5px] text-studio-muted">
                    {dmTargetId
                      ? "No direct messages yet."
                      : "Share links, small files, or notes with everyone in the room."}
                  </p>
                ) : (
                  visibleMessages.map((m) => {
                    const safeFile = m.file ? sanitizeChatFileAttachment(m.file) : undefined;
                    return (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-[10px] p-2.5 text-[13px]",
                        m.targetId
                          ? "bg-amber/10 shadow-[inset_0_0_0_1px_rgba(245,185,66,0.3)]"
                          : m.self
                          ? "bg-studio-raised/85 shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                          : "bg-studio-surface/85 shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-studio-muted">
                        <span className="font-medium text-studio-secondary truncate">
                          {m.self ? "You" : m.sender}
                          {m.targetId ? ` → ${m.targetName || "Private"}` : ""}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {new Date(m.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-studio-text">
                        {renderSafeLinks(m.text)}
                      </p>
                      {safeFile && (
                        <a
                          href={safeFile.dataUrl}
                          download={safeFile.name}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-[7px] bg-studio-deep/75 px-2.5 py-1.5 text-[11.5px] text-signal hover:underline"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {safeFile.name} ({Math.round(safeFile.size / 1024)} KB)
                        </a>
                      )}
                    </div>
                    );
                  })
                )}
              </div>

              {fileError && (
                <p className="px-3 pb-1 text-[11px] text-danger">{fileError}</p>
              )}

              <form
                onSubmit={handleChatSubmit}
                className="flex items-center gap-1.5 border-t border-hairline p-2.5"
              >
                {allowFileSharing && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      aria-label="Attach file"
                      title="Share file (max 180 KB)"
                      className="glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] cursor-pointer"
                    >
                      <FileUp className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </>
                )}
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={dmTargetId ? "Private message..." : "Write a message..."}
                  className="h-9 flex-1 min-w-0 rounded-[8px] bg-studio-deep/80 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  aria-label="Send message"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-studio-text text-studio-deep disabled:opacity-40 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" strokeWidth={1.8} />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* PEOPLE & HOST / CO-HOST CONTROLS */}
      {drawer === "people" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 studio-scroll">
          {isModerator && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void onMuteAll()}
                className="glass-control h-8 rounded-[7px] text-[11.5px] font-medium cursor-pointer"
              >
                Mute all
              </button>
              <button
                type="button"
                onClick={() => void onRequestUnmuteAll()}
                className="glass-control h-8 rounded-[7px] text-[11.5px] font-medium cursor-pointer"
              >
                Ask all unmute
              </button>
              {raisedHands.size > 0 && (
                <button
                  type="button"
                  onClick={() => void onLowerAllHands()}
                  className="col-span-2 rounded-[7px] bg-amber/15 h-8 text-[11.5px] font-medium text-amber cursor-pointer"
                >
                  Lower all hands ({raisedHands.size})
                </button>
              )}
            </div>
          )}

          {isModerator && waitingQueue.length > 0 && (
            <div className="rounded-[10px] bg-studio-deep/75 p-2.5 shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
              <p className="font-mono text-[11px] text-signal">
                Waiting room ({waitingQueue.length})
              </p>
              <div className="mt-2 space-y-1.5">
                {waitingQueue.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-[8px] bg-studio-raised/70 px-2.5 py-1.5"
                  >
                    <span className="truncate text-[12.5px]">{entry.name}</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => void onWaitingDecision(entry.id, "admitted")}
                        className="rounded-[6px] bg-signal-dim px-2 py-0.5 text-[11px] font-medium text-signal cursor-pointer"
                      >
                        Admit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onWaitingDecision(entry.id, "denied")}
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

          <div className="space-y-1.5">
            {participants.map((p) => {
              const pName = getName(p);
              const isLocal = p instanceof LocalParticipant;
              const pHand = raisedHands.has(p.identity);
              const isPeerCoHost = coHostIds.has(p.identity);
              const isSpeaking = activeSpeakers.has(p.identity);
              const camOn = p.isCameraEnabled;
              const micOn = p.isMicrophoneEnabled;
              return (
                <div
                  key={p.identity}
                  className={cn(
                    "rounded-[10px] p-2.5 space-y-2 transition-shadow",
                    isSpeaking
                      ? "bg-signal-dim/35 shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                      : "bg-studio-surface/65 shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar
                        name={pName}
                        src={avatarUrls[p.identity]}
                        color={avatarColors[p.identity]}
                        size="xs"
                        speaking={isSpeaking}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[12.5px] font-medium text-studio-text">
                            {pName} {isLocal ? "(You)" : ""}
                          </p>
                          {isSpeaking && micOn && (
                            <VoiceWave
                              active
                              level={audioLevels[p.identity] ?? 0}
                              size="sm"
                            />
                          )}
                        </div>
                        {(isPeerCoHost || (isLocal && role === "host")) && (
                          <p className="text-[10px] font-mono text-signal">
                            {isLocal && role === "host" ? "Host" : "Co-Host"}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {pHand && (
                        <span title="Hand raised">
                          <Hand className="h-3.5 w-3.5 text-amber" />
                        </span>
                      )}
                      <span title={camOn ? "Camera on" : "Camera off"}>
                        {camOn ? (
                          <Video className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                        ) : (
                          <VideoOff className="h-3.5 w-3.5 text-studio-muted" strokeWidth={1.7} />
                        )}
                      </span>
                      <span title={micOn ? "Microphone on" : "Microphone muted"}>
                        {micOn ? (
                          <Mic
                            className={cn(
                              "h-3.5 w-3.5",
                              isSpeaking ? "text-signal" : "text-studio-secondary"
                            )}
                            strokeWidth={1.7}
                          />
                        ) : (
                          <MicOff className="h-3.5 w-3.5 text-danger" strokeWidth={1.7} />
                        )}
                      </span>
                    </div>
                  </div>

                  {!isLocal && (
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDmTargetId(p.identity);
                          setDrawer("chat");
                        }}
                        className="glass-control inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                      >
                        <MessageSquare className="h-3 w-3" />
                        Message
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePin(p.identity)}
                        className="glass-control inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                      >
                        <Pin className="h-3 w-3" />
                        {pinnedId === p.identity ? "Unpin" : "Pin"}
                      </button>

                      {isModerator && (
                        <>
                          {p.isMicrophoneEnabled ? (
                            <button
                              type="button"
                              onClick={() => void onMuteOne(p.identity)}
                              className="glass-control inline-flex h-6 items-center rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                            >
                              Mute
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void onRequestUnmute(p.identity)}
                              className="glass-control inline-flex h-6 items-center rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                            >
                              Ask unmute
                            </button>
                          )}

                          {role === "host" && (
                            <button
                              type="button"
                              onClick={() => void onToggleCoHost(p.identity)}
                              className="glass-control inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                            >
                              <Shield className="h-3 w-3 text-signal" />
                              {isPeerCoHost ? "Remove co-host" : "Make co-host"}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void onPromoteSpeaker(p.identity)}
                            className="glass-control inline-flex h-6 items-center rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                            title="Allow speaking in webinar mode"
                          >
                            Stage +
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDemoteSpeaker(p.identity)}
                            className="glass-control inline-flex h-6 items-center rounded-[6px] px-2 text-[10.5px] cursor-pointer"
                            title="Move to listener"
                          >
                            Stage −
                          </button>

                          <button
                            type="button"
                            onClick={() => void onKick(p.identity)}
                            aria-label={`Remove ${pName}`}
                            title="Kick / remove from call"
                            className="inline-flex h-6 items-center gap-1 rounded-[6px] bg-danger-soft px-2 text-[10.5px] text-danger cursor-pointer"
                          >
                            <UserMinus className="h-3 w-3" />
                            Kick
                          </button>

                          {role === "host" && (
                            <button
                              type="button"
                              onClick={() => void onBan(p.identity, pName)}
                              aria-label={`Ban ${pName}`}
                              title="Ban from rejoining this meeting (Host only)"
                              className="inline-flex h-6 items-center gap-1 rounded-[6px] bg-danger px-2 text-[10.5px] font-medium text-white cursor-pointer"
                            >
                              <Ban className="h-3 w-3" />
                              Ban
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {role === "host" && bannedEntries.length > 0 && (
            <div className="rounded-[10px] bg-danger-soft/35 p-2.5 shadow-[inset_0_0_0_1px_rgba(229,72,77,0.3)] space-y-2">
              <p className="font-mono text-[11px] text-danger">
                Banned from room ({bannedEntries.length})
              </p>
              <div className="space-y-1.5">
                {bannedEntries.map((entry, idx) => (
                  <div
                    key={`${entry.email || entry.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-[8px] bg-studio-deep/75 px-2.5 py-1.5 text-[12px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-studio-text">{entry.name}</p>
                      {entry.email && (
                        <p className="truncate font-mono text-[10px] text-studio-muted">
                          {entry.email}
                        </p>
                      )}
                    </div>
                    {onUnban && (
                      <button
                        type="button"
                        onClick={() =>
                          void onUnban({ email: entry.email, name: entry.name })
                        }
                        className="glass-control shrink-0 rounded-[6px] px-2 py-1 text-[10.5px] font-medium text-signal cursor-pointer"
                      >
                        Unban
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TRANSCRIPT & MULTILINGUAL AI SUMMARY */}
      {drawer === "transcript" && (
        <div className="flex flex-1 flex-col overflow-hidden p-3 gap-2.5">
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onToggleCaptions}
              className={cn(
                "flex-1 h-8 rounded-[8px] text-[12px] font-medium cursor-pointer",
                captionsOn
                  ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                  : "glass-control"
              )}
            >
              {captionsOn ? "Stop transcript" : "Start live transcript"}
            </button>
            <button
              type="button"
              disabled={summaryLoading || transcript.length === 0}
              onClick={() => void onGenerateSummary()}
              className="inline-flex h-8 items-center gap-1 rounded-[8px] bg-studio-text px-2.5 text-[11.5px] font-medium text-studio-deep disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {summaryLoading ? "Summarizing..." : "AI Summary"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <label className="space-y-1">
              <span className="block font-mono text-[10px] text-studio-muted">
                Speech language
              </span>
              <select
                value={transcriptLang}
                onChange={(e) => onTranscriptLangChange(e.target.value)}
                aria-label="Speech recognition language"
                className="h-7 w-full rounded-[7px] bg-studio-deep/85 px-2 text-[11.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
              >
                {TRANSCRIPT_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel ? `${l.label} (${l.nativeLabel})` : l.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block font-mono text-[10px] text-studio-muted">
                Summary language
              </span>
              <select
                value={summaryLang}
                onChange={(e) => onSummaryLangChange(e.target.value)}
                aria-label="AI summary output language"
                className="h-7 w-full rounded-[7px] bg-studio-deep/85 px-2 text-[11.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
              >
                {SUMMARY_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel ? `${l.label} (${l.nativeLabel})` : l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {transcriptStatus && (
            <p className="flex items-center gap-1.5 rounded-[7px] bg-studio-deep/65 px-2.5 py-1 font-mono text-[10.5px] text-studio-secondary">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full shrink-0",
                  captionsOn ? "bg-signal animate-pulse" : "bg-amber"
                )}
              />
              <span className="truncate">{transcriptStatus}</span>
            </p>
          )}

          <input
            type="search"
            value={transcriptQuery}
            onChange={(e) => setTranscriptQuery(e.target.value)}
            placeholder="Search transcript..."
            className="h-8 rounded-[8px] bg-studio-deep/80 px-2.5 text-[12.5px] shadow-[inset_0_0_0_1px_var(--line-subtle)]"
          />

          <div className="flex-1 space-y-2 overflow-y-auto studio-scroll">
            {filteredTranscript.length === 0 && !interimCaption ? (
              <p className="text-[12.5px] text-studio-muted">
                Pick your language (or keep Auto) and start live transcript for instant word-by-word captions in 30+ languages.
              </p>
            ) : (
              <>
                {filteredTranscript.map((l, i) => (
                  <div
                    key={`${l.timestamp}-${i}`}
                    className="rounded-[9px] bg-studio-surface/75 p-2.5 text-[12.5px]"
                  >
                    <div className="flex justify-between text-[10.5px] text-studio-muted">
                      <span className="font-medium text-signal">{l.speaker}</span>
                      <span className="font-mono">
                        {new Date(l.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-studio-text">{l.text}</p>
                  </div>
                ))}
                {interimCaption && (
                  <div className="rounded-[9px] bg-signal-dim/40 p-2.5 text-[12.5px] shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
                    <div className="flex items-center gap-1.5 text-[10.5px] text-signal">
                      <span className="h-1.5 w-1.5 rounded-full bg-signal animate-pulse" />
                      <span className="font-medium">{interimCaption.speaker} (live)</span>
                    </div>
                    <p className="mt-1 italic text-studio-secondary">
                      {interimCaption.text}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5 border-t border-hairline pt-2.5">
            <button
              type="button"
              onClick={async () => {
                const txt = transcript.map((l) => `${l.speaker}: ${l.text}`).join("\n");
                await navigator.clipboard.writeText(txt);
                setCopiedTx(true);
                window.setTimeout(() => setCopiedTx(false), 1500);
              }}
              className="glass-control inline-flex h-8 items-center justify-center gap-1 rounded-[7px] text-[11px] cursor-pointer"
            >
              {copiedTx ? <Check className="h-3 w-3 text-signal" /> : <Copy className="h-3 w-3" />}
              Copy
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${room}-transcript.txt`,
                  transcript.map((l) => `[${new Date(l.timestamp).toISOString()}] ${l.speaker}: ${l.text}`).join("\n")
                )
              }
              className="glass-control h-8 rounded-[7px] text-[11px] cursor-pointer"
            >
              .TXT
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile(`${room}-captions.srt`, toSrt(transcript))}
              className="glass-control h-8 rounded-[7px] text-[11px] cursor-pointer"
            >
              .SRT
            </button>
            <button
              type="button"
              onClick={onClearTranscript}
              disabled={transcript.length === 0}
              className="glass-control h-8 rounded-[7px] text-[11px] text-studio-muted hover:text-danger disabled:opacity-40 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* POLLS */}
      {drawer === "polls" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 studio-scroll">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const opts = pollOpts
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean);
              if (!pollQ.trim() || opts.length < 2) return;
              await onCreatePoll(pollQ.trim(), opts);
              setPollQ("");
              setPollOpts("Yes\nNo");
            }}
            className="rounded-[10px] bg-studio-deep/65 p-3 space-y-2 shadow-[inset_0_0_0_1px_var(--line-subtle)]"
          >
            <input
              type="text"
              value={pollQ}
              onChange={(e) => setPollQ(e.target.value)}
              placeholder="Ask a live poll question..."
              className="h-8 w-full rounded-[7px] bg-studio-surface px-2.5 text-[12.5px]"
            />
            <textarea
              rows={2}
              value={pollOpts}
              onChange={(e) => setPollOpts(e.target.value)}
              placeholder="One option per line"
              className="w-full rounded-[7px] bg-studio-surface p-2 text-[12px]"
            />
            <button
              type="submit"
              className="h-8 w-full rounded-[7px] bg-studio-text text-[12px] font-medium text-studio-deep cursor-pointer"
            >
              Launch poll
            </button>
          </form>

          {polls.length === 0 ? (
            <p className="text-[12.5px] text-studio-muted">No polls yet.</p>
          ) : (
            polls.map((poll) => {
              const total = poll.options.reduce((acc, o) => acc + o.votes.length, 0);
              return (
                <div
                  key={poll.id}
                  className="rounded-[10px] bg-studio-surface/80 p-3 space-y-2 shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13px] font-medium">{poll.question}</p>
                    {isModerator && !poll.closed && (
                      <button
                        type="button"
                        onClick={() => void onClosePoll(poll.id)}
                        className="text-[10.5px] text-amber cursor-pointer shrink-0"
                      >
                        End
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {poll.options.map((opt) => {
                      const pct = total > 0 ? Math.round((opt.votes.length / total) * 100) : 0;
                      const voted = opt.votes.includes(localIdentity);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={poll.closed}
                          onClick={() => void onVotePoll(poll.id, opt.id)}
                          className={cn(
                            "relative w-full overflow-hidden rounded-[7px] px-2.5 py-1.5 text-left text-[12px] cursor-pointer disabled:cursor-default shadow-[inset_0_0_0_1px_var(--line-subtle)]",
                            voted && "shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                          )}
                        >
                          <span
                            className="absolute inset-y-0 left-0 bg-signal-dim transition-[width] duration-300"
                            style={{ width: `${pct}%` }}
                          />
                          <span className="relative flex justify-between gap-2">
                            <span>{opt.text}</span>
                            <span className="font-mono tabular-nums text-studio-muted">
                              {opt.votes.length} ({pct}%)
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10.5px] text-studio-muted">
                    {total} vote(s) {poll.closed ? "· Closed" : ""}
                  </p>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Q&A */}
      {drawer === "qa" && (
        <div className="flex flex-1 flex-col overflow-hidden p-3 gap-2.5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!qaInput.trim()) return;
              await onAskQuestion(qaInput.trim());
              setQaInput("");
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={qaInput}
              onChange={(e) => setQaInput(e.target.value)}
              placeholder="Ask a question..."
              className="h-9 flex-1 rounded-[8px] bg-studio-deep/80 px-2.5 text-[12.5px] shadow-[inset_0_0_0_1px_var(--line-subtle)]"
            />
            <button
              type="submit"
              className="h-9 rounded-[8px] bg-studio-text px-3 text-[12px] font-medium text-studio-deep cursor-pointer"
            >
              Ask
            </button>
          </form>

          <div className="flex-1 space-y-2 overflow-y-auto studio-scroll">
            {qaItems.length === 0 ? (
              <p className="text-[12.5px] text-studio-muted">
                Participants can post and upvote questions here.
              </p>
            ) : (
              [...qaItems]
                .sort((a, b) => b.upvotes.length - a.upvotes.length)
                .map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "rounded-[10px] p-2.5 text-[12.5px] space-y-1.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]",
                      item.answered ? "bg-signal-dim/30" : "bg-studio-surface/75"
                    )}
                  >
                    <p className="text-studio-text">{item.text}</p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-studio-muted">
                      <span>{item.sender}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onUpvoteQa(item.id)}
                          className="glass-control inline-flex h-6 items-center gap-1 rounded-[6px] px-1.5 font-mono cursor-pointer"
                        >
                          <ThumbsUp className="h-3 w-3 text-signal" />
                          {item.upvotes.length}
                        </button>
                        {isModerator && (
                          <>
                            <button
                              type="button"
                              onClick={() => void onAnswerQa(item.id)}
                              className="glass-control h-6 rounded-[6px] px-1.5 cursor-pointer"
                            >
                              {item.answered ? "Reopen" : "Answered"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteQa(item.id)}
                              aria-label="Delete question"
                              className="text-studio-muted hover:text-danger cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* BREAKOUT ROOMS */}
      {drawer === "breakout" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 studio-scroll">
          {inBreakout && (
            <button
              type="button"
              onClick={onLeaveBreakout}
              className="h-9 w-full rounded-[9px] bg-signal-dim text-[12.5px] font-medium text-signal cursor-pointer shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
            >
              ← Return to Main Room ({parentRoom})
            </button>
          )}

          {isModerator && (
            <div className="rounded-[10px] bg-studio-deep/65 p-3 space-y-2.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-studio-secondary">Sub-rooms</span>
                <select
                  value={boCount}
                  onChange={(e) => setBoCount(Number(e.target.value))}
                  className="rounded-[6px] bg-studio-surface px-2 py-1 text-[12px]"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} rooms
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void onCreateBreakouts(boCount)}
                className="h-8 w-full rounded-[7px] bg-studio-text text-[12px] font-medium text-studio-deep cursor-pointer"
              >
                Auto-split participants
              </button>
              {breakoutRooms.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => void onToggleBreakoutOpen(!breakoutOpen)}
                    className="glass-control h-8 w-full rounded-[7px] text-[12px] font-medium cursor-pointer"
                  >
                    {breakoutOpen ? "Close all breakout rooms" : "Open all breakout rooms"}
                  </button>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={boMsg}
                      onChange={(e) => setBoMsg(e.target.value)}
                      placeholder="Broadcast message..."
                      className="h-8 flex-1 rounded-[7px] bg-studio-surface px-2 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!boMsg.trim()) return;
                        void onBroadcastBreakout(boMsg.trim());
                        setBoMsg("");
                      }}
                      className="glass-control h-8 rounded-[7px] px-2.5 text-[11.5px] cursor-pointer"
                    >
                      Send
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {breakoutRooms.length === 0 ? (
            <p className="text-[12.5px] text-studio-muted">
              No breakout rooms created yet. Hosts and co-hosts can split participants into separate LiveKit sub-rooms.
            </p>
          ) : (
            <div className="space-y-2">
              {breakoutRooms.map((bo) => (
                <div
                  key={bo.slug}
                  className="rounded-[10px] bg-studio-surface/75 p-3 space-y-2 shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-medium">{bo.name}</p>
                    <span className="font-mono text-[10.5px] text-studio-muted">
                      {bo.members.length} assigned
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={!breakoutOpen && !isModerator}
                    onClick={() => onJoinBreakout(bo.slug)}
                    className="glass-control h-8 w-full rounded-[7px] text-[12px] cursor-pointer disabled:opacity-40"
                  >
                    {room === bo.slug ? "Current room" : `Join ${bo.name}`}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SOUNDBOARD */}
      {drawer === "sounds" && (
        <div className="flex-1 space-y-4 overflow-y-auto p-3 studio-scroll">
          <div>
            <div className="flex items-center justify-between text-[12px] text-studio-secondary">
              <span>Volume</span>
              <span className="font-mono">{Math.round(soundVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={soundVol}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setSoundVol(v);
                studioSound.setVolume(v);
              }}
              className="mt-1.5 w-full accent-[#2dd4bf]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SOUNDBOARD_ITEMS.map((item) => (
              <button
                key={item.sound}
                type="button"
                onClick={() => void onPlaySoundFx(item.sound)}
                className="glass-control flex h-12 flex-col items-center justify-center rounded-[10px] text-[12px] font-medium cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5 text-signal mb-0.5" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <p className="text-[11.5px] text-studio-muted">
            Sound effects play subtly for everyone in the meeting who has Sound ON.
          </p>
        </div>
      )}
    </aside>
  );
}
