import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import {
  generateSessionToken,
  hashToken,
  verifyPassword,
} from "@/lib/auth/crypto";
import { createSessionCookie } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";
import {
  clearAuthFailures,
  getAuthThrottleRetryAfter,
  getClientIp,
  noteAuthFailure,
  recordStrike,
} from "@/lib/security/defense";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "auth-login",
      maxRequests: 12,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as { email?: string; password?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Enter your email and password." },
        { status: 400 }
      );
    }

    const throttleKey = `login:${email}`;
    const retryAfterSeconds = getAuthThrottleRetryAfter(throttleKey, 8);
    if (retryAfterSeconds > 0) {
      return NextResponse.json(
        {
          error: "Too many sign-in attempts. Please wait before trying again.",
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const user = await db.findUserByEmail(email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      noteAuthFailure(throttleKey);
      await recordStrike(
        getClientIp(request.headers),
        "brute_force",
        "/api/auth/login",
        `Failed login attempt for ${email}`,
        1
      );
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }
    clearAuthFailures(throttleKey);

    if (!user.emailVerifiedAt) {
      return NextResponse.json(
        {
          error: "Verify your email address first.",
          code: "EMAIL_NOT_VERIFIED",
          email: user.email,
        },
        { status: 403 }
      );
    }

    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const challengeToken = generateSessionToken();
      await db.createToken({
        email: user.email,
        purpose: "two_factor_challenge",
        codeHash: hashToken(challengeToken),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      });
      return NextResponse.json({
        ok: true,
        requires2fa: true,
        email: user.email,
        challengeToken,
      });
    }

    await createSessionCookie(user.id, request.headers.get("user-agent"));
    return NextResponse.json({ ok: true, user: getPublicUser(user) });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Could not sign in." }, { status: 500 });
  }
}
