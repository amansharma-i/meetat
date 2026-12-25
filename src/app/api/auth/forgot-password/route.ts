import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { generateOtpCode, hashToken } from "@/lib/auth/crypto";
import { sendPasswordResetEmail } from "@/lib/auth/email";

export const runtime = "nodejs";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = (body.email ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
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
      const resetUrl = `${SITE_URL}/reset-password?email=${encodeURIComponent(email)}&code=${code}`;
      const mail = await sendPasswordResetEmail(email, resetUrl, code);
      if (mail.provider === "dev-log") {
        devNotice = "RESEND_API_KEY not set — reset code printed to server console.";
      }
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
