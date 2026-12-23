import { NextRequest, NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";

export const runtime = "nodejs";

function getRoomService(): RoomServiceClient | null {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!url || !apiKey || !apiSecret) return null;
  const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
}

export async function POST(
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
    return NextResponse.json({ error: "Only the host can perform this action." }, { status: 403 });
  }

  const body = (await request.json()) as {
    action?: "mute_all" | "kick" | "promote" | "demote" | "toggle_lock" | "toggle_lobby";
    identity?: string;
  };

  if (body.action === "toggle_lock") {
    const updated = db.updateMeeting(clean, { locked: !meeting.locked });
    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "toggle_lobby") {
    const updated = db.updateMeeting(clean, { waitingRoom: !meeting.waitingRoom });
    return NextResponse.json({ ok: true, meeting: updated });
  }

  const svc = getRoomService();
  if (!svc) {
    return NextResponse.json(
      { error: "LiveKit is not configured yet." },
      { status: 503 }
    );
  }

  try {
    if (body.action === "mute_all") {
      const participants = await svc.listParticipants(clean);
      await Promise.all(
        participants.flatMap((p) =>
          p.tracks
            .filter((t) => t.source === 1 && !t.muted)
            .map((t) => svc.mutePublishedTrack(clean, p.identity, t.sid, true))
        )
      );
      return NextResponse.json({ ok: true });
    }

    if (!body.identity) {
      return NextResponse.json({ error: "Participant identity required." }, { status: 400 });
    }

    if (body.action === "kick") {
      await svc.removeParticipant(clean, body.identity);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "promote") {
      await svc.updateParticipant(clean, body.identity, undefined, {
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "demote") {
      await svc.updateParticipant(clean, body.identity, undefined, {
        canPublish: false,
        canSubscribe: true,
        canPublishData: true,
      });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    console.error("Host control error:", err);
    return NextResponse.json(
      { error: "Could not apply host control action." },
      { status: 500 }
    );
  }
}
