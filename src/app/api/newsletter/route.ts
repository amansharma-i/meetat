import { NextRequest, NextResponse } from "next/server";
import { buildRateLimitHeaders, guardApiRequest } from "@/lib/security/guard";
import { checkRateLimit } from "@/lib/security/defense";
import { verifyRecaptchaV3 } from "@/lib/security/recaptcha";
import { sendNewsletterConfirmationEmail } from "@/lib/auth/email";
import { getDb } from "@/lib/mongodb";

export const runtime = "nodejs";

type Subscriber = {
  email: string;
  subscribedAt: string;
};

async function subscribersCollection() {
  const db = await getDb();
  return db.collection<Subscriber>("newsletterSubscribers");
}

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "newsletter",
    maxRequests: 10,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  try {
    const body = JSON.parse(rawText) as {
      email?: string;
      recaptchaToken?: string;
    };
    const email = (body.email ?? "").trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Enter a valid email address." },
        { status: 400 }
      );
    }

    const emailLimit = checkRateLimit(
      email,
      "newsletter-email",
      2,
      10 * 60 * 1000
    );
    if (!emailLimit.allowed) {
      return NextResponse.json(
        {
          error: "Confirmation email was already sent recently. Please check your inbox or wait before retrying.",
          code: "EMAIL_RATE_LIMITED",
          retryAfterSeconds: emailLimit.retryAfterSeconds,
        },
        { status: 429, headers: buildRateLimitHeaders(emailLimit) }
      );
    }

    const captcha = await verifyRecaptchaV3(body.recaptchaToken, "newsletter");
    if (!captcha.ok) {
      return NextResponse.json(
        { error: captcha.reason || "Verification failed." },
        { status: 403 }
      );
    }

    const subscribers = await subscribersCollection();
    const existing = await subscribers.findOne({ email });
    const exists = Boolean(existing);
    if (!exists) {
      await subscribers.updateOne(
        { email },
        { $setOnInsert: { email, subscribedAt: new Date().toISOString() } },
        { upsert: true }
      );
    }

    let emailSent = false;
    let provider: string | undefined;
    try {
      const mail = await sendNewsletterConfirmationEmail(email);
      emailSent = mail.sent;
      provider = mail.provider;
    } catch (err) {
      console.error("[MeetAt newsletter] Email confirmation failed:", err);
    }

    return NextResponse.json({
      ok: true,
      subscribed: true,
      alreadySubscribed: exists,
      emailSent,
      provider,
      message: exists
        ? "You're already subscribed! We've re-sent your confirmation note."
        : emailSent
        ? "You're subscribed! Check your inbox for your confirmation email."
        : "You're subscribed! Thanks for joining MeetAt updates.",
    });
  } catch {
    return NextResponse.json(
      { error: "Could not subscribe right now." },
      { status: 500 }
    );
  }
}
