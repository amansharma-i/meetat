import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { generateRoomCode, sanitizeRoomCode } from "@/lib/utils";
import { hashToken } from "@/lib/auth/crypto";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ meetings: db.listMeetingsByHost(user.id) });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    title?: string;
    description?: string;
    mode?: "meeting" | "webinar";
    scheduledAt?: string | null;
    waitingRoom?: boolean;
    passcode?: string | null;
    roomCode?: string;
  };

  const title = (body.title ?? "").trim().slice(0, 100);
  if (!title) {
    return NextResponse.json({ error: "Enter a meeting title." }, { status: 400 });
  }

  const code = sanitizeRoomCode(body.roomCode ?? "") || generateRoomCode();
  const existing = db.findMeetingByRoomCode(code);
  const finalCode = existing ? generateRoomCode() : code;

  const meeting = db.createMeeting({
    roomCode: finalCode,
    title,
    description: body.description?.trim().slice(0, 400) || null,
    hostId: user.id,
    mode: body.mode === "webinar" ? "webinar" : "meeting",
    scheduledAt: body.scheduledAt || null,
    waitingRoom: body.waitingRoom ?? true,
    locked: false,
    passcodeHash: body.passcode?.trim() ? hashToken(body.passcode.trim()) : null,
    endedAt: null,
  });

  return NextResponse.json({ meeting }, { status: 201 });
}
