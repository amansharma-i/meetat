import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { generateOtpCode, hashPassword, hashToken } from "@/lib/auth/crypto";
import { sendOtpEmail } from "@/lib/auth/email";
import { buildRateLimitHeaders, guardApiRequest } from "@/lib/security/guard";
import { checkRateLimit } from "@/lib/security/defense";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "auth-signup",
      maxRequests: 10,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as {
      name?: string;
      email?: string;
      password?: string;
    };

    const name = (body.name ?? "").trim().slice(0, 64);
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!name) {
      return NextResponse.json({ error: "Enter your full name." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit(email, "signup-email", 3, 10 * 60 * 1000);
    if (!emailLimit.allowed) {
      return NextResponse.json(
        {
          error: "Too many signup verification emails sent to this address. Please wait before trying again.",
          code: "EMAIL_RATE_LIMITED",
          retryAfterSeconds: emailLimit.retryAfterSeconds,
        },
        { status: 429, headers: buildRateLimitHeaders(emailLimit) }
      );
    }

    const existing = await db.findUserByEmail(email);
    if (existing && existing.emailVerifiedAt) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    if (!existing) {
      await db.createUser({
        name,
        email,
        passwordHash,
        emailVerifiedAt: null,
        avatarUrl: null,
        providers: [],
        twoFactorEnabled: false,
        twoFactorSecret: null,
        recoveryCodeHashes: [],
      });
    } else {
      await db.updateUser(existing.id, { name, passwordHash });
      await db.deleteSessionsByUserId(existing.id);
      await db.consumeTokensByEmail(email);
    }

    const code = generateOtpCode(6);
    await db.createToken({
      email,
      purpose: "email_otp",
      codeHash: hashToken(code),
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    const mail = await sendOtpEmail(email, code, "verify");

    return NextResponse.json({
      ok: true,
      email,
      requiresOtp: true,
      devNotice:
        mail.provider === "dev-log"
          ? "RESEND_API_KEY not set — OTP printed to server console."
          : undefined,
    });
  } catch (err) {
    console.error("Signup error:", err);
    return NextResponse.json({ error: "Could not create account." }, { status: 500 });
  }
}
