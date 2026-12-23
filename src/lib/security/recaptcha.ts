export async function verifyRecaptchaV3(
  token: string | undefined,
  expectedAction: string,
  minScore = 0.5
): Promise<{ ok: boolean; score?: number; skipped?: boolean; reason?: string }> {
  const secret = process.env.RECAPTCHA_SECRET_KEY;
  if (!secret) {
    // Gracefully skip verification in local dev until keys are added.
    return { ok: true, skipped: true };
  }

  if (!token) {
    return { ok: false, reason: "Missing reCAPTCHA verification token." };
  }

  try {
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
    });

    const data = (await res.json()) as {
      success?: boolean;
      score?: number;
      action?: string;
    };

    if (!data.success) {
      return { ok: false, reason: "reCAPTCHA verification failed." };
    }
    if (data.action && data.action !== expectedAction) {
      return { ok: false, reason: "reCAPTCHA action mismatch." };
    }
    if (typeof data.score === "number" && data.score < minScore) {
      return {
        ok: false,
        score: data.score,
        reason: "Suspicious activity detected by reCAPTCHA.",
      };
    }

    return { ok: true, score: data.score };
  } catch {
    return { ok: false, reason: "Could not reach reCAPTCHA verification service." };
  }
}
