import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "meetat",
    timestamp: new Date().toISOString(),
    configured: {
      livekit: Boolean(
        process.env.LIVEKIT_URL &&
          process.env.LIVEKIT_API_KEY &&
          process.env.LIVEKIT_API_SECRET
      ),
      resend: Boolean(process.env.RESEND_API_KEY),
      gemini: Boolean(process.env.GEMINI_API_KEY),
      googleOAuth: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      githubOAuth: Boolean(
        process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
      ),
      postgres: Boolean(process.env.DATABASE_URL),
    },
  });
}
