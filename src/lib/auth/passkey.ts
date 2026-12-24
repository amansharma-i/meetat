import crypto from "crypto";

export function base64UrlToBuffer(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

export function bufferToBase64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function getRpIdFromRequest(hostHeader: string | null): string {
  if (!hostHeader) return "localhost";
  return hostHeader.split(":")[0].trim().toLowerCase() || "localhost";
}

export function isValidOrigin(
  clientOrigin: string,
  expectedRpId: string
): boolean {
  try {
    const parsed = new URL(clientOrigin);
    const host = parsed.hostname.toLowerCase();
    if (host === expectedRpId) return true;
    if (
      (expectedRpId === "localhost" || expectedRpId === "127.0.0.1") &&
      (host === "localhost" || host === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function verifyAuthenticatorDataFlags(
  authData: Buffer,
  expectedRpId: string
): { ok: boolean; counter: number; reason?: string } {
  if (authData.length < 37) {
    return { ok: false, counter: 0, reason: "Invalid authenticator data length." };
  }

  const rpIdHash = authData.subarray(0, 32);
  const expectedHash = crypto.createHash("sha256").update(expectedRpId).digest();
  if (!crypto.timingSafeEqual(rpIdHash, expectedHash)) {
    return { ok: false, counter: 0, reason: "Passkey RP ID mismatch." };
  }

  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  if (!userPresent) {
    return { ok: false, counter: 0, reason: "User presence flag missing." };
  }

  const counter = authData.readUInt32BE(33);
  return { ok: true, counter };
}

export function verifyWebAuthnAssertionSignature(params: {
  publicKeySpkiBase64: string;
  algorithm: number;
  authenticatorDataB64u: string;
  clientDataJSONB64u: string;
  signatureB64u: string;
}): boolean {
  try {
    const spkiDer = Buffer.from(params.publicKeySpkiBase64, "base64");
    const authData = base64UrlToBuffer(params.authenticatorDataB64u);
    const clientData = base64UrlToBuffer(params.clientDataJSONB64u);
    const signature = base64UrlToBuffer(params.signatureB64u);

    const clientDataHash = crypto.createHash("sha256").update(clientData).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);

    const key = crypto.createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki",
    });

    if (params.algorithm === -7) {
      // ES256 (ECDSA P-256 + SHA-256)
      return crypto.verify("sha256", signedData, key, signature);
    }

    if (params.algorithm === -257) {
      // RS256 (RSASSA-PKCS1-v1_5 + SHA-256)
      return crypto.verify("RSA-SHA256", signedData, key, signature);
    }

    return false;
  } catch {
    return false;
  }
}

export function parseClientData(clientDataJSONB64u: string): {
  type: string;
  challenge: string;
  origin: string;
} | null {
  try {
    const decoded = base64UrlToBuffer(clientDataJSONB64u).toString("utf8");
    const parsed = JSON.parse(decoded) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
    if (!parsed.type || !parsed.challenge || !parsed.origin) return null;
    return {
      type: parsed.type,
      challenge: parsed.challenge,
      origin: parsed.origin,
    };
  } catch {
    return null;
  }
}
