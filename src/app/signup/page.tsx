"use client";

import { Suspense, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { AuthShell, OAuthButtons } from "@/components/auth/auth-card";
import { studioSound } from "@/lib/sounds";
import { parseRetryAfter, useCooldown } from "@/lib/use-cooldown";
import { buildAuthHref, sanitizeNextPath } from "@/lib/auth/redirect";

function SignupFormInner() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = sanitizeNextPath(params.get("next"));
  const [step, setStep] = useState<"register" | "otp">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rateCooldown = useCooldown();
  const resendCooldown = useCooldown();

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          rateCooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not create account.");
        return;
      }
      resendCooldown.start(60);
      setNotice(data.devNotice || "Enter the 6-digit code sent to your email.");
      setStep("otp");
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          rateCooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Invalid code.");
        return;
      }
      studioSound.play("join");
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while verifying email.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "verify" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          resendCooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not resend code.");
        return;
      }
      resendCooldown.start(60);
      setNotice(data.devNotice || "A fresh 6-digit code was sent to your email.");
    } catch {
      setError("Network error while resending code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {step === "otp" ? (
        <form onSubmit={handleVerify}>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">
            Verify your email
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            We sent a 6-digit OTP to <span className="text-studio-text">{email}</span>.
          </p>

          {notice && (
            <p className="mt-4 rounded-[9px] bg-signal-dim px-3 py-2 text-[12.5px] text-signal">
              {notice}
            </p>
          )}

          <label
            htmlFor="signup-otp"
            className="mt-5 block text-[13px] font-medium text-studio-secondary"
          >
            Verification code
          </label>
          <input
            id="signup-otp"
            type="text"
            inputMode="numeric"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            autoComplete="one-time-code"
            className="mt-2 h-12 w-full rounded-[10px] bg-studio-deep/80 px-4 text-center font-mono text-[20px] tracking-[0.28em] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
          />

          {error && (
            <p role="alert" className="mt-3 text-[13px] text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || code.length !== 6 || rateCooldown.coolingDown}
            className="mt-5 h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
          >
            {rateCooldown.coolingDown
              ? `Try again in ${rateCooldown.secondsLeft}s`
              : loading
              ? "Verifying..."
              : "Verify & open dashboard"}
          </button>

          <button
            type="button"
            onClick={() => void handleResendOtp()}
            disabled={loading || resendCooldown.coolingDown}
            className="mt-3 w-full text-center text-[13px] text-signal hover:underline disabled:text-studio-muted disabled:no-underline cursor-pointer"
          >
            {resendCooldown.coolingDown
              ? `Resend code in ${resendCooldown.secondsLeft}s`
              : "Resend verification code"}
          </button>
        </form>
      ) : (
        <>
          <h1 className="text-[24px] font-medium tracking-[-0.02em]">
            Create account
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            Schedule rooms, manage waiting rooms, and enable 2FA.
          </p>

          <div className="mt-6">
            <OAuthButtons nextPath={nextPath} />
          </div>

          <div className="my-5 flex items-center gap-3 text-[12px] text-studio-muted">
            <span className="h-px flex-1 bg-hairline" />
            <span>or email</span>
            <span className="h-px flex-1 bg-hairline" />
          </div>

          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label
                htmlFor="signup-name"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                autoComplete="name"
                className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Email
              </label>
              <input
                id="signup-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                autoComplete="email"
                className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 text-[14px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[9px] bg-danger-soft p-3 text-[12.5px] text-studio-text shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" strokeWidth={1.7} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || rateCooldown.coolingDown}
              className="h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
            >
              {rateCooldown.coolingDown
                ? `Try again in ${rateCooldown.secondsLeft}s`
                : loading
                ? "Sending code..."
                : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-center text-[13px] text-studio-muted">
            Already have an account?{" "}
            <Link
              href={buildAuthHref("/login", nextPath)}
              className="text-studio-text hover:text-signal"
            >
              Sign in
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupFormInner />
    </Suspense>
  );
}
