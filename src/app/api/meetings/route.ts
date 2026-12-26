import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, type MeetingRecurrence } from "@/lib/store";
import { generateRoomCode, sanitizeRoomCode, validatePasscode } from "@/lib/utils";
import { hashToken } from "@/lib/auth/crypto";
import { sendMeetingInviteEmail } from "@/lib/auth/email";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

const VALID_RECURRENCES = new Set<MeetingRecurrence>([
  "none",
  "daily",
  "weekly",
  "monthly",
]);

function normalizeEmails(input: unknown): string[] {
  if (!Array.isArray(input) && typeof input !== "string") return [];
  const raw = Array.isArray(input) ? input : input.split(/[,;\n]+/);
  return Array.from(
    new Set(
      raw
        .map((e) => String(e).trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    )
  ).slice(0, 20);
}

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    meetings: await db.listMeetingsByHostOrCoHost(user.id, user.email),
  });
}

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "meetings-create",
    maxRequests: 30,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawText) as {
      title?: string;
      description?: string;
      mode?: "meeting" | "webinar";
      scheduledAt?: string | null;
      durationMinutes?: number;
      timezone?: string;
      recurrence?: MeetingRecurrence;
      coHostEmails?: string[] | string;
      inviteEmails?: string[] | string;
      waitingRoom?: boolean;
      locked?: boolean;
      screenShareLocked?: boolean;
      muteOnEntry?: boolean;
      autoRecord?: boolean;
      allowFileSharing?: boolean;
      allowPolls?: boolean;
      passcode?: string | null;
      roomCode?: string;
    };

    const title = (body.title ?? "").trim().slice(0, 100);
    if (!title) {
      return NextResponse.json({ error: "Enter a meeting title." }, { status: 400 });
    }

    const code = sanitizeRoomCode(body.roomCode ?? "") || generateRoomCode();
    const existing = await db.findMeetingByRoomCode(code);
    const finalCode = existing ? generateRoomCode() : code;

    const recurrence: MeetingRecurrence = VALID_RECURRENCES.has(
      body.recurrence as MeetingRecurrence
    )
      ? (body.recurrence as MeetingRecurrence)
      : "none";

    const durationMinutes = Math.max(
      15,
      Math.min(480, Number(body.durationMinutes) || 60)
    );
    const coHostEmails = normalizeEmails(body.coHostEmails).filter(
      (e) => e !== user.email.toLowerCase()
    );
    const inviteEmails = normalizeEmails(body.inviteEmails);
    const passcodeClean = body.passcode?.trim() || "";
    if (!passcodeClean) {
      return NextResponse.json(
        { error: "Enter a meeting passcode." },
        { status: 400 }
      );
    }
    const passcodeError = validatePasscode(passcodeClean);
    if (passcodeError) {
      return NextResponse.json({ error: passcodeError }, { status: 400 });
    }

    const meeting = await db.createMeeting({
      roomCode: finalCode,
      title,
      description: body.description?.trim().slice(0, 600) || null,
      hostId: user.id,
      mode: body.mode === "webinar" ? "webinar" : "meeting",
      scheduledAt: body.scheduledAt || null,
      durationMinutes,
      timezone: (body.timezone ?? "UTC").slice(0, 64),
      recurrence,
      coHostEmails,
      waitingRoom: body.waitingRoom ?? false,
      locked: Boolean(body.locked),
      screenShareLocked: Boolean(body.screenShareLocked),
      muteOnEntry: Boolean(body.muteOnEntry),
      autoRecord: Boolean(body.autoRecord),
      allowFileSharing: body.allowFileSharing ?? true,
      allowPolls: body.allowPolls ?? true,
      passcodeHash: hashToken(passcodeClean),
      endedAt: null,
    });

    await db.logActivity({
      userId: user.id,
      category: "meeting",
      action: "Meeting created",
      detail: `Created ${meeting.mode} "${meeting.title}" (${meeting.roomCode})${
        coHostEmails.length ? ` with ${coHostEmails.length} co-host(s)` : ""
      }`,
      roomCode: meeting.roomCode,
    });

    await db.createNotification({
      userId: user.id,
      type: "meeting",
      title: `Room ready: ${meeting.title}`,
      message: meeting.scheduledAt
        ? `Scheduled for ${new Date(meeting.scheduledAt).toLocaleString()} · Code ${meeting.roomCode}`
        : `Instant ${meeting.mode} room ${meeting.roomCode} is ready to start.`,
      href:
        meeting.mode === "webinar"
          ? `/room/${meeting.roomCode}?mode=webinar`
          : `/room/${meeting.roomCode}`,
    });

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
      /\/+$/,
      ""
    );
    const joinUrl = `${siteUrl}/room/${meeting.roomCode}${
      meeting.mode === "webinar" ? "?mode=webinar" : ""
    }`;

    // Notify co-hosts (in-app if registered + email via Resend)
    for (const email of coHostEmails) {
      const targetUser = await db.findUserByEmail(email);
      if (targetUser) {
        await db.createNotification({
          userId: targetUser.id,
          type: "cohost",
          title: `Co-host invite: ${meeting.title}`,
          message: `${user.name} added you as a co-host for ${meeting.roomCode}.`,
          href: joinUrl,
        });
      }
      sendMeetingInviteEmail({
        to: email,
        title: meeting.title,
        roomCode: meeting.roomCode,
        joinUrl,
        hostName: user.name,
        role: "co-host",
        scheduledAt: meeting.scheduledAt,
        hasPasscode: Boolean(meeting.passcodeHash),
      }).catch(() => {});
    }

    for (const email of inviteEmails) {
      if (coHostEmails.includes(email)) continue;
      sendMeetingInviteEmail({
        to: email,
        title: meeting.title,
        roomCode: meeting.roomCode,
        joinUrl,
        hostName: user.name,
        role: "attendee",
        scheduledAt: meeting.scheduledAt,
        hasPasscode: Boolean(meeting.passcodeHash),
      }).catch(() => {});
    }

    return NextResponse.json({ meeting }, { status: 201 });
  } catch (err) {
    console.error("Create meeting error:", err);
    return NextResponse.json({ error: "Could not create meeting." }, { status: 500 });
  }
}
