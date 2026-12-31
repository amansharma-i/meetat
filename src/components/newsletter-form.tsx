"use client";

import { useEffect, useState, FormEvent } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { studioSound } from "@/lib/sounds";
import { parseRetryAfter, useCooldown } from "@/lib/use-cooldown";

const STORAGE_KEY = "meetat:newsletter-subscribed";

export function NewsletterForm() {
  const [hydrated, setHydrated] = useState(false);
  const [alreadySubscribed, setAlreadySubscribed] = useState(false);
  const [justSubscribedMessage, setJustSubscribedMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cooldown = useCooldown();

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "true") {
        setAlreadySubscribed(true);
      }
    } catch {
      // Ignore storage errors.
    }
    setHydrated(true);
  }, []);

  // Hide newsletter entirely on future visits once already subscribed
  if (!hydrated || (alreadySubscribed && !justSubscribedMessage)) {
    return null;
  }

  if (justSubscribedMessage) {
    return (
      <div className="w-full max-w-[380px] rounded-[12px] bg-signal-dim p-4 shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-signal" strokeWidth={1.8} />
          <div>
            <p className="text-[13.5px] font-medium text-studio-text">
              You&apos;re subscribed
            </p>
            <p className="mt-1 text-[12.5px] leading-[1.5] text-studio-secondary">
              {justSubscribedMessage}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = email.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);

    try {
      let recaptchaToken: string | undefined;
      const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
      const grecaptcha = (
        window as unknown as {
          grecaptcha?: {
            execute: (key: string, opts: { action: string }) => Promise<string>;
          };
        }
      ).grecaptcha;

      if (siteKey && grecaptcha?.execute) {
        recaptchaToken = await grecaptcha.execute(siteKey, {
          action: "newsletter",
        });
      }

      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: clean, recaptchaToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          cooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not subscribe right now.");
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        // Ignore storage errors.
      }
      studioSound.play("notification");
      setJustSubscribedMessage(
        data.message ||
          "Check your inbox — we sent a confirmation email from MeetAt."
      );
      setAlreadySubscribed(true);
    } catch {
      setError("Network error while subscribing.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[380px] rounded-[14px] glass-tile p-4 sm:p-5">
      <p className="text-[13.5px] font-medium text-studio-text">
        Stay in the loop
      </p>
      <p className="mt-1 text-[12.5px] leading-[1.5] text-studio-muted">
        Product releases, security notes, and new studio features. Confirmation sent to your email.
      </p>
      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="newsletter-email" className="sr-only">
          Email address
        </label>
        <input
          id="newsletter-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          className="h-9 flex-1 rounded-[8px] bg-studio-deep/80 px-3 text-[13px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
        />
        <button
          type="submit"
          disabled={loading || cooldown.coolingDown}
          aria-label="Subscribe to newsletter"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[8px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
        >
          <span>
            {cooldown.coolingDown
              ? `Wait ${cooldown.secondsLeft}s`
              : loading
              ? "Joining..."
              : "Subscribe"}
          </span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-1.5 text-[12px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
