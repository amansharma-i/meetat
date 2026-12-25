import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { verifyTotp } from "@/lib/auth/crypto";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as { code?: string };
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
  });

  return NextResponse.json({ ok: true });
}
