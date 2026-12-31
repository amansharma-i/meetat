import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import { generateSessionToken, hashToken } from "@/lib/auth/crypto";
import { createSessionCookie } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";
import {
  clearAuthFailures,
  getAuthThrottleRetryAfter,
  noteAuthFailure,
} from "@/lib/security/defense";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "auth-verify-otp",
      maxRequests: 15,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as { email?: string; code?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    const code = (body.code ?? "").replace(/\s+/g, "");

    if (!email || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const throttleKey = `otp:${email}`;
    const retryAfterSeconds = getAuthThrottleRetryAfter(throttleKey);
    if (retryAfterSeconds > 0) {
      return NextResponse.json(
        {
          error: "Too many invalid codes. Request a new code and try again later.",
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const valid = await db.consumeMatchingToken(email, "email_otp", hashToken(code));
    if (!valid) {
      noteAuthFailure(throttleKey);
      return NextResponse.json(
        { error: "That code is invalid or expired." },
        { status: 400 }
      );
    }
    clearAuthFailures(throttleKey);

    const user = await db.findUserByEmail(email);
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const updated = await db.updateUser(user.id, {
      emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
    });
    const freshUser = updated ?? user;

    if (freshUser.twoFactorEnabled && freshUser.twoFactorSecret) {
      const challengeToken = generateSessionToken();
      await db.createToken({
        email: freshUser.email,
        purpose: "two_factor_challenge",
        codeHash: hashToken(challengeToken),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      });
      return NextResponse.json({
        ok: true,
        requires2fa: true,
        email: freshUser.email,
        challengeToken,
      });
    }

    await createSessionCookie(freshUser.id, request.headers.get("user-agent"));

    return NextResponse.json({
      ok: true,
      user: getPublicUser(freshUser),
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ error: "Could not verify code." }, { status: 500 });
  }
}
