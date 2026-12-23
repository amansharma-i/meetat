"use client";

import { useEffect, useState, FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { studioSound } from "@/lib/sounds";

const STORAGE_KEY = "meetat:newsletter-subscribed";

export function NewsletterForm() {
  const [hydrated, setHydrated] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === "true") {
        setSubscribed(true);
      }
    } catch {
      // Ignore storage errors.
    }
    setHydrated(true);
  }, []);

  // Hide newsletter entirely once the visitor has already subscribed
  if (!hydrated || subscribed) {
    return null;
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
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not subscribe.");
        return;
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        // Ignore storage errors.
      }
      studioSound.play("message");
      setSubscribed(true);
    } catch {
      setError("Network error while subscribing.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[360px]">
      <p className="text-[13px] font-medium text-studio-text">
        Product updates
      </p>
      <p className="mt-1 text-[12.5px] text-studio-muted">
        Occasional release notes. No spam.
      </p>
      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2">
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
          className="h-9 flex-1 rounded-[8px] bg-studio-surface px-3 text-[13px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
        />
        <button
          type="submit"
          disabled={loading}
          aria-label="Subscribe to newsletter"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-[8px] bg-studio-text px-3 text-[12.5px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
        >
          <span>{loading ? "..." : "Join"}</span>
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
