import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import {
  generateRecoveryCodes,
  hashToken,
  verifyTotp,
} from "@/lib/auth/crypto";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.twoFactorSecret) {
    return NextResponse.json(
      { error: "Start 2FA setup first." },
      { status: 400 }
    );
  }

  const body = (await request.json()) as { code?: string };
  const code = (body.code ?? "").replace(/\s+/g, "");

  if (!verifyTotp(user.twoFactorSecret, code)) {
    return NextResponse.json(
      { error: "That 6-digit authenticator code is invalid." },
      { status: 400 }
    );
  }

  const recoveryCodes = generateRecoveryCodes(8);
  await db.updateUser(user.id, {
    twoFactorEnabled: true,
    recoveryCodeHashes: recoveryCodes.map((c) => hashToken(c)),
  });

  return NextResponse.json({
    ok: true,
    recoveryCodes,
  });
}
