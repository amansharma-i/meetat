"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-card";
import { parseRetryAfter, useCooldown } from "@/lib/use-cooldown";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [devNotice, setDevNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cooldown = useCooldown();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          cooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not send reset email.");
        return;
      }
      cooldown.start(60);
      setDevNotice(data.devNotice || null);
      setSent(true);
    } catch {
      setError("Network error while sending reset email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {sent ? (
        <div>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">
            Check your email
          </h1>
          <p className="mt-2 text-[14px] leading-[1.6] text-studio-secondary">
            If an account exists for <span className="text-studio-text">{email}</span>,
            we sent a 6-digit password reset code via Resend.
          </p>
          {devNotice && (
            <p className="mt-4 rounded-[9px] bg-signal-dim px-3 py-2 text-[12.5px] text-signal">
              {devNotice}
            </p>
          )}
          <Link
            href={`/reset-password?email=${encodeURIComponent(email)}`}
            className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white"
          >
            Enter reset code
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <h1 className="text-[24px] font-medium tracking-[-0.02em]">
            Forgot password
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            Enter your email and we will send a 6-digit reset code.
          </p>

          <label
            htmlFor="forgot-email"
            className="mt-6 block text-[13px] font-medium text-studio-secondary"
          >
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoComplete="email"
            className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
          />

          {error && (
            <p role="alert" className="mt-3 text-[13px] text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || cooldown.coolingDown}
            className="mt-5 h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
          >
            {cooldown.coolingDown
              ? `Try again in ${cooldown.secondsLeft}s`
              : loading
              ? "Sending..."
              : "Send reset code"}
          </button>

          <p className="mt-5 text-center text-[13px] text-studio-muted">
            <Link href="/login" className="hover:text-studio-text">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
