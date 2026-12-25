import { NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { buildOtpAuthUri, generateTotpSecret } from "@/lib/auth/crypto";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function POST() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = generateTotpSecret(20);
  await db.updateUser(user.id, { twoFactorSecret: secret });

  return NextResponse.json({
    secret,
    otpauthUri: buildOtpAuthUri(user.email, secret),
  });
}
