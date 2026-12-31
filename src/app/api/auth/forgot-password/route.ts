import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { generateOtpCode, hashToken } from "@/lib/auth/crypto";
import { sendPasswordResetEmail } from "@/lib/auth/email";
import { buildRateLimitHeaders, guardApiRequest } from "@/lib/security/guard";
import { checkRateLimit, getClientIp } from "@/lib/security/defense";

export const runtime = "nodejs";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "auth-forgot",
      maxRequests: 8,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as { email?: string };
    const email = (body.email ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    // Per-IP+email and global per-email throttles run before user lookup to prevent
    // both reset-email bombing (even across rotating IPs) and account enumeration.
    const emailIpLimit = checkRateLimit(
      `${getClientIp(request.headers)}:${email}`,
      "forgot-password-email-ip",
      3,
      10 * 60 * 1000
    );
    const emailGlobalLimit = checkRateLimit(
      email,
      "forgot-password-email-global",
      5,
      10 * 60 * 1000
    );
    const activeLimit = !emailIpLimit.allowed
      ? emailIpLimit
      : !emailGlobalLimit.allowed
      ? emailGlobalLimit
      : null;
    if (activeLimit) {
      return NextResponse.json(
        {
          error: "Too many reset requests for this email. Please wait before trying again.",
          code: "EMAIL_RATE_LIMITED",
          retryAfterSeconds: activeLimit.retryAfterSeconds,
        },
        { status: 429, headers: buildRateLimitHeaders(activeLimit) }
      );
    }

    const user = await db.findUserByEmail(email);
    let devNotice: string | undefined;

    if (user) {
      const code = generateOtpCode(6);
      await db.createToken({
        email,
        purpose: "password_reset",
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
      const resetUrl = `${SITE_URL}/reset-password?email=${encodeURIComponent(email)}`;
      try {
        const mail = await sendPasswordResetEmail(email, resetUrl, code);
        if (mail.provider === "dev-log") {
          devNotice = "RESEND_API_KEY not set — reset code printed to server console.";
        }
      } catch (mailErr) {
        console.error("[MeetAt forgot-password] Email delivery failed:", mailErr);
      }
    } else if (process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY) {
      devNotice = "RESEND_API_KEY not set — reset code printed to server console.";
    }

    // Always return success to prevent account enumeration.
    return NextResponse.json({ ok: true, email, devNotice });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Could not send password reset email." },
      { status: 500 }
    );
  }
}
