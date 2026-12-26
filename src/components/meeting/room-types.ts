import type { Participant } from "livekit-client";
import type { BoardStroke } from "@/components/meeting/whiteboard-overlay";
import type { StudioSound } from "@/lib/sounds";

export type RoomRole = "host" | "cohost" | "participant";

export type ChatFileAttachment = {
  name: string;
  size: number;
  mime: string;
  dataUrl: string;
};

const BLOCKED_ATTACHMENT_MIME_PARTS = [
  "html",
  "svg",
  "javascript",
  "ecmascript",
  "xml",
];

const MAX_ATTACHMENT_DATA_URL_CHARS = 400_000;

/**
 * Validates an attachment received over the LiveKit data channel so a hostile
 * peer can't inject a `javascript:`/`data:text/html` link into the chat UI.
 */
export function sanitizeChatFileAttachment(input: unknown): ChatFileAttachment | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Partial<ChatFileAttachment>;
  if (
    typeof raw.name !== "string" ||
    typeof raw.mime !== "string" ||
    typeof raw.dataUrl !== "string"
  ) {
    return undefined;
  }
  const dataUrl = raw.dataUrl;
  if (dataUrl.length > MAX_ATTACHMENT_DATA_URL_CHARS) return undefined;
  const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,[a-z0-9+/=\s]+$/i.exec(dataUrl);
  if (!match) return undefined;
  const mime = raw.mime.trim().toLowerCase() || match[1].toLowerCase();
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime)) return undefined;
  if (BLOCKED_ATTACHMENT_MIME_PARTS.some((part) => mime.includes(part))) {
    return undefined;
  }
  if (BLOCKED_ATTACHMENT_MIME_PARTS.some((part) => match[1].toLowerCase().includes(part))) {
    return undefined;
  }
  const size =
    typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size >= 0
      ? Math.min(raw.size, MAX_ATTACHMENT_DATA_URL_CHARS)
      : Math.floor((dataUrl.length * 3) / 4);
  return {
    name: raw.name.trim().slice(0, 120) || "Attachment",
    size,
    mime,
    dataUrl,
  };
}

export type ChatMessage = {
  id: string;
  sender: string;
  senderId: string;
  targetId?: string | null; // null/undefined = Everyone, else DM recipient identity
  targetName?: string | null;
  text: string;
  timestamp: number;
  self?: boolean;
  file?: ChatFileAttachment;
};

export type PollItem = {
  id: string;
  question: string;
  options: Array<{ id: string; text: string; votes: string[] }>;
  createdBy: string;
  closed: boolean;
  createdAt: number;
};

export type QaItem = {
  id: string;
  sender: string;
  text: string;
  upvotes: string[];
  answered: boolean;
  createdAt: number;
};

export type BreakoutRoom = {
  id: number;
  name: string;
  slug: string;
  members: string[]; // participant identities
};

export type TranscriptEntry = {
  speaker: string;
  text: string;
  timestamp: number;
};

export type SummaryData = {
  overview: string;
  highlights: string[];
  actionItems: string[];
  provider: string;
};

export type DataPayload =
  | {
      type: "chat";
      id: string;
      sender: string;
      senderId: string;
      targetId?: string | null;
      targetName?: string | null;
      text: string;
      timestamp: number;
      file?: ChatFileAttachment;
    }
  | { type: "hand"; identity: string; raised: boolean; sender: string }
  | { type: "lower_all_hands" }
  | { type: "reaction"; id: string; sender: string; symbol: string }
  | { type: "wb_stroke"; stroke: BoardStroke }
  | { type: "wb_snapshot"; strokes: BoardStroke[] }
  | { type: "wb_clear" }
  | {
      type: "wb_presence";
      identity: string;
      name: string;
      color: string;
      active: boolean;
      timestamp: number;
    }
  | {
      type: "host_transfer";
      fromId: string;
      fromName: string;
      toId: string;
      toName: string;
    }
  | { type: "caption"; sender: string; text: string; timestamp: number }
  | {
      type: "rename";
      identity: string;
      newName: string;
      avatarColor?: string;
      avatarUrl?: string | null;
      overlay?: string;
      virtualBg?: string;
    }
  | { type: "poll_create"; poll: PollItem }
  | { type: "poll_vote"; pollId: string; optionId: string; voterId: string }
  | { type: "poll_close"; pollId: string }
  | { type: "qa_create"; item: QaItem }
  | { type: "qa_upvote"; id: string; voterId: string }
  | { type: "qa_answer"; id: string }
  | { type: "qa_delete"; id: string }
  | { type: "sound_fx"; sound: StudioSound; sender: string }
  | { type: "cohost_update"; identity: string; isCoHost: boolean }
  | { type: "mute_request"; targetId?: string | null; from: string }
  | { type: "unmute_request"; targetId?: string | null; from: string }
  | { type: "screen_lock"; locked: boolean; from: string }
  | { type: "kick_notice"; targetId: string; from: string }
  | { type: "ban_notice"; targetId: string; from: string }
  | { type: "end_meeting"; from: string }
  | { type: "breakout_state"; rooms: BreakoutRoom[]; open: boolean; announcement?: string }
  | { type: "notes_sync"; notes: string };

export type DrawerTab =
  | "chat"
  | "people"
  | "transcript"
  | "polls"
  | "qa"
  | "breakout"
  | "sounds";

export type ParticipantItemProps = {
  participant: Participant;
  isLocal: boolean;
  displayName: string;
  isCoHost: boolean;
  handRaised: boolean;
  pinned: boolean;
};
