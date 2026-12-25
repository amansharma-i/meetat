import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import { bufferToBase64Url, getWebAuthnConfig } from "@/lib/auth/passkey";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "passkey-login-opts",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const email = (body.email ?? "").trim().toLowerCase();
  const challenge = bufferToBase64Url(crypto.randomBytes(32));
  const { rpId } = getWebAuthnConfig(request.headers);

  const user = email ? await db.findUserByEmail(email) : undefined;
  // Store challenge scoped to email or "__discoverable__".
  // Login option requests must not invalidate another in-progress challenge.
  await db.createToken(
    {
      email: user ? user.email : "__discoverable__",
      purpose: "passkey_login",
      codeHash: hashToken(challenge),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
    },
    { replaceExisting: false }
  );

  const allowCredentials = user
    ? (await db.listPasskeysByUser(user.id)).map((p) => ({
        id: p.credentialId,
        type: "public-key" as const,
        transports: p.transports,
      }))
    : undefined;

  return NextResponse.json({
    challenge,
    rpId,
    timeout: 60000,
    userVerification: "required",
    allowCredentials:
      allowCredentials && allowCredentials.length > 0
        ? allowCredentials
        : undefined,
  });
}
