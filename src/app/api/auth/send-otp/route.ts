import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { generateOtpCode, hashToken } from "@/lib/auth/crypto";
import { sendOtpEmail } from "@/lib/auth/email";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      email?: string;
      purpose?: "verify" | "login";
    };
    const email = (body.email ?? "").trim().toLowerCase();
    const purpose = body.purpose === "login" ? "login" : "verify";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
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
      const mail = await sendOtpEmail(email, code, purpose);
      if (mail.provider === "dev-log") {
        devNotice = "RESEND_API_KEY not set — OTP printed to server console.";
      }
    }

    return NextResponse.json({ ok: true, email, devNotice });
  } catch (err) {
    console.error("Send OTP error:", err);
    return NextResponse.json({ error: "Could not send code." }, { status: 500 });
  }
}
