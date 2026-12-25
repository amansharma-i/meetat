import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import { bufferToBase64Url, getRpIdFromRequest } from "@/lib/auth/passkey";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const challenge = bufferToBase64Url(crypto.randomBytes(32));
  const rpId = getRpIdFromRequest(request.headers.get("host"));

  await db.createToken({
    email: user.email,
    purpose: "passkey_register",
    codeHash: hashToken(challenge),
    expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  });

  const existing = (await db.listPasskeysByUser(user.id)).map((p) => ({
    id: p.credentialId,
    type: "public-key" as const,
  }));

  return NextResponse.json({
    challenge,
    rp: { name: "MeetAt", id: rpId },
    user: {
      id: bufferToBase64Url(Buffer.from(user.id)),
      name: user.email,
      displayName: user.name,
    },
    pubKeyCredParams: [
      { alg: -7, type: "public-key" },
      { alg: -257, type: "public-key" },
    ],
    timeout: 60000,
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
    excludeCredentials: existing,
  });
}
