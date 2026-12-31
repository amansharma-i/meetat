import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import {
  createPresignedDownloadUrl,
  getEgressClient,
  mapEgressInfoToPatch,
} from "@/lib/livekit-admin";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "recordings-get",
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let recordings = await db.listRecordingsByHost(user.id);

  // Reconcile up to 5 active recordings directly with LiveKit Egress so status
  // still updates cleanly when webhooks aren't reachable (e.g. local/staging).
  const active = recordings
    .filter((r) => r.status === "recording" && r.egressId)
    .slice(0, 5);
  if (active.length > 0) {
    const egress = getEgressClient();
    if (egress) {
      await Promise.all(
        active.map(async (rec) => {
          try {
            const list = await egress.listEgress({
              egressId: rec.egressId!,
            });
            const info = list[0];
            if (!info) return;
            const patch = mapEgressInfoToPatch(info);
            if (patch.status !== rec.status || patch.url || patch.storageKey) {
              await db.updateRecordingByEgressId(rec.egressId!, patch);
            }
          } catch {
            // Keep existing status if LiveKit cannot be reached right now.
          }
        })
      );
      recordings = await db.listRecordingsByHost(user.id);
    }
  }

  const enriched = recordings.map((r) => {
    let downloadUrl: string | null = null;
    if (r.status === "ready") {
      if (r.storageKey) {
        downloadUrl = createPresignedDownloadUrl(r.storageKey, 3600);
      }
      if (!downloadUrl && r.url && /^https:\/\//i.test(r.url)) {
        downloadUrl = r.url;
      }
    }
    return {
      ...r,
      downloadUrl,
    };
  });

  return NextResponse.json({ recordings: enriched });
}

export async function DELETE(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "recordings-delete",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Recording id required." }, { status: 400 });
  }
  const deleted = await db.deleteRecording(id, user.id);
  if (!deleted) {
    return NextResponse.json({ error: "Recording not found." }, { status: 404 });
  }
  await db.logActivity({
    userId: user.id,
    category: "recording",
    action: "Recording removed",
    detail: "Removed a recording record from your workspace",
    roomCode: null,
  });
  return NextResponse.json({ ok: true });
}
