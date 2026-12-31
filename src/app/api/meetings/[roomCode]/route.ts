import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, serializeMeetingForUser, type MeetingRecurrence } from "@/lib/store";
import { sanitizeRoomCode, validatePasscode } from "@/lib/utils";
import { hashToken } from "@/lib/auth/crypto";
import { guardApiRequest } from "@/lib/security/guard";
import { deleteLiveKitRoom } from "@/lib/livekit-admin";

export const runtime = "nodejs";

const VALID_RECURRENCES = new Set<MeetingRecurrence>([
  "none",
  "daily",
  "weekly",
  "monthly",
]);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "meeting-get",
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ meeting: null });
  }
  const currentUser = await getCurrentUserRecord();
  const isHost = Boolean(currentUser && currentUser.id === meeting.hostId);
  return NextResponse.json({
    meeting: {
      roomCode: meeting.roomCode,
      title: meeting.title,
      description: meeting.description,
      mode: meeting.mode,
      waitingRoom: meeting.waitingRoom,
      locked: meeting.locked,
      screenShareLocked: Boolean(meeting.screenShareLocked),
      muteOnEntry: Boolean(meeting.muteOnEntry),
      hasPasscode: Boolean(meeting.passcodeHash),
      endedAt: meeting.endedAt,
      scheduledAt: meeting.scheduledAt,
      durationMinutes: meeting.durationMinutes ?? 60,
      timezone: meeting.timezone ?? "UTC",
      recurrence: meeting.recurrence ?? "none",
      ...(isHost ? { bannedEntries: meeting.bannedEntries ?? [] } : {}),
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "meetings-patch",
    maxRequests: 40,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  const isHost = meeting.hostId === user.id;
  const isCoHost = (meeting.coHostEmails ?? []).some(
    (e) => e.toLowerCase() === user.email.toLowerCase()
  );
  if (!isHost && !isCoHost) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: {
    title?: string;
    description?: string | null;
    scheduledAt?: string | null;
    durationMinutes?: number;
    timezone?: string;
    recurrence?: MeetingRecurrence;
    waitingRoom?: boolean;
    locked?: boolean;
    screenShareLocked?: boolean;
    muteOnEntry?: boolean;
    autoRecord?: boolean;
    allowFileSharing?: boolean;
    allowPolls?: boolean;
    coHostEmails?: string[];
    passcode?: string | null;
    endedAt?: string | null;
  };
  try {
    body = JSON.parse(rawText) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (body.title !== undefined && typeof body.title === "string")
    patch.title = body.title.trim().slice(0, 100) || meeting.title;
  if (body.description !== undefined)
    patch.description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim().slice(0, 600)
        : null;
  if (body.scheduledAt !== undefined) {
    if (!body.scheduledAt) {
      patch.scheduledAt = null;
    } else if (
      typeof body.scheduledAt === "string" &&
      !Number.isNaN(Date.parse(body.scheduledAt))
    ) {
      patch.scheduledAt = body.scheduledAt;
    } else {
      return NextResponse.json(
        { error: "Invalid scheduled date/time." },
        { status: 400 }
      );
    }
  }
  if (body.durationMinutes !== undefined)
    patch.durationMinutes = Math.max(15, Math.min(480, Number(body.durationMinutes) || 60));
  if (body.timezone !== undefined && typeof body.timezone === "string")
    patch.timezone = body.timezone.slice(0, 64);
  if (body.recurrence !== undefined) {
    if (!VALID_RECURRENCES.has(body.recurrence)) {
      return NextResponse.json({ error: "Invalid meeting recurrence." }, { status: 400 });
    }
    patch.recurrence = body.recurrence;
  }
  if (body.waitingRoom !== undefined) patch.waitingRoom = Boolean(body.waitingRoom);
  if (body.locked !== undefined) patch.locked = Boolean(body.locked);
  if (body.screenShareLocked !== undefined)
    patch.screenShareLocked = Boolean(body.screenShareLocked);
  if (body.muteOnEntry !== undefined) patch.muteOnEntry = Boolean(body.muteOnEntry);
  if (body.autoRecord !== undefined) patch.autoRecord = Boolean(body.autoRecord);
  if (body.allowFileSharing !== undefined)
    patch.allowFileSharing = Boolean(body.allowFileSharing);
  if (body.allowPolls !== undefined) patch.allowPolls = Boolean(body.allowPolls);
  if (body.coHostEmails !== undefined && isHost) {
    if (!Array.isArray(body.coHostEmails)) {
      return NextResponse.json({ error: "Invalid co-host list." }, { status: 400 });
    }
    patch.coHostEmails = Array.from(
      new Set(
        body.coHostEmails
          .map((e) => String(e).trim().toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
    ).slice(0, 50);
  }
  if (body.passcode !== undefined && isHost) {
    const nextPasscode = typeof body.passcode === "string" ? body.passcode.trim() : "";
    if (nextPasscode) {
      const passcodeError = validatePasscode(nextPasscode);
      if (passcodeError) {
        return NextResponse.json({ error: passcodeError }, { status: 400 });
      }
      patch.passcodeHash = hashToken(nextPasscode);
    } else {
      patch.passcodeHash = null;
    }
  }
  if (body.endedAt !== undefined) {
    if (!isHost) {
      return NextResponse.json(
        { error: "Only the primary host can change the meeting ended state." },
        { status: 403 }
      );
    }
    if (body.endedAt === null) {
      patch.endedAt = null;
    } else if (
      typeof body.endedAt === "string" &&
      !Number.isNaN(Date.parse(body.endedAt))
    ) {
      patch.endedAt = new Date(body.endedAt).toISOString();
    } else {
      return NextResponse.json({ error: "Invalid meeting end timestamp." }, { status: 400 });
    }
  }

  const updated = await db.updateMeeting(clean, patch);
  if (patch.endedAt) {
    await db.deleteWaitingEntries(clean);
    await deleteLiveKitRoom(clean);
  }

  await db.logActivity({
    userId: user.id,
    category: "meeting",
    action: "Meeting updated",
    detail: `Updated settings for "${updated?.title ?? clean}"`,
    roomCode: clean,
  });

  return NextResponse.json({
    meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "meeting-delete",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting || meeting.hostId !== user.id) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  await db.deleteMeeting(meeting.id, user.id);
  await db.deleteWaitingEntries(clean);
  await deleteLiveKitRoom(clean);
  await db.logActivity({
    userId: user.id,
    category: "meeting",
    action: "Meeting deleted",
    detail: `Deleted room "${meeting.title}" (${clean})`,
    roomCode: clean,
  });

  return NextResponse.json({ ok: true });
}
