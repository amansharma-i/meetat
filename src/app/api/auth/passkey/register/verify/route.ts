import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import {
  base64UrlToBuffer,
  getRpIdFromRequest,
  isValidOrigin,
  parseClientData,
  verifyAuthenticatorDataFlags,
} from "@/lib/auth/passkey";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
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

    const clientData = parseClientData(body.clientDataJSON);
    if (!clientData || clientData.type !== "webauthn.create") {
      return NextResponse.json({ error: "Invalid client data." }, { status: 400 });
    }

    const rpId = getRpIdFromRequest(request.headers.get("host"));
    if (!isValidOrigin(clientData.origin, rpId)) {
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
      rpId
    );
    if (!authCheck.ok) {
      return NextResponse.json(
        { error: authCheck.reason || "Authenticator verification failed." },
        { status: 400 }
      );
    }

    const algorithm = body.algorithm === -257 ? -257 : -7;
    const saved = await db.createPasskey({
      userId: user.id,
      credentialId: body.credentialId,
      publicKeySpkiBase64: body.publicKeySpkiBase64,
      algorithm,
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
    console.error("Passkey register error:", err);
    return NextResponse.json(
      { error: "Could not register passkey." },
      { status: 500 }
    );
  }
}
