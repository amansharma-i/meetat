import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";
import {
  getRoomServiceClient,
  getStorageConfig,
  readLiveKitConfig,
} from "@/lib/livekit-admin";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "health-get",
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (blocked) return blocked;
  const { url, apiKey, apiSecret } = readLiveKitConfig();
  const livekitConfigured = Boolean(
    url && apiKey && apiSecret && /^wss?:\/\//.test(url)
  );
  const storage = getStorageConfig();
  const deep = request.nextUrl.searchParams.get("deep") === "1";

  let livekitReachable: boolean | undefined;
  let livekitError: string | undefined;
  let mongoReachable: boolean | undefined;
  let mongoError: string | undefined;

  if (deep) {
    const checks: Promise<void>[] = [];

    if (livekitConfigured) {
      checks.push(
        (async () => {
          try {
            const svc = getRoomServiceClient();
            if (!svc) throw new Error("LiveKit client unavailable.");
            await svc.listRooms();
            livekitReachable = true;
          } catch (err) {
            livekitReachable = false;
            livekitError =
              err instanceof Error
                ? err.message
                : "Could not reach LiveKit server.";
          }
        })()
      );
    }

    checks.push(
      (async () => {
        try {
          const mongo = await getDb();
          await mongo.command({ ping: 1 });
          mongoReachable = true;
        } catch (err) {
          mongoReachable = false;
          mongoError =
            err instanceof Error ? err.message : "Could not reach MongoDB.";
        }
      })()
    );

    await Promise.all(checks);
  }

  const healthy =
    !deep || (mongoReachable !== false && livekitReachable !== false);

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "meetat",
      timestamp: new Date().toISOString(),
      configured: {
        livekit: livekitConfigured,
        resend: Boolean(process.env.RESEND_API_KEY?.trim()),
        gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
        googleOAuth: Boolean(
          process.env.GOOGLE_CLIENT_ID?.trim() &&
            process.env.GOOGLE_CLIENT_SECRET?.trim()
        ),
        githubOAuth: Boolean(
          process.env.GITHUB_CLIENT_ID?.trim() &&
            process.env.GITHUB_CLIENT_SECRET?.trim()
        ),
        backblazeB2: storage.configured,
        recaptcha: Boolean(
          process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY?.trim() &&
            process.env.RECAPTCHA_SECRET_KEY?.trim()
        ),
        mongodb: Boolean(process.env.MONGODB_URI?.trim()),
        authSecret: Boolean(process.env.AUTH_SECRET?.trim()),
      },
      ...(deep
        ? {
            mongodb: { reachable: mongoReachable, error: mongoError },
            ...(livekitReachable !== undefined
              ? { livekit: { reachable: livekitReachable, error: livekitError } }
              : {}),
          }
        : {}),
    },
    { status: healthy ? 200 : 503 }
  );
}
