"use client";

function toBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64u: string): ArrayBuffer {
  const padded = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function supportsPasskeys(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator.credentials?.create === "function"
  );
}

export async function registerPasskey(label: string) {
  if (!supportsPasskeys()) {
    throw new Error("Passkeys are not supported in this browser.");
  }

  const optRes = await fetch("/api/auth/passkey/register/options", {
    method: "POST",
  });
  const opts = await optRes.json();
  if (!optRes.ok) {
    throw new Error(opts.error || "Could not start passkey setup.");
  }

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rp: opts.rp,
      user: {
        ...opts.user,
        id: fromBase64Url(opts.user.id),
      },
      pubKeyCredParams: opts.pubKeyCredParams,
      timeout: opts.timeout,
      authenticatorSelection: opts.authenticatorSelection,
      excludeCredentials: (opts.excludeCredentials ?? []).map(
        (c: { id: string; type: "public-key" }) => ({
          ...c,
          id: fromBase64Url(c.id),
        })
      ),
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("Passkey registration was cancelled.");
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const spki = response.getPublicKey?.();
  if (!spki) {
    throw new Error(
      "Your browser did not provide the public key (try Chrome, Edge, or Safari)."
    );
  }

  const spkiBase64 = btoa(
    String.fromCharCode(...new Uint8Array(spki))
  );
  const authData = response.getAuthenticatorData?.();
  if (!authData) {
    throw new Error("Authenticator data unavailable.");
  }

  const verifyRes = await fetch("/api/auth/passkey/register/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credentialId: toBase64Url(credential.rawId),
      publicKeySpkiBase64: spkiBase64,
      algorithm: response.getPublicKeyAlgorithm?.() ?? -7,
      authenticatorData: toBase64Url(authData),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      transports: response.getTransports?.() ?? [],
      label,
    }),
  });
  const verified = await verifyRes.json();
  if (!verifyRes.ok) {
    throw new Error(verified.error || "Passkey verification failed.");
  }
  return verified.passkey;
}

export async function loginWithPasskey(email?: string) {
  if (!supportsPasskeys()) {
    throw new Error("Passkeys are not supported in this browser.");
  }

  const optRes = await fetch("/api/auth/passkey/login/options", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email?.trim() || undefined }),
  });
  const opts = await optRes.json();
  if (!optRes.ok) {
    throw new Error(opts.error || "Could not start passkey sign-in.");
  }

  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rpId: opts.rpId,
      timeout: opts.timeout,
      userVerification: opts.userVerification,
      allowCredentials: opts.allowCredentials?.map(
        (c: { id: string; type: "public-key"; transports?: AuthenticatorTransport[] }) => ({
          ...c,
          id: fromBase64Url(c.id),
        })
      ),
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("Passkey sign-in was cancelled.");
  }

  const response = credential.response as AuthenticatorAssertionResponse;
  const verifyRes = await fetch("/api/auth/passkey/login/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      credentialId: toBase64Url(credential.rawId),
      authenticatorData: toBase64Url(response.authenticatorData),
      clientDataJSON: toBase64Url(response.clientDataJSON),
      signature: toBase64Url(response.signature),
    }),
  });
  const verified = await verifyRes.json();
  if (!verifyRes.ok) {
    throw new Error(verified.error || "Passkey sign-in failed.");
  }
  return verified as
    | { ok: true; user: { id: string; email: string; name: string } }
    | { ok: true; requires2fa: true; email: string; challengeToken: string };
}
