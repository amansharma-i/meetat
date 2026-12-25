import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { sanitizeRoomCode } from "@/lib/utils";
import { db } from "@/lib/store";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";
import { hashToken } from "@/lib/auth/crypto";
import { getClientIp, recordStrike } from "@/lib/security/defense";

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

function readLiveKitConfig() {
  const url = (process.env.LIVEKIT_URL ?? "").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim().replace(/^['"]|['"]$/g, "");
  return { url, apiKey, apiSecret };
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

    const body = JSON.parse(rawText) as TokenRequestBody;
    const room = sanitizeRoomCode(body.room ?? "");
    const parentRoom = sanitizeRoomCode(body.parentRoom ?? "");
    const displayName = (body.name ?? "").trim().slice(0, 64);
    const requestedMode = body.mode === "webinar" ? "webinar" : "meeting";

    if (!room) {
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
    // If joining a breakout sub-room, verify against the parent meeting policy
    const policyRoom =
      parentRoom && room.startsWith(`${parentRoom}-bo-`) ? parentRoom : room;
    const meeting = await db.findMeetingByRoomCode(policyRoom);
    const isBreakout = policyRoom !== room;

    let effectiveRole: "host" | "cohost" | "participant" = "participant";
    let effectiveMode: "meeting" | "webinar" = isBreakout ? "meeting" : requestedMode;

    if (meeting) {
      effectiveMode = isBreakout ? "meeting" : meeting.mode;
      const isHost = Boolean(currentUser && currentUser.id === meeting.hostId);
      const isCoHost = Boolean(
        currentUser &&
          (meeting.coHostEmails ?? []).some(
            (c) => c.toLowerCase() === currentUser.email.toLowerCase()
          )
      );
      effectiveRole = isHost ? "host" : isCoHost ? "cohost" : "participant";

      if (meeting.locked && !isHost && !isCoHost) {
        return NextResponse.json(
          { error: "This room is locked by the host.", code: "ROOM_LOCKED" },
          { status: 403 }
        );
      }

      // Enforce room-level bans issued by the host
      const isBannedFromRoom = (meeting.bannedEntries ?? []).some((b) => {
        if (currentUser?.email && b.email && b.email.toLowerCase() === currentUser.email.toLowerCase()) {
          return true;
        }
        return !currentUser && b.name.toLowerCase() === displayName.toLowerCase();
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

      // Passcode is strictly optional — only enforced when host configured one
      if (meeting.passcodeHash && !isHost && !isCoHost && !isBreakout) {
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
        if (hashToken(provided) !== meeting.passcodeHash) {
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

      if (meeting.waitingRoom && !isHost && !isCoHost && !isBreakout) {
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
      }
    } else if (currentUser) {
      effectiveRole = body.role === "host" ? "host" : "participant";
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
        email: currentUser?.email ?? undefined,
        avatarUrl: safeAvatarUrl,
      }),
    });

    token.addGrant({
      room,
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
      room,
      identity,
      name: displayName,
      role: effectiveRole === "cohost" ? "cohost" : effectiveRole,
      mode: effectiveMode,
      meetingPolicy: meeting
        ? {
            title: meeting.title,
            screenShareLocked: Boolean(meeting.screenShareLocked),
            muteOnEntry: Boolean(meeting.muteOnEntry),
            allowFileSharing: meeting.allowFileSharing ?? true,
            allowPolls: meeting.allowPolls ?? true,
            hasPasscode: Boolean(meeting.passcodeHash),
            waitingRoom: meeting.waitingRoom,
            locked: meeting.locked,
          }
        : null,
    });
  } catch (err) {
    console.error("Failed to generate LiveKit token:", err);
    return NextResponse.json(
      { error: "Could not create a meeting session token." },
      { status: 500 }
    );
  }
}
