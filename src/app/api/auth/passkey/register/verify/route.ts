import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import {
  base64UrlToBuffer,
  getWebAuthnConfig,
  isValidOrigin,
  parseClientData,
  validatePasskeyPublicKey,
  verifyAuthenticatorDataFlags,
} from "@/lib/auth/passkey";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rawText = await request.text();
    const blocked = await guardApiRequest(request, {
      bucket: "passkey-register-verify",
      maxRequests: 15,
      windowMs: 60_000,
      rawBody: rawText,
    });
    if (blocked) return blocked;

    const body = JSON.parse(rawText) as {
      credentialId?: string;
      publicKeySpkiBase64?: string;
      algorithm?: number;
      authenticatorData?: string;
      clientDataJSON?: string;
      label?: string;
      transports?: string[];
    };

    if (
      !body.credentialId ||
      !body.publicKeySpkiBase64 ||
      !body.clientDataJSON ||
      !body.authenticatorData
    ) {
      return NextResponse.json(
        { error: "Incomplete passkey registration payload." },
        { status: 400 }
      );
    }
    if (!/^[A-Za-z0-9_-]{16,1024}$/.test(body.credentialId)) {
      return NextResponse.json({ error: "Invalid credential identifier." }, { status: 400 });
    }
    if (body.algorithm !== -7 && body.algorithm !== -257) {
      return NextResponse.json({ error: "Unsupported passkey algorithm." }, { status: 400 });
    }

    const clientData = parseClientData(body.clientDataJSON);
    if (!clientData || clientData.type !== "webauthn.create") {
      return NextResponse.json({ error: "Invalid client data." }, { status: 400 });
    }

    const { rpId, origin } = getWebAuthnConfig(request.headers);
    if (!isValidOrigin(clientData.origin, origin)) {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }

    const challengeValid = await db.consumeMatchingToken(
      user.email,
      "passkey_register",
      hashToken(clientData.challenge)
    );
    if (!challengeValid) {
      return NextResponse.json(
        { error: "Passkey challenge expired. Please try again." },
        { status: 400 }
      );
    }

    const authCheck = verifyAuthenticatorDataFlags(
      base64UrlToBuffer(body.authenticatorData),
      rpId,
      { requireUserVerification: true, requireAttestation: true }
    );
    if (!authCheck.ok) {
      return NextResponse.json(
        { error: authCheck.reason || "Authenticator verification failed." },
        { status: 400 }
      );
    }

    if (!validatePasskeyPublicKey(body.publicKeySpkiBase64, body.algorithm)) {
      return NextResponse.json(
        { error: "Invalid passkey public key for the chosen algorithm." },
        { status: 400 }
      );
    }

    const existingCredential = await db.findPasskeyByCredentialId(body.credentialId);
    if (existingCredential) {
      return NextResponse.json(
        { error: "This passkey is already registered." },
        { status: 409 }
      );
    }

    const saved = await db.createPasskey({
      userId: user.id,
      credentialId: body.credentialId,
      publicKeySpkiBase64: body.publicKeySpkiBase64,
      algorithm: body.algorithm,
      counter: authCheck.counter,
      label: (body.label ?? "Device Passkey").trim().slice(0, 48) || "Device Passkey",
      transports: Array.isArray(body.transports) ? body.transports : undefined,
    });

    await db.logActivity({
      userId: user.id,
      category: "auth",
      action: "Passkey registered",
      detail: `Added passkey "${saved.label}" for passwordless sign-in`,
      roomCode: null,
    });
    await db.createNotification({
      userId: user.id,
      type: "security",
      title: "New passkey added",
      message: `Passkey "${saved.label}" is now active on your account.`,
      href: "/settings/security",
    });

    return NextResponse.json({
      ok: true,
      passkey: {
        id: saved.id,
        label: saved.label,
        algorithm: saved.algorithm,
        createdAt: saved.createdAt,
        lastUsedAt: saved.lastUsedAt,
      },
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return NextResponse.json(
        { error: "This passkey is already registered." },
        { status: 409 }
      );
    }
    console.error("Passkey register error:", err);
    return NextResponse.json(
      { error: "Could not register passkey." },
      { status: 500 }
    );
  }
}
