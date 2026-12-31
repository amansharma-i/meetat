import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { verifyTotp } from "@/lib/auth/crypto";
import { db } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "auth-2fa-disable",
    maxRequests: 10,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { code?: string };
  try {
    body = JSON.parse(rawText) as { code?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const code = (body.code ?? "").replace(/\s+/g, "");

  if (!user.twoFactorEnabled || !user.twoFactorSecret) {
    return NextResponse.json({ ok: true });
  }

  if (!verifyTotp(user.twoFactorSecret, code)) {
    return NextResponse.json(
      { error: "Enter a valid 6-digit authenticator code to disable 2FA." },
      { status: 400 }
    );
  }

  await db.updateUser(user.id, {
    twoFactorEnabled: false,
    twoFactorSecret: null,
    recoveryCodeHashes: [],
    lastTotpCounter: null,
  });

  return NextResponse.json({ ok: true });
}
