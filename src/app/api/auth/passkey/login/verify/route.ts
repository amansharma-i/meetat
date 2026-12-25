import { NextRequest, NextResponse } from "next/server";
import { db, getPublicUser } from "@/lib/store";
import { hashToken } from "@/lib/auth/crypto";
import { createSessionCookie } from "@/lib/auth/session";
import {
  base64UrlToBuffer,
  getRpIdFromRequest,
  isValidOrigin,
  parseClientData,
  verifyAuthenticatorDataFlags,
  verifyWebAuthnAssertionSignature,
} from "@/lib/auth/passkey";
import { guardApiRequest } from "@/lib/security/guard";
import { getClientIp, recordStrike } from "@/lib/security/defense";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "passkey-login-verify",
    maxRequests: 15,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  try {
    const body = JSON.parse(rawText) as {
      credentialId?: string;
      authenticatorData?: string;
      clientDataJSON?: string;
      signature?: string;
    };

    if (
      !body.credentialId ||
      !body.authenticatorData ||
      !body.clientDataJSON ||
      !body.signature
    ) {
      return NextResponse.json(
        { error: "Incomplete passkey assertion." },
        { status: 400 }
      );
    }

    const passkey = await db.findPasskeyByCredentialId(body.credentialId);
    if (!passkey) {
      await recordStrike(
        getClientIp(request.headers),
        "brute_force",
        "/api/auth/passkey/login/verify",
        "Unknown passkey credential attempted",
        2
      );
      return NextResponse.json({ error: "Passkey not recognized." }, { status: 401 });
    }

    const user = await db.findUserById(passkey.userId);
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const clientData = parseClientData(body.clientDataJSON);
    if (!clientData || clientData.type !== "webauthn.get") {
      return NextResponse.json({ error: "Invalid assertion data." }, { status: 400 });
    }

    const rpId = getRpIdFromRequest(request.headers.get("host"));
    if (!isValidOrigin(clientData.origin, rpId)) {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }

    const challengeHash = hashToken(clientData.challenge);
    const challengeOk =
      await db.consumeMatchingToken(user.email, "passkey_login", challengeHash) ||
      await db.consumeMatchingToken("__discoverable__", "passkey_login", challengeHash);

    if (!challengeOk) {
      return NextResponse.json(
        { error: "Passkey sign-in challenge expired." },
        { status: 400 }
      );
    }

    const authCheck = verifyAuthenticatorDataFlags(
      base64UrlToBuffer(body.authenticatorData),
      rpId
    );
    if (!authCheck.ok) {
      return NextResponse.json(
        { error: authCheck.reason || "Authenticator data invalid." },
        { status: 401 }
      );
    }

    // Anti-replay counter check (when authenticator uses non-zero counters)
    if (passkey.counter > 0 && authCheck.counter <= passkey.counter) {
      return NextResponse.json(
        { error: "Passkey replay detected." },
        { status: 401 }
      );
    }

    const sigOk = verifyWebAuthnAssertionSignature({
      publicKeySpkiBase64: passkey.publicKeySpkiBase64,
      algorithm: passkey.algorithm,
      authenticatorDataB64u: body.authenticatorData,
      clientDataJSONB64u: body.clientDataJSON,
      signatureB64u: body.signature,
    });

    if (!sigOk) {
      await recordStrike(
        getClientIp(request.headers),
        "brute_force",
        "/api/auth/passkey/login/verify",
        `Invalid passkey signature for ${user.email}`,
        3
      );
      return NextResponse.json(
        { error: "Invalid passkey signature." },
        { status: 401 }
      );
    }

    await db.updatePasskeyCounter(passkey.id, authCheck.counter);
    await createSessionCookie(user.id, request.headers.get("user-agent"));

    await db.logActivity({
      userId: user.id,
      category: "auth",
      action: "Signed in with passkey",
      detail: `Authenticated via "${passkey.label}"`,
      roomCode: null,
    });

    return NextResponse.json({ ok: true, user: getPublicUser(user) });
  } catch (err) {
    console.error("Passkey login error:", err);
    return NextResponse.json(
      { error: "Could not verify passkey sign-in." },
      { status: 500 }
    );
  }
}
