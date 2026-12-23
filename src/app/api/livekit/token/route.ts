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
  name?: string;
  mode?: "meeting" | "webinar";
  role?: "host" | "participant";
  passcode?: string;
  waitingEntryId?: string;
};

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = guardApiRequest(request, {
      bucket: "livekit-token",
      maxRequests: 30,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as TokenRequestBody;
    const room = sanitizeRoomCode(body.room ?? "");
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
    const meeting = db.findMeetingByRoomCode(room);

    let effectiveRole: "host" | "participant" = "participant";
    let effectiveMode: "meeting" | "webinar" = requestedMode;

    if (meeting) {
      effectiveMode = meeting.mode;
      const isHost = Boolean(currentUser && currentUser.id === meeting.hostId);
      effectiveRole = isHost ? "host" : "participant";

      if (meeting.locked && !isHost) {
        return NextResponse.json(
          { error: "This room is locked by the host.", code: "ROOM_LOCKED" },
          { status: 403 }
        );
      }

      if (meeting.passcodeHash && !isHost) {
        const provided = (body.passcode ?? "").trim();
        if (!provided) {
          return NextResponse.json(
            { error: "This meeting requires a passcode.", code: "PASSCODE_REQUIRED" },
            { status: 401 }
          );
        }
        if (hashToken(provided) !== meeting.passcodeHash) {
          recordStrike(
            getClientIp(request.headers),
            "brute_force",
            "/api/livekit/token",
            `Wrong meeting passcode attempt for ${room}`,
            2
          );
          return NextResponse.json(
            { error: "Incorrect meeting passcode.", code: "INVALID_PASSCODE" },
            { status: 403 }
          );
        }
      }

      if (meeting.waitingRoom && !isHost) {
        const entryId = (body.waitingEntryId ?? "").trim();
        const entry = entryId ? db.findWaitingEntry(entryId) : undefined;
        if (!entry || entry.roomCode !== room) {
          return NextResponse.json(
            { error: "Waiting room admission required.", code: "WAITING_ROOM_REQUIRED" },
            { status: 403 }
          );
        }
        if (entry.status === "denied") {
          return NextResponse.json(
            { error: "The host declined your request to join.", code: "WAITING_ROOM_DENIED" },
            { status: 403 }
          );
        }
        if (entry.status !== "admitted") {
          return NextResponse.json(
            { error: "Waiting for the host to admit you.", code: "WAITING_ROOM_PENDING" },
            { status: 403 }
          );
        }
      }
    } else if (currentUser) {
      effectiveRole = body.role === "host" ? "host" : "participant";
    }

    const url = process.env.LIVEKIT_URL;
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!url || !apiKey || !apiSecret) {
      // Return a helpful error but don't expose secrets
      return NextResponse.json(
        { error: "LiveKit configuration missing. Check .env.local for LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET." },
        { status: 503 }
      );
    }

    const identity = `${effectiveRole}-${crypto.randomUUID().slice(0, 12)}`;
    const canPublish = effectiveMode === "meeting" || effectiveRole === "host";

    const token = new AccessToken(apiKey, apiSecret, {
      identity,
      name: displayName,
      ttl: "4h",
      metadata: JSON.stringify({ role: effectiveRole, mode: effectiveMode }),
    });

    token.addGrant({
      room,
      roomJoin: true,
      canSubscribe: true,
      canPublish,
      canPublishData: true,
      roomAdmin: effectiveRole === "host",
    });

    const jwt = await token.toJwt();

    return NextResponse.json({
      token: jwt,
      url,
      room,
      identity,
      name: displayName,
      role: effectiveRole,
      mode: effectiveMode,
    });
  } catch (err) {
    console.error("Failed to generate LiveKit token:", err);
    return NextResponse.json(
      { error: "Could not create a meeting session token." },
      { status: 500 }
    );
  }
}
