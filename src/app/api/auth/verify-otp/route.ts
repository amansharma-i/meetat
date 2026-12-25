import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import { createSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { email?: string; code?: string };
    const email = (body.email ?? "").trim().toLowerCase();
    const code = (body.code ?? "").replace(/\s+/g, "");

    if (!email || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Enter the 6-digit verification code." },
        { status: 400 }
      );
    }

    const valid = await db.consumeMatchingToken(email, "email_otp", hashToken(code));
    if (!valid) {
      return NextResponse.json(
        { error: "That code is invalid or expired." },
        { status: 400 }
      );
    }

    const user = await db.findUserByEmail(email);
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const updated = await db.updateUser(user.id, {
      emailVerifiedAt: user.emailVerifiedAt ?? new Date().toISOString(),
    });

    await createSessionCookie(user.id, request.headers.get("user-agent"));

    return NextResponse.json({
      ok: true,
      user: updated ? getPublicUser(updated) : getPublicUser(user),
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json({ error: "Could not verify code." }, { status: 500 });
  }
}
