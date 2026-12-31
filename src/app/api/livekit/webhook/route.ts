import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import {
  getWebhookReceiver,
  mapEgressInfoToPatch,
} from "@/lib/livekit-admin";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "livekit-webhook",
    maxRequests: 120,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const receiver = getWebhookReceiver();
  if (!receiver) {
    return NextResponse.json(
      { error: "LiveKit webhook verification is not configured." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader) {
    return NextResponse.json(
      { error: "Missing webhook Authorization header." },
      { status: 401 }
    );
  }

  const rawBody = await request.text();

  let event;
  try {
    event = await receiver.receive(rawBody, authHeader);
  } catch {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  try {
    if (
      (event.event === "egress_started" ||
        event.event === "egress_updated" ||
        event.event === "egress_ended") &&
      event.egressInfo?.egressId
    ) {
      const info = event.egressInfo;
      const existing = await db.findRecordingByEgressId(info.egressId);
      if (existing) {
        const patch = mapEgressInfoToPatch(info);
        await db.updateRecordingByEgressId(info.egressId, patch);

        if (
          event.event === "egress_ended" &&
          existing.status !== patch.status
        ) {
          if (patch.status === "ready") {
            await db.createNotification({
              userId: existing.hostId,
              type: "recording",
              title: `Recording ready: ${existing.roomCode}`,
              message: `Your cloud recording is ready to watch and download from Backblaze B2.`,
              href: "/dashboard",
            });
            await db.logActivity({
              userId: existing.hostId,
              category: "recording",
              action: "Recording ready",
              detail: `Finalized cloud recording for ${existing.roomCode}`,
              roomCode: existing.roomCode,
            });
          } else if (patch.status === "failed") {
            await db.createNotification({
              userId: existing.hostId,
              type: "recording",
              title: `Recording failed: ${existing.roomCode}`,
              message:
                patch.error || "LiveKit could not finalize this recording.",
              href: "/dashboard",
            });
          }
        }
      }
    }

    if (event.event === "room_finished" && event.room?.name) {
      await db.deleteWaitingEntries(event.room.name);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[MeetAt livekit webhook] Processing error:", err);
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
