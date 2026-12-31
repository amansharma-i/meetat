import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { sanitizeRoomCode } from "@/lib/utils";
import { db, getPersonalRoomCode } from "@/lib/store";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";
import { hashToken } from "@/lib/auth/crypto";
import { getClientIp, recordStrike } from "@/lib/security/defense";
import { readLiveKitConfig } from "@/lib/livekit-admin";

export const runtime = "nodejs";

type TokenRequestBody = {
  room?: string;
  parentRoom?: string;
  name?: string;
  mode?: "meeting" | "webinar";
  role?: "host" | "participant";
  passcode?: string;
  waitingEntryId?: string;
};

// A waiting-room or lock admission stays valid for the same lifetime as a
// LiveKit token so admitted guests can move between breakouts and reconnect.
const ADMISSION_TTL_MS = 4 * 60 * 60 * 1000;

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "livekit-token",
      maxRequests: 40,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    let body: TokenRequestBody;
    try {
      body = JSON.parse(rawText) as TokenRequestBody;
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }
    const requestedRoom = sanitizeRoomCode(body.room ?? "");
    const requestedParent = sanitizeRoomCode(body.parentRoom ?? "");
    const displayName = (body.name ?? "").trim().slice(0, 64);

    if (!requestedRoom) {
      return NextResponse.json(
        { error: "Enter a valid room name to join." },
        { status: 400 }
      );
    }
    if (!displayName) {
      return NextResponse.json(
        { error: "Enter your display name to join." },
        { status: 400 }
      );
    }

    const currentUser = await getCurrentUserRecord();

    // If joining a breakout sub-room, the parent meeting owns the policy and
    // the breakout slug must be an actual `<parent>-bo-<number>` child.
    const breakoutSuffix =
      requestedParent && requestedRoom.startsWith(`${requestedParent}-bo-`)
        ? requestedRoom.slice(requestedParent.length + 4)
        : "";
    const isBreakout = Boolean(requestedParent) && /^\d{1,2}$/.test(breakoutSuffix);
    const policyRoom = isBreakout ? requestedParent : requestedRoom;
    let meeting = await db.findMeetingByRoomCode(policyRoom);

    // Auto-provision the signed-in user's own Personal Meeting Room on first entry.
    if (
      !meeting &&
      currentUser &&
      policyRoom === getPersonalRoomCode(currentUser.id)
    ) {
      meeting = await db.ensurePersonalMeeting(currentUser);
    }

    if (!meeting) {
      return NextResponse.json(
        {
          error: "Meeting not found. Check the room code and try again.",
          code: "MEETING_NOT_FOUND",
        },
        { status: 404 }
      );
    }

    if (meeting.endedAt) {
      return NextResponse.json(
        {
          error: "This meeting has ended.",
          code: "MEETING_ENDED",
        },
        { status: 410 }
      );
    }

    const effectiveMode: "meeting" | "webinar" = isBreakout ? "meeting" : meeting.mode;
    const isHost = Boolean(currentUser && currentUser.id === meeting.hostId);
    const isCoHost = Boolean(
      currentUser &&
        (meeting.coHostEmails ?? []).some(
          (c) => c.toLowerCase() === currentUser.email.toLowerCase()
        )
    );
    const effectiveRole: "host" | "cohost" | "participant" = isHost
      ? "host"
      : isCoHost
        ? "cohost"
        : "participant";

    // Enforce room-level bans issued by the host. Bans match on account email
    // or display name so signed-in and guest participants follow the same rule.
    const lowerName = displayName.toLowerCase();
    const lowerEmail = currentUser?.email?.toLowerCase();
    const isBannedFromRoom = (meeting.bannedEntries ?? []).some((b) => {
      const banEmail = b.email?.trim().toLowerCase();
      const banName = (b.name ?? "").trim().toLowerCase();
      if (lowerEmail && banEmail && banEmail === lowerEmail) return true;
      if (banName && banName === lowerName) return true;
      return false;
    });
    if (isBannedFromRoom && !isHost) {
      return NextResponse.json(
        {
          error: "You have been banned from this meeting by the host.",
          code: "ROOM_BANNED",
        },
        { status: 403 }
      );
    }

    // Host and co-hosts bypass the passcode. Everyone else, including guests
    // entering a breakout, must present it when the meeting has one.
    if (meeting.passcodeHash && !isHost && !isCoHost) {
      const provided = (body.passcode ?? "").trim();
      if (!provided) {
        return NextResponse.json(
          {
            error: "This meeting requires a passcode.",
            code: "PASSCODE_REQUIRED",
          },
          { status: 401 }
        );
      }
      if (!constantTimeEquals(hashToken(provided), meeting.passcodeHash)) {
        await recordStrike(
          getClientIp(request.headers),
          "brute_force",
          "/api/livekit/token",
          `Wrong meeting passcode attempt for ${policyRoom}`,
          2
        );
        return NextResponse.json(
          { error: "Incorrect meeting passcode.", code: "INVALID_PASSCODE" },
          { status: 403 }
        );
      }
    }

    // Locked rooms and waiting-room-enabled rooms both require host admission.
    if ((meeting.waitingRoom || meeting.locked) && !isHost && !isCoHost) {
      const entryId = (body.waitingEntryId ?? "").trim();
      const entry = entryId ? await db.findWaitingEntry(entryId) : undefined;
      if (!entry || entry.roomCode !== policyRoom) {
        return NextResponse.json(
          {
            error: "Waiting room admission required.",
            code: "WAITING_ROOM_REQUIRED",
          },
          { status: 403 }
        );
      }
      if (entry.status === "denied") {
        return NextResponse.json(
          {
            error: "The host declined your request to join.",
            code: "WAITING_ROOM_DENIED",
          },
          { status: 403 }
        );
      }
      if (entry.status !== "admitted") {
        return NextResponse.json(
          {
            error: "Waiting for the host to admit you.",
            code: "WAITING_ROOM_PENDING",
          },
          { status: 403 }
        );
      }
      const decidedAt = Date.parse(entry.decidedAt ?? entry.requestedAt);
      if (!Number.isFinite(decidedAt) || Date.now() - decidedAt > ADMISSION_TTL_MS) {
        return NextResponse.json(
          {
            error: "Your waiting-room admission expired. Ask the host to admit you again.",
            code: "WAITING_ROOM_REQUIRED",
          },
          { status: 403 }
        );
      }
    }

    const { url, apiKey, apiSecret } = readLiveKitConfig();

    if (!url || !apiKey || !apiSecret) {
      return NextResponse.json(
        {
          error:
            "LiveKit configuration missing. Check .env.local for LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET, then restart the dev server.",
          code: "LIVEKIT_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    if (!/^wss?:\/\/.+/.test(url)) {
      return NextResponse.json(
        {
          error:
            "LIVEKIT_URL must start with wss:// (or ws:// for local Docker).",
          code: "LIVEKIT_INVALID_URL",
        },
        { status: 503 }
      );
    }

    const identity = `${effectiveRole}-${crypto.randomUUID().slice(0, 12)}`;
    const isModerator = effectiveRole === "host" || effectiveRole === "cohost";
    const canPublish = effectiveMode === "meeting" || isModerator;

    const safeAvatarUrl =
      currentUser?.avatarUrl && /^https:\/\//i.test(currentUser.avatarUrl)
        ? currentUser.avatarUrl
        : undefined;

    const token = new AccessToken(apiKey, apiSecret, {
      identity,
      name: displayName,
      ttl: "4h",
      metadata: JSON.stringify({
        role: effectiveRole,
        mode: effectiveMode,
        userId: currentUser?.id,
        email: currentUser?.email ?? undefined,
        avatarUrl: safeAvatarUrl,
      }),
    });

    token.addGrant({
      room: requestedRoom,
      roomJoin: true,
      canSubscribe: true,
      canPublish,
      canPublishData: true,
      roomAdmin: isModerator,
    });

    const jwt = await token.toJwt();

    return NextResponse.json({
      token: jwt,
      url,
      room: requestedRoom,
      identity,
      name: displayName,
      role: effectiveRole,
      mode: effectiveMode,
      meetingPolicy: {
        title: meeting.title,
        screenShareLocked: Boolean(meeting.screenShareLocked),
        muteOnEntry: Boolean(meeting.muteOnEntry),
        allowFileSharing: meeting.allowFileSharing ?? true,
        allowPolls: meeting.allowPolls ?? true,
        hasPasscode: Boolean(meeting.passcodeHash),
        waitingRoom: meeting.waitingRoom,
        locked: meeting.locked,
      },
    });
  } catch (err) {
    console.error("Failed to generate LiveKit token:", err);
    return NextResponse.json(
      { error: "Could not create a meeting session token." },
      { status: 500 }
    );
  }
}
