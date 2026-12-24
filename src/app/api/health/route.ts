import { NextRequest, NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const url = (process.env.LIVEKIT_URL ?? "").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim().replace(/^['"]|['"]$/g, "");
  const livekitConfigured = Boolean(url && apiKey && apiSecret && /^wss?:\/\//.test(url));

  let livekitReachable: boolean | undefined;
  let livekitError: string | undefined;

  if (request.nextUrl.searchParams.get("deep") === "1" && livekitConfigured) {
    try {
      const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
      const svc = new RoomServiceClient(httpUrl, apiKey, apiSecret);
      await svc.listRooms();
      livekitReachable = true;
    } catch (err) {
      livekitReachable = false;
      livekitError = err instanceof Error ? err.message : "Could not reach LiveKit server.";
    }
  }

  return NextResponse.json({
    status: "ok",
    service: "meetat",
    timestamp: new Date().toISOString(),
    configured: {
      livekit: livekitConfigured,
      resend: Boolean(process.env.RESEND_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      googleOAuth: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      githubOAuth: Boolean(
        process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ),
      backblazeB2: Boolean(
        process.env.B2_BUCKET &&
          process.env.B2_KEY_ID &&
          process.env.B2_APPLICATION_KEY
      ),
      recaptcha: Boolean(
        process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY &&
          process.env.RECAPTCHA_SECRET_KEY
      ),
      postgres: Boolean(process.env.DATABASE_URL),
    },
    ...(livekitReachable !== undefined
      ? { livekit: { reachable: livekitReachable, error: livekitError } }
      : {}),
  });
}
