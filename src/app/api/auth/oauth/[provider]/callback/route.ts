import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { createSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = request.cookies.get("meetat_oauth_state")?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(
      `${SITE_URL}/login?error=${encodeURIComponent("OAuth state mismatch. Please try again.")}`
    );
  }

  try {
    let email = "";
    let name = "";
    let avatarUrl: string | null = null;
    let providerAccountId = "";

    if (provider === "google") {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID || "",
          client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: `${SITE_URL}/api/auth/oauth/google/callback`,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) throw new Error("Google token exchange failed");

      const profileRes = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
      );
      const profile = (await profileRes.json()) as {
        sub: string;
        email: string;
        name?: string;
        picture?: string;
      };
      providerAccountId = profile.sub;
      email = (profile.email || "").toLowerCase();
      name = profile.name || email.split("@")[0];
      avatarUrl = profile.picture ?? null;
    } else if (provider === "github") {
      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: process.env.GITHUB_CLIENT_ID || "",
          client_secret: process.env.GITHUB_CLIENT_SECRET || "",
          code,
          redirect_uri: `${SITE_URL}/api/auth/oauth/github/callback`,
        }),
      });
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) throw new Error("GitHub token exchange failed");

      const profileRes = await fetch("https://api.github.com/user", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = (await profileRes.json()) as {
        id: number;
        login: string;
        name?: string | null;
        email?: string | null;
        avatar_url?: string;
      };
      providerAccountId = String(profile.id);
      name = profile.name || profile.login;
      avatarUrl = profile.avatar_url ?? null;
      email = (profile.email || "").toLowerCase();

      if (!email) {
        const emailsRes = await fetch("https://api.github.com/user/emails", {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const emails = (await emailsRes.json()) as Array<{
          email: string;
          primary: boolean;
          verified: boolean;
        }>;
        const primary =
          emails.find((e) => e.primary && e.verified) ||
          emails.find((e) => e.verified) ||
          emails[0];
        email = (primary?.email || "").toLowerCase();
      }
    } else {
      return NextResponse.redirect(`${SITE_URL}/login?error=Unsupported+provider`);
    }

    if (!email) {
      throw new Error("No verified email returned by provider");
    }

    const typedProvider = provider as "google" | "github";
    let user =
      await db.findUserByProvider(typedProvider, providerAccountId) ||
      await db.findUserByEmail(email);

    if (!user) {
      user = await db.createUser({
        email,
        name,
        passwordHash: null,
        emailVerifiedAt: new Date().toISOString(),
        avatarUrl,
        providers: [{ provider: typedProvider, providerAccountId }],
        twoFactorEnabled: false,
        twoFactorSecret: null,
        recoveryCodeHashes: [],
      });
    } else {
      const hasLink = user.providers.some(
        (p) => p.provider === typedProvider && p.providerAccountId === providerAccountId
      );
      const nextProviders = hasLink
        ? user.providers
        : [...user.providers, { provider: typedProvider, providerAccountId }];
      await db.updateUser(user.id, {
        providers: nextProviders,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
        // Always refresh social profile picture from Google/GitHub when available
        avatarUrl: avatarUrl ?? user.avatarUrl,
      });
    }

    await createSessionCookie(user.id, request.headers.get("user-agent"));
    const res = NextResponse.redirect(`${SITE_URL}/dashboard`);
    res.cookies.delete("meetat_oauth_state");
    return res;
  } catch (err) {
    console.error("OAuth callback error:", err);
    return NextResponse.redirect(
      `${SITE_URL}/login?error=${encodeURIComponent("Could not complete social sign-in.")}`
    );
  }
}
