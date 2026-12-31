"use client";

import { Suspense, useState, FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-card";
import { parseRetryAfter, useCooldown } from "@/lib/use-cooldown";

function ResetFormInner() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState(params.get("code") || "");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cooldown = useCooldown();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          cooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not reset password.");
        return;
      }
      setDone(true);
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {done ? (
        <div>
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-signal-dim text-signal">
            <CheckCircle2 className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <h1 className="mt-4 text-[22px] font-medium tracking-[-0.02em]">
            Password updated
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            You can now sign in with your new password.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <h1 className="text-[24px] font-medium tracking-[-0.02em]">
              Reset password
            </h1>
            <p className="mt-1.5 text-[14px] text-studio-secondary">
              Enter your 6-digit email code and choose a new password.
            </p>
          </div>

          <div>
            <label
              htmlFor="reset-email"
              className="block text-[13px] font-medium text-studio-secondary"
            >
              Email
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
            />
          </div>

          <div>
            <label
              htmlFor="reset-code"
              className="block text-[13px] font-medium text-studio-secondary"
            >
              6-digit reset code
            </label>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder="000000"
              className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 font-mono text-[16px] tracking-[0.2em] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
            />
          </div>

          <div>
            <label
              htmlFor="reset-password"
              className="block text-[13px] font-medium text-studio-secondary"
            >
              New password
            </label>
            <input
              id="reset-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
            />
          </div>

          {error && (
            <p role="alert" className="text-[13px] text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || cooldown.coolingDown}
            className="h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
          >
            {cooldown.coolingDown
              ? `Try again in ${cooldown.secondsLeft}s`
              : loading
              ? "Updating..."
              : "Update password"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetFormInner />
    </Suspense>
  );
}
