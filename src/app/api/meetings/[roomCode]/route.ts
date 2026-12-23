import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { hashToken } from "@/lib/auth/crypto";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ meeting: null });
  }
  return NextResponse.json({
    meeting: {
      roomCode: meeting.roomCode,
      title: meeting.title,
      mode: meeting.mode,
      waitingRoom: meeting.waitingRoom,
      locked: meeting.locked,
      hasPasscode: Boolean(meeting.passcodeHash),
      endedAt: meeting.endedAt,
      scheduledAt: meeting.scheduledAt,
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = db.findMeetingByRoomCode(clean);
  if (!meeting || meeting.hostId !== user.id) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  const body = (await request.json()) as {
    title?: string;
    waitingRoom?: boolean;
    locked?: boolean;
    passcode?: string | null;
    endedAt?: string | null;
  };

  const updated = db.updateMeeting(clean, {
    ...(body.title !== undefined ? { title: body.title.trim().slice(0, 100) } : {}),
    ...(body.waitingRoom !== undefined ? { waitingRoom: Boolean(body.waitingRoom) } : {}),
    ...(body.locked !== undefined ? { locked: Boolean(body.locked) } : {}),
    ...(body.passcode !== undefined
      ? { passcodeHash: body.passcode?.trim() ? hashToken(body.passcode.trim()) : null }
      : {}),
    ...(body.endedAt !== undefined ? { endedAt: body.endedAt } : {}),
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
  const meeting = db.findMeetingByRoomCode(clean);
  if (!meeting || meeting.hostId !== user.id) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  db.deleteMeeting(meeting.id, user.id);
  return NextResponse.json({ ok: true });
}
