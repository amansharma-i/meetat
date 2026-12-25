import { NextRequest, NextResponse } from "next/server";
import { EgressClient, EncodedFileOutput, EncodedFileType, S3Upload } from "livekit-server-sdk";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { sanitizeRoomCode } from "@/lib/utils";
import { guardApiRequest } from "@/lib/security/guard";
import { db } from "@/lib/store";

export const runtime = "nodejs";

function getEgressClient(): EgressClient | null {
  const url = (process.env.LIVEKIT_URL ?? "").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim().replace(/^['"]|['"]$/g, "");
  if (!url || !apiKey || !apiSecret) return null;
  const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new EgressClient(httpUrl, apiKey, apiSecret);
}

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
    return NextResponse.json({ error: "Sign in to manage cloud recordings." }, { status: 401 });
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const body = (await request.json()) as {
    action?: "start" | "stop";
    egressId?: string;
  };

  const egress = getEgressClient();
  if (!egress) {
    return NextResponse.json(
      {
        error: "Configure LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET to record.",
        code: "LIVEKIT_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  try {
    if (body.action === "stop" && body.egressId) {
      await egress.stopEgress(body.egressId);
      await db.updateRecordingByEgressId(body.egressId, { status: "ready" });
      return NextResponse.json({ ok: true, recording: false });
    }

    const b2Bucket = process.env.B2_BUCKET || process.env.S3_BUCKET;
    const b2Endpoint = process.env.B2_ENDPOINT || process.env.S3_ENDPOINT;
    const b2AccessKey = process.env.B2_KEY_ID || process.env.S3_ACCESS_KEY_ID;
    const b2Secret = process.env.B2_APPLICATION_KEY || process.env.S3_SECRET_ACCESS_KEY;
    const b2Region = process.env.B2_REGION || process.env.S3_REGION || "us-west-004";

    if (!b2Bucket || !b2AccessKey || !b2Secret) {
      return NextResponse.json(
        {
          error:
            "Backblaze B2 / S3 storage keys are not set yet. Add B2_BUCKET, B2_ENDPOINT, B2_KEY_ID, B2_APPLICATION_KEY, and B2_REGION to .env.local.",
          code: "STORAGE_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const output = new EncodedFileOutput({
      fileType: EncodedFileType.MP4,
      filepath: `recordings/${clean}-${Date.now()}.mp4`,
      output: {
        case: "s3",
        value: new S3Upload({
          bucket: b2Bucket,
          endpoint: b2Endpoint,
          accessKey: b2AccessKey,
          secret: b2Secret,
          region: b2Region,
          forcePathStyle: true,
        }),
      },
    });

    const info = await egress.startRoomCompositeEgress(clean, { file: output }, {
      layout: "grid",
    });

    await db.createRecording({
      roomCode: clean,
      hostId: user.id,
      title: `Recording · ${clean}`,
      egressId: info.egressId,
      url: null,
      status: "recording",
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
