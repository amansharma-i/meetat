import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { verifyRecaptchaV3 } from "@/lib/security/recaptcha";
import { sendNewsletterConfirmationEmail } from "@/lib/auth/email";

export const runtime = "nodejs";

const DATA_DIR = path.join(process.cwd(), ".meetat-data");
const NEWSLETTER_FILE = path.join(DATA_DIR, "newsletter.json");

type Subscriber = {
  email: string;
  subscribedAt: string;
};

function readSubscribers(): Subscriber[] {
  try {
    if (!fs.existsSync(NEWSLETTER_FILE)) return [];
    return JSON.parse(fs.readFileSync(NEWSLETTER_FILE, "utf8")) as Subscriber[];
  } catch {
    return [];
  }
}

function writeSubscribers(list: Subscriber[]) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${NEWSLETTER_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
  fs.renameSync(tmp, NEWSLETTER_FILE);
}

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = guardApiRequest(request, {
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

    const captcha = await verifyRecaptchaV3(body.recaptchaToken, "newsletter");
    if (!captcha.ok) {
      return NextResponse.json(
        { error: captcha.reason || "Verification failed." },
        { status: 403 }
      );
    }

    const list = readSubscribers();
    const exists = list.some((s) => s.email === email);
    if (!exists) {
      list.push({ email, subscribedAt: new Date().toISOString() });
      writeSubscribers(list);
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
