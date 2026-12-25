import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { buildOtpAuthUri, generateTotpSecret } from "@/lib/auth/crypto";
import { db } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "auth-2fa-setup",
    maxRequests: 10,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.twoFactorEnabled) {
    return NextResponse.json(
      { error: "Two-factor authentication is already enabled. Disable it first to set up a new key." },
      { status: 409 }
    );
  }

  const secret = generateTotpSecret(20);
  await db.updateUser(user.id, { twoFactorSecret: secret });

  return NextResponse.json({
    secret,
    otpauthUri: buildOtpAuthUri(user.email, secret),
  });
}
