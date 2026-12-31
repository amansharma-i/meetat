import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import { findMatchingTotpStep, hashToken } from "@/lib/auth/crypto";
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
      bucket: "auth-2fa",
      maxRequests: 10,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as {
      email?: string;
      challengeToken?: string;
      code?: string;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const challengeToken =
      body.challengeToken || request.cookies.get("meetat_2fa_challenge")?.value || "";
    const rawCode = (body.code ?? "").trim().toUpperCase().replace(/\s+/g, "");

    if (!email || !challengeToken || !rawCode) {
      return NextResponse.json(
        { error: "Enter your 6-digit code or a recovery code." },
        { status: 400 }
      );
    }

    const throttleKey = `2fa:${email}`;
    const retryAfterSeconds = getAuthThrottleRetryAfter(throttleKey);
    if (retryAfterSeconds > 0) {
      return NextResponse.json(
        {
          error: "Too many invalid verification attempts. Please log in again later.",
          code: "RATE_LIMITED",
          retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
      );
    }

    const user = await db.findUserByEmail(email);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }

    // Validate the challenge without consuming it yet so a typo doesn't burn the sign-in.
    const challenge = await db.findValidToken(
      email,
      "two_factor_challenge",
      hashToken(challengeToken)
    );
    if (!challenge) {
      return NextResponse.json(
        { error: "Your sign-in challenge expired. Please log in again." },
        { status: 401 }
      );
    }

    let verified = false;
    const matchedStep = findMatchingTotpStep(user.twoFactorSecret, rawCode);
    if (matchedStep !== null) {
      // Atomic replay protection: each TOTP time step can only be used once.
      verified = await db.consumeTotpStep(user.id, matchedStep);
    }

    if (!verified) {
      // Atomic single-use recovery code consumption.
      const candidateHash = hashToken(rawCode);
      verified = await db.pullRecoveryCodeHash(user.id, candidateHash);
    }

    if (!verified) {
      noteAuthFailure(throttleKey);
      await recordStrike(
        getClientIp(request.headers),
        "brute_force",
        "/api/auth/2fa/verify",
        `Failed 2FA verification for ${email}`,
        2
      );
      return NextResponse.json(
        { error: "Invalid authenticator or recovery code." },
        { status: 401 }
      );
    }

    const consumed = await db.consumeTokenById(challenge.id);
    if (!consumed) {
      return NextResponse.json(
        { error: "Your sign-in challenge expired. Please log in again." },
        { status: 401 }
      );
    }
    clearAuthFailures(throttleKey);

    const freshUser = (await db.findUserById(user.id)) ?? user;
    await createSessionCookie(user.id, request.headers.get("user-agent"));
    const res = NextResponse.json({ ok: true, user: getPublicUser(freshUser) });
    res.cookies.delete("meetat_2fa_challenge");
    return res;
  } catch (err) {
    console.error("2FA verify error:", err);
    return NextResponse.json({ error: "Could not verify 2FA code." }, { status: 500 });
  }
}
