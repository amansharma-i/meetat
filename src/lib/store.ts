import crypto from "crypto";
import { getDb } from "@/lib/mongodb";
import type { Collection, Document, Filter, UpdateFilter } from "mongodb";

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
  lastTotpCounter?: number | null;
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
  expiresAtDate?: Date;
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
  expiresAtDate?: Date;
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
  createdAtDate?: Date;
  decidedAt?: string;
};

export type RecordingRecord = {
  id: string;
  roomCode: string;
  hostId: string;
  title: string;
  egressId: string | null;
  url: string | null;
  storageKey?: string | null;
  storage?: "b2" | "local";
  durationSeconds?: number | null;
  sizeBytes?: number | null;
  error?: string | null;
  status: "recording" | "ready" | "failed";
  createdAt: string;
};

export type ClientMeetingRecord = Omit<
  MeetingRecord,
  "passcodeHash" | "bannedEntries"
> & {
  hasPasscode: boolean;
  bannedCount: number;
  bannedEntries?: MeetingRecord["bannedEntries"];
};

export function getPersonalRoomCode(userId: string): string {
  return `pmi-${userId.slice(0, 8).toLowerCase()}`;
}

export function serializeMeetingForUser(
  meeting: MeetingRecord,
  viewerUserId?: string | null
): ClientMeetingRecord {
  const { passcodeHash, bannedEntries, ...rest } = meeting;
  const isHost = Boolean(viewerUserId && viewerUserId === meeting.hostId);
  return {
    ...rest,
    hasPasscode: Boolean(passcodeHash),
    bannedCount: bannedEntries?.length ?? 0,
    ...(isHost ? { bannedEntries: bannedEntries ?? [] } : {}),
  };
}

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

const NO_ID = { projection: { _id: 0 } } as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

async function col<T extends Document = Document>(name: string): Promise<Collection<T>> {
  const db = await getDb();
  return db.collection<T>(name);
}

export const db = {
  async findUserByEmail(email: string): Promise<UserRecord | undefined> {
    const clean = email.trim().toLowerCase();
    const users = await col<UserRecord>("users");
    return (await users.findOne({ email: clean }, NO_ID)) ?? undefined;
  },

  async findUserById(id: string): Promise<UserRecord | undefined> {
    const users = await col<UserRecord>("users");
    return (await users.findOne({ id }, NO_ID)) ?? undefined;
  },

  async findUserByProvider(
    provider: "google" | "github",
    providerAccountId: string
  ): Promise<UserRecord | undefined> {
    const users = await col<UserRecord>("users");
    return (
      (await users.findOne(
        { providers: { $elemMatch: { provider, providerAccountId } } },
        NO_ID
      )) ?? undefined
    );
  },

  async createUser(
    input: Omit<UserRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<UserRecord> {
    const users = await col<UserRecord>("users");
    const now = new Date().toISOString();
    const cleanEmail = input.email.trim().toLowerCase();
    const envAdmin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const userCount = await users.countDocuments();
    const computedRole: UserRole =
      input.role ??
      ((envAdmin && cleanEmail === envAdmin) || (!envAdmin && userCount === 0)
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
    await users.insertOne({ ...user });
    return user;
  },

  async updateUser(
    id: string,
    patch: Partial<UserRecord>
  ): Promise<UserRecord | null> {
    const users = await col<UserRecord>("users");
    const updated = await users.findOneAndUpdate(
      { id },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return updated ?? null;
  },

  // Passkeys (WebAuthn)
  async listPasskeysByUser(userId: string): Promise<PasskeyCredentialRecord[]> {
    const passkeys = await col<PasskeyCredentialRecord>("passkeys");
    return passkeys
      .find({ userId }, NO_ID)
      .sort({ createdAt: -1 })
      .toArray();
  },

  async findPasskeyByCredentialId(
    credentialId: string
  ): Promise<PasskeyCredentialRecord | undefined> {
    const passkeys = await col<PasskeyCredentialRecord>("passkeys");
    return (await passkeys.findOne({ credentialId }, NO_ID)) ?? undefined;
  },

  async createPasskey(
    input: Omit<PasskeyCredentialRecord, "id" | "createdAt" | "lastUsedAt">
  ): Promise<PasskeyCredentialRecord> {
    const passkeys = await col<PasskeyCredentialRecord>("passkeys");
    const rec: PasskeyCredentialRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    };
    await passkeys.insertOne({ ...rec });
    return rec;
  },

  async updatePasskeyCounter(
    id: string,
    expectedCounter: number,
    counter: number
  ): Promise<boolean> {
    const passkeys = await col<PasskeyCredentialRecord>("passkeys");
    const res = await passkeys.updateOne(
      { id, counter: expectedCounter },
      { $set: { counter, lastUsedAt: new Date().toISOString() } }
    );
    return res.modifiedCount > 0;
  },

  async deletePasskey(id: string, userId: string): Promise<boolean> {
    const passkeys = await col<PasskeyCredentialRecord>("passkeys");
    const res = await passkeys.deleteOne({ id, userId });
    return res.deletedCount > 0;
  },

  async createSession(
    input: Omit<SessionRecord, "id" | "createdAt" | "expiresAtDate">
  ): Promise<SessionRecord> {
    const sessions = await col<SessionRecord>("sessions");
    const expiresAtDate = new Date(input.expiresAt);
    const session: SessionRecord = {
      ...input,
      id: newId(),
      expiresAtDate: Number.isNaN(expiresAtDate.getTime())
        ? undefined
        : expiresAtDate,
      createdAt: new Date().toISOString(),
    };
    await sessions.insertOne({ ...session });
    return session;
  },

  async findSessionByTokenHash(
    tokenHash: string
  ): Promise<SessionRecord | undefined> {
    const sessions = await col<SessionRecord>("sessions");
    const session = await sessions.findOne({ tokenHash }, NO_ID);
    if (!session) return undefined;
    if (new Date(session.expiresAt).getTime() < Date.now()) {
      return undefined;
    }
    return session;
  },

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    const sessions = await col<SessionRecord>("sessions");
    await sessions.deleteOne({ tokenHash });
  },

  async deleteSessionsByUserId(userId: string): Promise<void> {
    const sessions = await col<SessionRecord>("sessions");
    await sessions.deleteMany({ userId });
  },

  async createToken(
    input: Omit<
      VerificationTokenRecord,
      "id" | "createdAt" | "consumed" | "expiresAtDate"
    >,
    opts?: { replaceExisting?: boolean }
  ): Promise<VerificationTokenRecord> {
    const tokens = await col<VerificationTokenRecord>("tokens");
    const email = input.email.trim().toLowerCase();
    if (opts?.replaceExisting !== false) {
      await tokens.updateMany(
        { email, purpose: input.purpose, consumed: false },
        { $set: { consumed: true } }
      );
    }
    const expiresAtDate = new Date(input.expiresAt);
    const rec: VerificationTokenRecord = {
      ...input,
      email,
      id: newId(),
      expiresAtDate: Number.isNaN(expiresAtDate.getTime())
        ? undefined
        : expiresAtDate,
      consumed: false,
      createdAt: new Date().toISOString(),
    };
    await tokens.insertOne({ ...rec });
    return rec;
  },

  async findValidToken(
    email: string,
    purpose: TokenPurpose,
    codeHash: string
  ): Promise<VerificationTokenRecord | undefined> {
    const tokens = await col<VerificationTokenRecord>("tokens");
    const clean = email.trim().toLowerCase();
    const now = new Date().toISOString();
    return (
      (await tokens.findOne(
        {
          email: clean,
          purpose,
          consumed: false,
          codeHash,
          expiresAt: { $gt: now },
        },
        NO_ID
      )) ?? undefined
    );
  },

  async consumeTokenById(id: string): Promise<boolean> {
    const tokens = await col<VerificationTokenRecord>("tokens");
    const res = await tokens.updateOne(
      { id, consumed: false },
      { $set: { consumed: true } }
    );
    return res.modifiedCount > 0;
  },

  async consumeMatchingToken(
    email: string,
    purpose: TokenPurpose,
    codeHash: string
  ): Promise<boolean> {
    const tokens = await col<VerificationTokenRecord>("tokens");
    const clean = email.trim().toLowerCase();
    const now = new Date().toISOString();
    const filter: Filter<VerificationTokenRecord> = {
      email: clean,
      purpose,
      consumed: false,
      codeHash,
      expiresAt: { $gt: now },
    };
    const update: UpdateFilter<VerificationTokenRecord> = {
      $set: { consumed: true },
    };
    const res = await tokens.updateOne(filter, update);
    return res.modifiedCount > 0;
  },

  async consumeTokensByEmail(email: string): Promise<void> {
    const tokens = await col<VerificationTokenRecord>("tokens");
    await tokens.updateMany(
      { email: email.trim().toLowerCase(), consumed: false },
      { $set: { consumed: true } }
    );
  },

  async pullRecoveryCodeHash(userId: string, codeHash: string): Promise<boolean> {
    const users = await col<UserRecord>("users");
    const res = await users.updateOne(
      { id: userId, recoveryCodeHashes: codeHash },
      { $pull: { recoveryCodeHashes: codeHash } }
    );
    return res.modifiedCount > 0;
  },

  async consumeTotpStep(userId: string, step: number): Promise<boolean> {
    const users = await col<UserRecord>("users");
    const res = await users.updateOne(
      {
        id: userId,
        $or: [
          { lastTotpCounter: { $exists: false } },
          { lastTotpCounter: null },
          { lastTotpCounter: { $lt: step } },
        ],
      },
      { $set: { lastTotpCounter: step, updatedAt: new Date().toISOString() } }
    );
    return res.modifiedCount > 0;
  },

  // Meetings
  async listMeetingsByHostOrCoHost(
    userId: string,
    email: string
  ): Promise<MeetingRecord[]> {
    const meetings = await col<MeetingRecord>("meetings");
    const cleanEmail = email.trim().toLowerCase();
    return meetings
      .find(
        {
          $or: [
            { hostId: userId },
            {
              coHostEmails: {
                $regex: `^${escapeRegex(cleanEmail)}$`,
                $options: "i",
              },
            },
          ],
        },
        NO_ID
      )
      .sort({ createdAt: -1 })
      .toArray();
  },

  async listMeetingsByHost(hostId: string): Promise<MeetingRecord[]> {
    const meetings = await col<MeetingRecord>("meetings");
    return meetings.find({ hostId }, NO_ID).sort({ createdAt: -1 }).toArray();
  },

  async findMeetingByRoomCode(
    roomCode: string
  ): Promise<MeetingRecord | undefined> {
    const meetings = await col<MeetingRecord>("meetings");
    return (await meetings.findOne({ roomCode }, NO_ID)) ?? undefined;
  },

  async ensurePersonalMeeting(user: {
    id: string;
    name: string;
  }): Promise<MeetingRecord> {
    const roomCode = getPersonalRoomCode(user.id);
    const meetings = await col<MeetingRecord>("meetings");
    const existing = await meetings.findOne({ roomCode }, NO_ID);
    if (existing) return existing;

    const now = new Date().toISOString();
    const rec: MeetingRecord = {
      id: newId(),
      roomCode,
      title: `${user.name}'s Personal Room`,
      description: "Always-on personal meeting room for quick drop-ins.",
      hostId: user.id,
      mode: "meeting",
      scheduledAt: null,
      durationMinutes: 60,
      timezone: "UTC",
      recurrence: "none",
      coHostEmails: [],
      waitingRoom: true,
      locked: false,
      screenShareLocked: false,
      muteOnEntry: false,
      autoRecord: false,
      allowFileSharing: true,
      allowPolls: true,
      passcodeHash: null,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    try {
      await meetings.insertOne({ ...rec });
      return rec;
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        const raced = await meetings.findOne({ roomCode }, NO_ID);
        if (raced) return raced;
      }
      throw err;
    }
  },

  async createMeeting(
    input: Omit<MeetingRecord, "id" | "createdAt" | "updatedAt">
  ): Promise<MeetingRecord> {
    const meetings = await col<MeetingRecord>("meetings");
    const now = new Date().toISOString();
    const rec: MeetingRecord = {
      ...input,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    };
    await meetings.insertOne({ ...rec });
    return rec;
  },

  async updateMeeting(
    roomCode: string,
    patch: Partial<MeetingRecord>
  ): Promise<MeetingRecord | null> {
    const meetings = await col<MeetingRecord>("meetings");
    const updated = await meetings.findOneAndUpdate(
      { roomCode },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return updated ?? null;
  },

  async deleteMeeting(id: string, hostId: string): Promise<boolean> {
    const meetings = await col<MeetingRecord>("meetings");
    const res = await meetings.deleteOne({ id, hostId });
    return res.deletedCount > 0;
  },

  // Waiting room queue
  async listWaitingEntries(roomCode: string): Promise<WaitingEntry[]> {
    const waitingRoom = await col<WaitingEntry>("waitingRoom");
    return waitingRoom.find({ roomCode }, NO_ID).sort({ requestedAt: 1 }).toArray();
  },

  async upsertWaitingEntry(
    roomCode: string,
    id: string,
    name: string
  ): Promise<WaitingEntry> {
    const waitingRoom = await col<WaitingEntry>("waitingRoom");
    const existing = await waitingRoom.findOne({ id, roomCode }, NO_ID);
    if (existing) return existing;
    const entry: WaitingEntry = {
      id,
      roomCode,
      name,
      status: "waiting",
      requestedAt: new Date().toISOString(),
      createdAtDate: new Date(),
    };
    try {
      await waitingRoom.insertOne({ ...entry });
    } catch (err) {
      // A concurrent request inserted the same entry id first.
      if ((err as { code?: number }).code === 11000) {
        const raced = await waitingRoom.findOne({ id, roomCode }, NO_ID);
        if (raced) return raced;
      }
      throw err;
    }
    return entry;
  },

  async deleteWaitingEntries(roomCode: string): Promise<void> {
    const waitingRoom = await col<WaitingEntry>("waitingRoom");
    await waitingRoom.deleteMany({ roomCode });
  },

  async findWaitingEntry(id: string): Promise<WaitingEntry | undefined> {
    const waitingRoom = await col<WaitingEntry>("waitingRoom");
    return (await waitingRoom.findOne({ id }, NO_ID)) ?? undefined;
  },

  async setWaitingStatus(
    roomCode: string,
    id: string,
    status: "admitted" | "denied"
  ): Promise<WaitingEntry | null> {
    const waitingRoom = await col<WaitingEntry>("waitingRoom");
    const updated = await waitingRoom.findOneAndUpdate(
      { id, roomCode },
      { $set: { status, decidedAt: new Date().toISOString() } },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return updated ?? null;
  },

  // Recordings
  async listRecordingsByHost(hostId: string): Promise<RecordingRecord[]> {
    const recordings = await col<RecordingRecord>("recordings");
    return recordings
      .find({ hostId }, NO_ID)
      .sort({ createdAt: -1 })
      .toArray();
  },

  async listRecordingsForUser(
    hostId: string,
    roomCodes: string[]
  ): Promise<RecordingRecord[]> {
    const recordings = await col<RecordingRecord>("recordings");
    const filter: Filter<RecordingRecord> =
      roomCodes.length > 0
        ? { $or: [{ hostId }, { roomCode: { $in: roomCodes } }] }
        : { hostId };
    return recordings.find(filter, NO_ID).sort({ createdAt: -1 }).toArray();
  },

  async findExistingMeetingRoomCodes(roomCodes: string[]): Promise<Set<string>> {
    if (roomCodes.length === 0) return new Set();
    const meetings = await col<MeetingRecord>("meetings");
    const docs = await meetings
      .find({ roomCode: { $in: roomCodes } }, { projection: { _id: 0, roomCode: 1 } })
      .toArray();
    return new Set(docs.map((d) => d.roomCode.toLowerCase()));
  },

  async createRecording(
    input: Omit<RecordingRecord, "id" | "createdAt">
  ): Promise<RecordingRecord> {
    const recordings = await col<RecordingRecord>("recordings");
    const rec: RecordingRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    await recordings.insertOne({ ...rec });
    return rec;
  },

  async findRecordingByEgressId(
    egressId: string
  ): Promise<RecordingRecord | undefined> {
    const recordings = await col<RecordingRecord>("recordings");
    return (
      (await recordings.findOne({ egressId }, NO_ID)) ?? undefined
    );
  },

  async updateRecordingByEgressId(
    egressId: string,
    patch: Partial<RecordingRecord>
  ): Promise<RecordingRecord | null> {
    const recordings = await col<RecordingRecord>("recordings");
    const updated = await recordings.findOneAndUpdate(
      { egressId },
      { $set: patch },
      { returnDocument: "after", projection: { _id: 0 } }
    );
    return updated ?? null;
  },

  async deleteRecording(id: string, hostId: string): Promise<boolean> {
    const recordings = await col<RecordingRecord>("recordings");
    const res = await recordings.deleteOne({ id, hostId });
    return res.deletedCount > 0;
  },

  // AI Summaries & Transcripts
  async listSummariesByHost(hostId: string): Promise<SummaryRecord[]> {
    const summaries = await col<SummaryRecord>("summaries");
    return summaries.find({ hostId }, NO_ID).sort({ createdAt: -1 }).toArray();
  },

  async createSummary(
    input: Omit<SummaryRecord, "id" | "createdAt">
  ): Promise<SummaryRecord> {
    const summaries = await col<SummaryRecord>("summaries");
    const rec: SummaryRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    await summaries.insertOne({ ...rec });
    return rec;
  },

  async deleteSummary(id: string, hostId: string): Promise<boolean> {
    const summaries = await col<SummaryRecord>("summaries");
    const res = await summaries.deleteOne({ id, hostId });
    return res.deletedCount > 0;
  },

  // Notifications
  async listNotificationsByUser(userId: string): Promise<NotificationRecord[]> {
    const notifications = await col<NotificationRecord>("notifications");
    return notifications
      .find({ userId }, NO_ID)
      .sort({ createdAt: -1 })
      .limit(60)
      .toArray();
  },

  async createNotification(
    input: Omit<NotificationRecord, "id" | "createdAt" | "read">
  ): Promise<NotificationRecord> {
    const notifications = await col<NotificationRecord>("notifications");
    const rec: NotificationRecord = {
      ...input,
      id: newId(),
      read: false,
      createdAt: new Date().toISOString(),
    };
    await notifications.insertOne({ ...rec });
    return rec;
  },

  async markNotificationsRead(userId: string, id?: string): Promise<void> {
    const notifications = await col<NotificationRecord>("notifications");
    const filter: Filter<NotificationRecord> = id
      ? { userId, id }
      : { userId, read: false };
    await notifications.updateMany(filter, { $set: { read: true } });
  },

  async clearNotifications(userId: string): Promise<void> {
    const notifications = await col<NotificationRecord>("notifications");
    await notifications.deleteMany({ userId });
  },

  // Activity logs
  async listActivityByUser(userId: string): Promise<ActivityLogRecord[]> {
    const activityLogs = await col<ActivityLogRecord>("activityLogs");
    return activityLogs
      .find({ userId }, NO_ID)
      .sort({ createdAt: -1 })
      .limit(120)
      .toArray();
  },

  async logActivity(
    input: Omit<ActivityLogRecord, "id" | "createdAt">
  ): Promise<ActivityLogRecord> {
    const activityLogs = await col<ActivityLogRecord>("activityLogs");
    const rec: ActivityLogRecord = {
      ...input,
      id: newId(),
      createdAt: new Date().toISOString(),
    };
    await activityLogs.insertOne({ ...rec });
    return rec;
  },

  async clearActivity(userId: string): Promise<void> {
    const activityLogs = await col<ActivityLogRecord>("activityLogs");
    await activityLogs.deleteMany({ userId });
  },
};
