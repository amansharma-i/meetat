import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export const runtime = "nodejs";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "oauth-start",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const { provider } = await context.params;
  const state = crypto.randomBytes(16).toString("hex");
  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get("next"));
  const cookieOpts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  };

  if (provider === "google") {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return NextResponse.redirect(
        `${SITE_URL}/login?error=${encodeURIComponent(
          "Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.local."
        )}`
      );
    }
    const redirectUri = `${SITE_URL}/api/auth/oauth/google/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", "openid email profile");
    authUrl.searchParams.set("state", state);

    const res = NextResponse.redirect(authUrl);
    res.cookies.set("meetat_oauth_state_google", state, cookieOpts);
    res.cookies.set("meetat_oauth_next", nextPath, cookieOpts);
    return res;
  }

  if (provider === "github") {
    const clientId = process.env.GITHUB_CLIENT_ID;
    if (!clientId) {
      return NextResponse.redirect(
        `${SITE_URL}/login?error=${encodeURIComponent(
          "GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to .env.local."
        )}`
      );
    }
    const redirectUri = `${SITE_URL}/api/auth/oauth/github/callback`;
    const authUrl = new URL("https://github.com/login/oauth/authorize");
    authUrl.searchParams.set("client_id", clientId);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", "read:user user:email");
    authUrl.searchParams.set("state", state);

    const res = NextResponse.redirect(authUrl);
    res.cookies.set("meetat_oauth_state_github", state, cookieOpts);
    res.cookies.set("meetat_oauth_next", nextPath, cookieOpts);
    return res;
  }

  return NextResponse.redirect(`${SITE_URL}/login?error=Unsupported+provider`);
}
