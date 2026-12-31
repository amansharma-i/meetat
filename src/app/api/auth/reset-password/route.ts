import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { hashPassword, hashToken } from "@/lib/auth/crypto";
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
      bucket: "auth-reset",
      maxRequests: 12,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as {
      email?: string;
      code?: string;
      password?: string;
    };
    const email = (body.email ?? "").trim().toLowerCase();
    const code = (body.code ?? "").replace(/\s+/g, "");
    const password = body.password ?? "";

    if (!email || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter your email and 6-digit reset code." },
        { status: 400 }
      );
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const throttleKey = `reset:${email}`;
    const retryAfterSeconds = getAuthThrottleRetryAfter(throttleKey);
    if (retryAfterSeconds > 0) {
      return NextResponse.json(
        {
          error: "Too many invalid reset attempts. Request a new code and try again later.",
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const ok = await db.consumeMatchingToken(email, "password_reset", hashToken(code));
    if (!ok) {
      noteAuthFailure(throttleKey);
      return NextResponse.json(
        { error: "That reset code is invalid or expired." },
        { status: 400 }
      );
    }
    clearAuthFailures(throttleKey);

    const user = await db.findUserByEmail(email);
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    await db.updateUser(user.id, {
      passwordHash: hashPassword(password),
      emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
    });
    // Revoke all existing sessions and pending tokens after a password reset.
    await db.deleteSessionsByUserId(user.id);
    await db.consumeTokensByEmail(email);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json(
      { error: "Could not reset password." },
      { status: 500 }
    );
  }
}
