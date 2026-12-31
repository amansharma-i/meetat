import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import {
  generateRecoveryCodes,
  hashToken,
  verifyTotp,
} from "@/lib/auth/crypto";
import { db } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "auth-2fa-enable",
    maxRequests: 10,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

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

  let body: { code?: string };
  try {
    body = JSON.parse(rawText) as { code?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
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
    lastTotpCounter: null,
  });

  return NextResponse.json({
    ok: true,
    recoveryCodes,
  });
}
