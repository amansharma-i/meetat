import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { generateOtpCode, hashToken } from "@/lib/auth/crypto";
import { sendOtpEmail } from "@/lib/auth/email";
import { guardApiRequest } from "@/lib/security/guard";
import { checkRateLimit, getClientIp } from "@/lib/security/defense";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "auth-send-otp",
      maxRequests: 8,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as {
      email?: string;
      purpose?: "verify" | "login";
    };
    const email = (body.email ?? "").trim().toLowerCase();
    const purpose = body.purpose === "login" ? "login" : "verify";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }

    // Per-email throttle applied before the user lookup so responses don't reveal account existence.
    const emailLimit = checkRateLimit(
      `${getClientIp(request.headers)}:${email}`,
      "send-otp-email",
      4,
      10 * 60 * 1000
    );
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many codes requested for this email. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const user = await db.findUserByEmail(email);
    let devNotice: string | undefined;

    if (user) {
      const code = generateOtpCode(6);
      await db.createToken({
        email,
        purpose: "email_otp",
        codeHash: hashToken(code),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
      try {
        const mail = await sendOtpEmail(email, code, purpose);
        if (mail.provider === "dev-log") {
          devNotice = "RESEND_API_KEY not set — OTP printed to server console.";
        }
      } catch (mailErr) {
        console.error("[MeetAt send-otp] Email delivery failed:", mailErr);
      }
    } else if (process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY) {
      devNotice = "RESEND_API_KEY not set — OTP printed to server console.";
    }

    return NextResponse.json({ ok: true, email, devNotice });
  } catch (err) {
    console.error("Send OTP error:", err);
    return NextResponse.json({ error: "Could not send code." }, { status: 500 });
  }
}
