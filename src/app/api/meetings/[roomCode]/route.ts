import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, type MeetingRecurrence } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { hashToken } from "@/lib/auth/crypto";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ meeting: null });
  }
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

  const body = JSON.parse(rawText) as {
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

  const patch: Record<string, unknown> = {};
  if (body.title !== undefined) patch.title = body.title.trim().slice(0, 100) || meeting.title;
  if (body.description !== undefined)
    patch.description = body.description ? body.description.trim().slice(0, 600) : null;
  if (body.scheduledAt !== undefined) patch.scheduledAt = body.scheduledAt || null;
  if (body.durationMinutes !== undefined)
    patch.durationMinutes = Math.max(15, Math.min(480, Number(body.durationMinutes) || 60));
  if (body.timezone !== undefined) patch.timezone = body.timezone.slice(0, 64);
  if (body.recurrence !== undefined) patch.recurrence = body.recurrence;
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
    patch.coHostEmails = Array.from(
      new Set(
        body.coHostEmails
          .map((e) => e.trim().toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
    );
  }
  if (body.passcode !== undefined && isHost) {
    patch.passcodeHash = body.passcode?.trim() ? hashToken(body.passcode.trim()) : null;
  }
  if (body.endedAt !== undefined) patch.endedAt = body.endedAt;

  const updated = await db.updateMeeting(clean, patch);

  await db.logActivity({
    userId: user.id,
    category: "meeting",
    action: "Meeting updated",
    detail: `Updated settings for "${updated?.title ?? clean}"`,
    roomCode: clean,
  });

  return NextResponse.json({ meeting: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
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
  await db.logActivity({
    userId: user.id,
    category: "meeting",
    action: "Meeting deleted",
    detail: `Deleted room "${meeting.title}" (${clean})`,
    roomCode: clean,
  });

  return NextResponse.json({ ok: true });
}
