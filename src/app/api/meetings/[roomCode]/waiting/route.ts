import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

// Host fetches waiting room queue
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);

  // Guest polling their own entry status by ?entryId=...
  const entryId = request.nextUrl.searchParams.get("entryId");
  if (entryId) {
    const entry = await db.findWaitingEntry(entryId);
    if (!entry || entry.roomCode !== clean) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    return NextResponse.json({ entry });
  }

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const meeting = await db.findMeetingByRoomCode(clean);
  const isHost = Boolean(meeting && meeting.hostId === user.id);
  const isCoHost = Boolean(
    meeting &&
      (meeting.coHostEmails ?? []).some(
        (c) => c.toLowerCase() === user.email.toLowerCase()
      )
  );
  if (meeting && !isHost && !isCoHost) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const entries = (await db.listWaitingEntries(clean)).filter((e) => e.status === "waiting");
  return NextResponse.json({ entries });
}

// Guest requests entry into waiting room
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "waiting-room",
    maxRequests: 25,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const body = (await request.json()) as { name?: string; entryId?: string };
  const name = (body.name ?? "").trim().slice(0, 64) || "Guest";
  const id = body.entryId?.trim() || crypto.randomUUID();

  const entry = await db.upsertWaitingEntry(clean, id, name);
  return NextResponse.json({ entry });
}

// Host admits or denies a waiting guest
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
  const meeting = await db.findMeetingByRoomCode(clean);
  const isHost = Boolean(meeting && meeting.hostId === user.id);
  const isCoHost = Boolean(
    meeting &&
      (meeting.coHostEmails ?? []).some(
        (c) => c.toLowerCase() === user.email.toLowerCase()
      )
  );
  if (meeting && !isHost && !isCoHost) {
    return NextResponse.json(
      { error: "Only the host or co-host can admit guests." },
      { status: 403 }
    );
  }

  const body = (await request.json()) as {
    entryId?: string;
    status?: "admitted" | "denied";
  };

  if (!body.entryId || (body.status !== "admitted" && body.status !== "denied")) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const updated = await db.setWaitingStatus(clean, body.entryId, body.status);
  if (!updated) {
    return NextResponse.json({ error: "Waiting entry not found." }, { status: 404 });
  }

  return NextResponse.json({ entry: updated });
}
