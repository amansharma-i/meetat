import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import { hashToken, verifyTotp } from "@/lib/auth/crypto";
import { createSessionCookie } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";
import { getClientIp, recordStrike } from "@/lib/security/defense";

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
    const challengeToken = body.challengeToken ?? "";
    const rawCode = (body.code ?? "").trim().toUpperCase().replace(/\s+/g, "");

    if (!email || !challengeToken || !rawCode) {
      return NextResponse.json(
        { error: "Enter your 6-digit code or a recovery code." },
        { status: 400 }
      );
    }

    const user = await db.findUserByEmail(email);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return NextResponse.json({ error: "Invalid verification request." }, { status: 400 });
    }

    const challengeOk = await db.consumeMatchingToken(
      email,
      "two_factor_challenge",
      hashToken(challengeToken)
    );
    if (!challengeOk) {
      return NextResponse.json(
        { error: "Your sign-in challenge expired. Please log in again." },
        { status: 401 }
      );
    }

    let verified = verifyTotp(user.twoFactorSecret, rawCode);

    if (!verified) {
      const candidateHash = hashToken(rawCode);
      const matchIdx = user.recoveryCodeHashes.indexOf(candidateHash);
      if (matchIdx !== -1) {
        verified = true;
        const remaining = user.recoveryCodeHashes.filter((_, i) => i !== matchIdx);
        await db.updateUser(user.id, { recoveryCodeHashes: remaining });
      }
    }

    if (!verified) {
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

    await createSessionCookie(user.id, request.headers.get("user-agent"));
    return NextResponse.json({ ok: true, user: getPublicUser(user) });
  } catch (err) {
    console.error("2FA verify error:", err);
    return NextResponse.json({ error: "Could not verify 2FA code." }, { status: 500 });
  }
}
