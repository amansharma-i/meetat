import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { createSessionCookie } from "@/lib/auth/session";
import { generateSessionToken, hashToken } from "@/lib/auth/crypto";
import { guardApiRequest } from "@/lib/security/guard";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export const runtime = "nodejs";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);

function stateCookieName(provider: string) {
  return `meetat_oauth_state_${provider}`;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function redirectAndClearState(url: string, provider: string): NextResponse {
  const res = NextResponse.redirect(url);
  res.cookies.delete(stateCookieName(provider));
  res.cookies.delete("meetat_oauth_next");
  return res;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> }
) {
  const blocked = await guardApiRequest(request, {
    bucket: "oauth-callback",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const { provider } = await context.params;
  if (provider !== "google" && provider !== "github") {
    return NextResponse.redirect(`${SITE_URL}/login?error=Unsupported+provider`);
  }

  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const savedState = request.cookies.get(stateCookieName(provider))?.value;

  if (!code || !state || !savedState || !safeEqual(state, savedState)) {
    return redirectAndClearState(
      `${SITE_URL}/login?error=${encodeURIComponent("OAuth state mismatch. Please try again.")}`,
      provider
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
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      if (!profile.email_verified) {
        throw new Error("Google account email is not verified");
      }
      providerAccountId = profile.sub;
      email = (profile.email || "").toLowerCase();
      name = profile.name || email.split("@")[0];
      avatarUrl =
        profile.picture && /^https:\/\//i.test(profile.picture)
          ? profile.picture
          : null;
    } else {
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
        avatar_url?: string;
      };
      providerAccountId = String(profile.id);
      name = profile.name || profile.login;
      avatarUrl =
        profile.avatar_url && /^https:\/\//i.test(profile.avatar_url)
          ? profile.avatar_url
          : null;

      // Only accept an email that GitHub reports as verified and primary (or first verified).
      const emailsRes = await fetch("https://api.github.com/user/emails", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const emails = (await emailsRes.json()) as Array<{
        email: string;
        primary: boolean;
        verified: boolean;
      }>;
      const verifiedEmails = Array.isArray(emails)
        ? emails.filter((e) => e && e.verified)
        : [];
      const primary =
        verifiedEmails.find((e) => e.primary) || verifiedEmails[0] || null;
      email = (primary?.email || "").toLowerCase();
    }

    if (!email) {
      throw new Error("No verified email returned by provider");
    }

    const typedProvider = provider as "google" | "github";
    let user =
      (await db.findUserByProvider(typedProvider, providerAccountId)) ||
      (await db.findUserByEmail(email));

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
      const wasUnverified = !user.emailVerifiedAt;
      const hasLink = user.providers.some(
        (p) => p.provider === typedProvider && p.providerAccountId === providerAccountId
      );
      const nextProviders = hasLink
        ? user.providers
        : [...user.providers, { provider: typedProvider, providerAccountId }];
      const patch: Partial<typeof user> = {
        providers: nextProviders,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
        // Always refresh social profile picture from Google/GitHub when available
        avatarUrl: avatarUrl ?? user.avatarUrl,
      };
      // If the account was only an unverified email/password signup, drop those
      // unverified credentials and any sessions/tokens so a squatter cannot keep access.
      if (wasUnverified) {
        patch.passwordHash = null;
        patch.twoFactorEnabled = false;
        patch.twoFactorSecret = null;
        patch.recoveryCodeHashes = [];
      }
      const updated = await db.updateUser(user.id, patch);
      if (updated) user = updated;
      if (wasUnverified) {
        await db.deleteSessionsByUserId(user.id);
        await db.consumeTokensByEmail(email);
      }
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const challengeToken = generateSessionToken();
      await db.createToken({
        email: user.email,
        purpose: "two_factor_challenge",
        codeHash: hashToken(challengeToken),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      });
      const nextAfter2fa = sanitizeNextPath(
        request.cookies.get("meetat_oauth_next")?.value
      );
      const nextQuery =
        nextAfter2fa !== "/dashboard"
          ? `&next=${encodeURIComponent(nextAfter2fa)}`
          : "";
      const res = redirectAndClearState(
        `${SITE_URL}/login?step=2fa&email=${encodeURIComponent(user.email)}${nextQuery}`,
        provider
      );
      res.cookies.set("meetat_2fa_challenge", challengeToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 300,
      });
      return res;
    }

    const nextPath = sanitizeNextPath(
      request.cookies.get("meetat_oauth_next")?.value
    );
    await createSessionCookie(user.id, request.headers.get("user-agent"));
    return redirectAndClearState(`${SITE_URL}${nextPath}`, provider);
  } catch (err) {
    console.error("OAuth callback error:", err);
    return redirectAndClearState(
      `${SITE_URL}/login?error=${encodeURIComponent("Could not complete social sign-in.")}`,
      provider
    );
  }
}
