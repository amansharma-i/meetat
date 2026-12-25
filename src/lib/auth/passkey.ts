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

// Derive the expected WebAuthn RP ID and origin from configuration rather than
// trusting the request Host header. Falls back to the request host only when
// NEXT_PUBLIC_SITE_URL is not configured (local development).
export function getWebAuthnConfig(headers?: Headers): {
  rpId: string;
  origin: string;
} {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (siteUrl) {
    try {
      const parsed = new URL(siteUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return { rpId: parsed.hostname.toLowerCase(), origin: parsed.origin };
      }
    } catch {
      // Fall through to request header fallback.
    }
  }
  const host = headers?.get("host")?.split(",")[0]?.trim().toLowerCase();
  if (host) {
    const forwardedProto = headers
      ?.get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const proto = forwardedProto || (local ? "http" : "https");
    try {
      const parsed = new URL(`${proto}://${host}`);
      return { rpId: parsed.hostname.toLowerCase(), origin: parsed.origin };
    } catch {
      // Ignore malformed host header.
    }
  }
  return { rpId: "localhost", origin: "http://localhost:3000" };
}

export function isValidOrigin(
  clientOrigin: string,
  expectedOrigin: string
): boolean {
  try {
    const client = new URL(clientOrigin);
    const expected = new URL(expectedOrigin);
    if (client.origin === expected.origin) return true;
    const host = client.hostname.toLowerCase();
    const expectedRpId = expected.hostname.toLowerCase();
    // Local development: tolerate localhost / 127.0.0.1 host aliases on the same port.
    if (
      (expectedRpId === "localhost" || expectedRpId === "127.0.0.1") &&
      (host === "localhost" || host === "127.0.0.1") &&
      client.port === expected.port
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
  expectedRpId: string,
  options?: { requireUserVerification?: boolean; requireAttestation?: boolean }
): { ok: boolean; counter: number; flags?: number; reason?: string } {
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
  if (options?.requireUserVerification && (flags & 0x04) === 0) {
    return {
      ok: false,
      counter: 0,
      reason: "User verification was required for this passkey.",
    };
  }
  if (options?.requireAttestation && (flags & 0x40) === 0) {
    return {
      ok: false,
      counter: 0,
      reason: "Attested credential data missing from registration.",
    };
  }

  const counter = authData.readUInt32BE(33);
  return { ok: true, counter, flags };
}

export function validatePasskeyPublicKey(
  publicKeySpkiBase64: string,
  algorithm: number
): boolean {
  try {
    const spkiDer = Buffer.from(publicKeySpkiBase64, "base64");
    if (spkiDer.length < 32) return false;
    const key = crypto.createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki",
    });
    if (algorithm === -7) {
      return (
        key.asymmetricKeyType === "ec" &&
        key.asymmetricKeyDetails?.namedCurve === "prime256v1"
      );
    }
    if (algorithm === -257) {
      return (
        key.asymmetricKeyType === "rsa" &&
        (key.asymmetricKeyDetails?.modulusLength ?? 0) >= 2048
      );
    }
    return false;
  } catch {
    return false;
  }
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
