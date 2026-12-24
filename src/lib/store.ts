import fs from "fs";
import path from "path";
import crypto from "crypto";

export type UserRole = "user" | "admin";

export type UserRecord = {
  id: string;
  email: string;
  name: string;
  role?: UserRole;
  passwordHash: string | null;
  emailVerifiedAt: string | null;
  avatarUrl: string | null;
  providers: Array<{ provider: "google" | "github"; providerAccountId: string }>;
  twoFactorEnabled: boolean;
  twoFactorSecret: string | null;
  recoveryCodeHashes: string[];
  createdAt: string;
  updatedAt: string;
};

export type PasskeyCredentialRecord = {
  id: string;
  userId: string;
  credentialId: string; // base64url
  publicKeySpkiBase64: string; // DER SPKI base64
  algorithm: number; // -7 ES256, -257 RS256
  counter: number;
  label: string;
  transports?: string[];
  createdAt: string;
  lastUsedAt: string | null;
};

export type SessionRecord = {
  id: string;
  tokenHash: string;
  userId: string;
  expiresAt: string;
  userAgent: string | null;
  createdAt: string;
};

export type TokenPurpose =
  | "email_otp"
  | "password_reset"
  | "two_factor_challenge"
  | "passkey_register"
  | "passkey_login";

export type VerificationTokenRecord = {
  id: string;
  email: string;
  purpose: TokenPurpose;
  codeHash: string;
  expiresAt: string;
  consumed: boolean;
  createdAt: string;
};

export type MeetingRecurrence = "none" | "daily" | "weekly" | "monthly";

export type MeetingRecord = {
  id: string;
  roomCode: string;
  title: string;
  description: string | null;
  hostId: string;
  mode: "meeting" | "webinar";
  scheduledAt: string | null;
  durationMinutes?: number;
  timezone?: string;
  recurrence?: MeetingRecurrence;
  coHostEmails?: string[];
  waitingRoom: boolean;
  locked: boolean;
  screenShareLocked?: boolean;
  muteOnEntry?: boolean;
  autoRecord?: boolean;
  allowFileSharing?: boolean;
  allowPolls?: boolean;
  passcodeHash?: string | null;
  bannedEntries?: Array<{
    identity?: string;
    email?: string;
    name: string;
    bannedAt: string;
  }>;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WaitingEntry = {
  id: string;
  roomCode: string;
  name: string;
  status: "waiting" | "admitted" | "denied";
  requestedAt: string;
};

export type RecordingRecord = {
  id: string;
  roomCode: string;
  hostId: string;
  title: string;
  egressId: string | null;
  url: string | null;
  storage?: "b2" | "local";
  status: "recording" | "ready" | "failed";
  createdAt: string;
};

export type SummaryRecord = {
  id: string;
  hostId: string;
  roomCode: string;
  title: string;
  overview: string;
  highlights: string[];
  actionItems: string[];
  transcriptText?: string;
  transcriptCount: number;
  provider: string;
  createdAt: string;
};

export type NotificationRecord = {
  id: string;
  userId: string;
  type: "meeting" | "cohost" | "recording" | "summary" | "security" | "system";
  title: string;
  message: string;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export type ActivityLogRecord = {
  id: string;
  userId: string;
  category: "meeting" | "auth" | "security" | "recording" | "summary" | "cohost";
  action: string;
  detail: string;
  roomCode: string | null;
  createdAt: string;
};

type StoreData = {
  users: UserRecord[];
  passkeys: PasskeyCredentialRecord[];
  sessions: SessionRecord[];
  tokens: VerificationTokenRecord[];
  meetings: MeetingRecord[];
  waitingRoom: WaitingEntry[];
  recordings: RecordingRecord[];
  summaries: SummaryRecord[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLogRecord[];
};

const DATA_DIR = path.join(process.cwd(), ".meetat-data");
const STORE_FILE = path.join(DATA_DIR, "store.json");

const EMPTY_STORE: StoreData = {
  users: [],
  passkeys: [],
  sessions: [],
  tokens: [],
  meetings: [],
  waitingRoom: [],
  recordings: [],
  summaries: [],
  notifications: [],
  activityLogs: [],
};

function readStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_FILE)) {
      return { ...EMPTY_STORE };
    }
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return {
      users: parsed.users ?? [],
      passkeys: parsed.passkeys ?? [],
      sessions: parsed.sessions ?? [],
      tokens: parsed.tokens ?? [],
      meetings: parsed.meetings ?? [],
      waitingRoom: parsed.waitingRoom ?? [],
      recordings: parsed.recordings ?? [],
      summaries: parsed.summaries ?? [],
      notifications: parsed.notifications ?? [],
      activityLogs: parsed.activityLogs ?? [],
    };
  } catch {
    return { ...EMPTY_STORE };
  }
}

function writeStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const trimmed: StoreData = {
    ...data,
    notifications: data.notifications.slice(-400),
    activityLogs: data.activityLogs.slice(-600),
  };
  const tmp = `${STORE_FILE}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(trimmed, null, 2), "utf8");
  fs.renameSync(tmp, STORE_FILE);
}

export function newId(): string {
  return crypto.randomUUID();
}

export function getPublicUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role ?? "user",
    emailVerified: Boolean(user.emailVerifiedAt),
    avatarUrl: user.avatarUrl,
    twoFactorEnabled: user.twoFactorEnabled,
    providers: user.providers.map((p) => p.provider),
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  };
}

export const db = {
  findUserByEmail(email: string): UserRecord | undefined {
    const clean = email.trim().toLowerCase();
    return readStore().users.find((u) => u.email === clean);
  },

  findUserById(id: string): UserRecord | undefined {
    return readStore().users.find((u) => u.id === id);
  },

  findUserByProvider(
    provider: "google" | "github",
    providerAccountId: string
  ): UserRecord | undefined {
    return readStore().users.find((u) =>
      u.providers.some(
        (p) => p.provider === provider && p.providerAccountId === providerAccountId
      )
    );
  },

  createUser(input: Omit<UserRecord, "id" | "createdAt" | "updatedAt">): UserRecord {
    const store = readStore();
    const now = new Date().toISOString();
    const cleanEmail = input.email.trim().toLowerCase();
    const envAdmin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const computedRole: UserRole =
      input.role ??
      ((envAdmin && cleanEmail === envAdmin) || (!envAdmin && store.users.length === 0)
        ? "admin"
        : "user");

    const user: UserRecord = {
      ...input,
      role: computedRole,
      email: cleanEmail,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(user);
    writeStore(store);
    return user;
  },

  updateUser(id: string, patch: Partial<UserRecord>): UserRecord | null {
    const store = readStore();
    const idx = store.users.findIndex((u) => u.id === id);
    if (idx === -1) return null;
    store.users[idx] = {
      ...store.users[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    return store.users[idx];
  },

  // Passkeys (WebAuthn)
  listPasskeysByUser(userId: string): PasskeyCredentialRecord[] {
    return readStore()
      .passkeys.filter((p) => p.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  findPasskeyByCredentialId(credentialId: string): PasskeyCredentialRecord | undefined {
    return readStore().passkeys.find((p) => p.credentialId === credentialId);
  },

  createPasskey(
    input: Omit<PasskeyCredentialRecord, "id" | "createdAt" | "lastUsedAt">
  ): PasskeyCredentialRecord {
    const store = readStore();
    const rec: PasskeyCredentialRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    store.passkeys.push(rec);
    writeStore(store);
    return rec;
  },

  updatePasskeyCounter(id: string, counter: number): void {
    const store = readStore();
    const idx = store.passkeys.findIndex((p) => p.id === id);
    if (idx === -1) return;
    store.passkeys[idx].counter = counter;
    store.passkeys[idx].lastUsedAt = new Date().toISOString();
    writeStore(store);
  },

  deletePasskey(id: string, userId: string): boolean {
    const store = readStore();
    const before = store.passkeys.length;
    store.passkeys = store.passkeys.filter((p) => !(p.id === id && p.userId === userId));
    if (store.passkeys.length === before) return false;
    writeStore(store);
    return true;
  },

  createSession(input: Omit<SessionRecord, "id" | "createdAt">): SessionRecord {
    const store = readStore();
    const session: SessionRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    store.sessions.push(session);
    writeStore(store);
    return session;
  },

  findSessionByTokenHash(tokenHash: string): SessionRecord | undefined {
    const store = readStore();
    const session = store.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return undefined;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      return undefined;
    }
    return session;
  },

  deleteSessionByTokenHash(tokenHash: string): void {
    const store = readStore();
    store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
    writeStore(store);
  },

  createToken(
    input: Omit<VerificationTokenRecord, "id" | "createdAt" | "consumed">
  ): VerificationTokenRecord {
    const store = readStore();
    const email = input.email.trim().toLowerCase();
    store.tokens = store.tokens.map((t) =>
      t.email === email && t.purpose === input.purpose ? { ...t, consumed: true } : t
    );
    const rec: VerificationTokenRecord = {
      ...input,
      email,
      id: newId(),
      consumed: false,
      createdAt: new Date().toISOString(),
    };
    store.tokens.push(rec);
    writeStore(store);
    return rec;
  },

  consumeMatchingToken(
    email: string,
    purpose: TokenPurpose,
    codeHash: string
  ): boolean {
    const store = readStore();
    const clean = email.trim().toLowerCase();
    const now = Date.now();
    const idx = store.tokens.findIndex(
      (t) =>
        t.email === clean &&
        t.purpose === purpose &&
        !t.consumed &&
        t.codeHash === codeHash &&
        new Date(t.expiresAt).getTime() > now
    );
    if (idx === -1) return false;
    store.tokens[idx].consumed = true;
    writeStore(store);
    return true;
  },

  // Meetings
  listMeetingsByHostOrCoHost(userId: string, email: string): MeetingRecord[] {
    const cleanEmail = email.trim().toLowerCase();
    return readStore()
      .meetings.filter(
        (m) =>
          m.hostId === userId ||
          (m.coHostEmails ?? []).some((c) => c.toLowerCase() === cleanEmail)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  listMeetingsByHost(hostId: string): MeetingRecord[] {
    return readStore()
      .meetings.filter((m) => m.hostId === hostId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  findMeetingByRoomCode(roomCode: string): MeetingRecord | undefined {
    return readStore().meetings.find((m) => m.roomCode === roomCode);
  },

  createMeeting(
    input: Omit<MeetingRecord, "id" | "createdAt" | "updatedAt">
  ): MeetingRecord {
    const store = readStore();
    const now = new Date().toISOString();
    const rec: MeetingRecord = {
      ...input,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    };
    store.meetings.push(rec);
    writeStore(store);
    return rec;
  },

  updateMeeting(roomCode: string, patch: Partial<MeetingRecord>): MeetingRecord | null {
    const store = readStore();
    const idx = store.meetings.findIndex((m) => m.roomCode === roomCode);
    if (idx === -1) return null;
    store.meetings[idx] = {
      ...store.meetings[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    return store.meetings[idx];
  },

  deleteMeeting(id: string, hostId: string): boolean {
    const store = readStore();
    const before = store.meetings.length;
    store.meetings = store.meetings.filter((m) => !(m.id === id && m.hostId === hostId));
    if (store.meetings.length === before) return false;
    writeStore(store);
    return true;
  },

  // Waiting room queue
  listWaitingEntries(roomCode: string): WaitingEntry[] {
    return readStore().waitingRoom.filter((w) => w.roomCode === roomCode);
  },

  upsertWaitingEntry(roomCode: string, id: string, name: string): WaitingEntry {
    const store = readStore();
    const existing = store.waitingRoom.find((w) => w.id === id && w.roomCode === roomCode);
    if (existing) return existing;
    const entry: WaitingEntry = {
      id,
      roomCode,
      name,
      status: "waiting",
      requestedAt: new Date().toISOString(),
    };
    store.waitingRoom.push(entry);
    writeStore(store);
    return entry;
  },

  findWaitingEntry(id: string): WaitingEntry | undefined {
    return readStore().waitingRoom.find((w) => w.id === id);
  },

  setWaitingStatus(
    roomCode: string,
    id: string,
    status: "admitted" | "denied"
  ): WaitingEntry | null {
    const store = readStore();
    const idx = store.waitingRoom.findIndex((w) => w.id === id && w.roomCode === roomCode);
    if (idx === -1) return null;
    store.waitingRoom[idx].status = status;
    writeStore(store);
    return store.waitingRoom[idx];
  },

  // Recordings
  listRecordingsByHost(hostId: string): RecordingRecord[] {
    return readStore()
      .recordings.filter((r) => r.hostId === hostId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  createRecording(input: Omit<RecordingRecord, "id" | "createdAt">): RecordingRecord {
    const store = readStore();
    const rec: RecordingRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    store.recordings.push(rec);
    writeStore(store);
    return rec;
  },

  updateRecordingByEgressId(
    egressId: string,
    patch: Partial<RecordingRecord>
  ): RecordingRecord | null {
    const store = readStore();
    const idx = store.recordings.findIndex((r) => r.egressId === egressId);
    if (idx === -1) return null;
    store.recordings[idx] = { ...store.recordings[idx], ...patch };
    writeStore(store);
    return store.recordings[idx];
  },

  deleteRecording(id: string, hostId: string): boolean {
    const store = readStore();
    const before = store.recordings.length;
    store.recordings = store.recordings.filter(
      (r) => !(r.id === id && r.hostId === hostId)
    );
    if (store.recordings.length === before) return false;
    writeStore(store);
    return true;
  },

  // AI Summaries & Transcripts
  listSummariesByHost(hostId: string): SummaryRecord[] {
    return readStore()
      .summaries.filter((s) => s.hostId === hostId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  createSummary(input: Omit<SummaryRecord, "id" | "createdAt">): SummaryRecord {
    const store = readStore();
    const rec: SummaryRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    store.summaries.push(rec);
    writeStore(store);
    return rec;
  },

  deleteSummary(id: string, hostId: string): boolean {
    const store = readStore();
    const before = store.summaries.length;
    store.summaries = store.summaries.filter(
      (s) => !(s.id === id && s.hostId === hostId)
    );
    if (store.summaries.length === before) return false;
    writeStore(store);
    return true;
  },

  // Notifications
  listNotificationsByUser(userId: string): NotificationRecord[] {
    return readStore()
      .notifications.filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 60);
  },

  createNotification(
    input: Omit<NotificationRecord, "id" | "createdAt" | "read">
  ): NotificationRecord {
    const store = readStore();
    const rec: NotificationRecord = {
      ...input,
      id: newId(),
      read: false,
      createdAt: new Date().toISOString(),
    };
    store.notifications.push(rec);
    writeStore(store);
    return rec;
  },

  markNotificationsRead(userId: string, id?: string): void {
    const store = readStore();
    store.notifications = store.notifications.map((n) =>
      n.userId === userId && (!id || n.id === id) ? { ...n, read: true } : n
    );
    writeStore(store);
  },

  clearNotifications(userId: string): void {
    const store = readStore();
    store.notifications = store.notifications.filter((n) => n.userId !== userId);
    writeStore(store);
  },

  // Activity logs
  listActivityByUser(userId: string): ActivityLogRecord[] {
    return readStore()
      .activityLogs.filter((a) => a.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 120);
  },

  logActivity(input: Omit<ActivityLogRecord, "id" | "createdAt">): ActivityLogRecord {
    const store = readStore();
    const rec: ActivityLogRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    store.activityLogs.push(rec);
    writeStore(store);
    return rec;
  },

  clearActivity(userId: string): void {
    const store = readStore();
    store.activityLogs = store.activityLogs.filter((a) => a.userId !== userId);
    writeStore(store);
  },
};
