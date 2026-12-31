import { NextRequest, NextResponse } from "next/server";
import { EncodedFileOutput, EncodedFileType, S3Upload } from "livekit-server-sdk";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { sanitizeRoomCode } from "@/lib/utils";
import { guardApiRequest } from "@/lib/security/guard";
import { db } from "@/lib/store";
import { getEgressClient, getStorageConfig } from "@/lib/livekit-admin";

export const runtime = "nodejs";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "recording",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to manage cloud recordings." },
      { status: 401 }
    );
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  const isHost = meeting.hostId === user.id;
  const isCoHost = (meeting.coHostEmails ?? []).some(
    (e) => e.toLowerCase() === user.email.toLowerCase()
  );
  if (!isHost && !isCoHost) {
    return NextResponse.json(
      { error: "Only the host or co-host can manage cloud recordings." },
      { status: 403 }
    );
  }

  let body: { action?: string; egressId?: string };
  try {
    body = (await request.json()) as { action?: string; egressId?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (body.action !== "start" && body.action !== "stop") {
    return NextResponse.json(
      { error: "Action must be either start or stop." },
      { status: 400 }
    );
  }

  const egress = getEgressClient();
  if (!egress) {
    return NextResponse.json(
      {
        error:
          "Configure LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET to record.",
        code: "LIVEKIT_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  try {
    if (body.action === "stop") {
      const egressId = (body.egressId ?? "").trim();
      if (!egressId) {
        return NextResponse.json(
          { error: "An egress id is required to stop a recording." },
          { status: 400 }
        );
      }
      const recording = await db.findRecordingByEgressId(egressId);
      if (!recording || recording.roomCode !== clean) {
        return NextResponse.json(
          { error: "Recording not found for this meeting." },
          { status: 404 }
        );
      }
      if (!isHost && recording.hostId !== user.id) {
        return NextResponse.json(
          { error: "Only the host or the recording owner can stop this recording." },
          { status: 403 }
        );
      }
      await egress.stopEgress(egressId);
      await db.logActivity({
        userId: user.id,
        category: "recording",
        action: "Cloud recording stopped",
        detail: `Stopped recording for ${meeting.title} (${clean}); finalizing upload.`,
        roomCode: clean,
      });
      return NextResponse.json({
        ok: true,
        recording: false,
        finalizing: true,
      });
    }

    const storage = getStorageConfig();
    if (!storage.configured) {
      return NextResponse.json(
        {
          error:
            "Backblaze B2 / S3 storage keys are not set yet. Add B2_BUCKET, B2_ENDPOINT, B2_KEY_ID, B2_APPLICATION_KEY, and B2_REGION to .env.local.",
          code: "STORAGE_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const storageKey = `recordings/${clean}-${Date.now()}.mp4`;
    const output = new EncodedFileOutput({
      fileType: EncodedFileType.MP4,
      filepath: storageKey,
      output: {
        case: "s3",
        value: new S3Upload({
          bucket: storage.bucket,
          endpoint: storage.endpoint,
          accessKey: storage.accessKey,
          secret: storage.secret,
          region: storage.region,
          forcePathStyle: true,
        }),
      },
    });

    const info = await egress.startRoomCompositeEgress(
      clean,
      { file: output },
      { layout: "grid" }
    );

    await db.createRecording({
      roomCode: clean,
      hostId: user.id,
      title: `Recording · ${meeting.title}`,
      egressId: info.egressId,
      url: null,
      storageKey,
      storage: "b2",
      status: "recording",
    });

    await db.logActivity({
      userId: user.id,
      category: "recording",
      action: "Cloud recording started",
      detail: `Started recording ${meeting.title} (${clean}) to Backblaze B2`,
      roomCode: clean,
    });

    return NextResponse.json({
      ok: true,
      recording: true,
      egressId: info.egressId,
    });
  } catch (err) {
    console.error("Recording egress error:", err);
    return NextResponse.json(
      { error: "Could not start or stop cloud recording." },
      { status: 500 }
    );
  }
}
