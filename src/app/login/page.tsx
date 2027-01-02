"use client";

import { Suspense, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Fingerprint, ShieldCheck } from "lucide-react";
import { AuthShell, OAuthButtons } from "@/components/auth/auth-card";
import { studioSound } from "@/lib/sounds";
import { loginWithPasskey } from "@/lib/webauthn-client";
import { parseRetryAfter, useCooldown } from "@/lib/use-cooldown";
import { buildAuthHref, sanitizeNextPath } from "@/lib/auth/redirect";

function LoginFormInner() {
  const router = useRouter();
  const params = useSearchParams();
  const nextPath = sanitizeNextPath(params.get("next"));
  const initialError = params.get("error");
  const initialStep = params.get("step") === "2fa" ? "2fa" : "credentials";

  const [step, setStep] = useState<"credentials" | "otp" | "2fa">(initialStep);
  const [email, setEmail] = useState(params.get("email") || "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [challengeToken, setChallengeToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const rateCooldown = useCooldown();
  const otpResendCooldown = useCooldown();

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          rateCooldown.start(parseRetryAfter(res, data));
        }
        if (data.code === "EMAIL_NOT_VERIFIED") {
          setStep("otp");
          setNotice("Check your email for a 6-digit verification code.");
        } else {
          setError(data.error || "Sign-in failed.");
        }
        return;
      }

      if (data.requires2fa) {
        setChallengeToken(data.challengeToken);
        setCode("");
        setStep("2fa");
        return;
      }

      studioSound.play("join");
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const result = await loginWithPasskey(email || undefined);
      if ("requires2fa" in result && result.requires2fa) {
        setEmail(result.email || email);
        setChallengeToken(result.challengeToken || "");
        setCode("");
        setStep("2fa");
        return;
      }
      studioSound.play("join");
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtpLogin = async () => {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "login" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          otpResendCooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Could not send code.");
        return;
      }
      otpResendCooldown.start(60);
      setStep("otp");
      setCode("");
      setNotice(data.devNotice || "We sent a 6-digit sign-in code to your email.");
    } catch {
      setError("Network error while sending code.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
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
      if (data.requires2fa) {
        setChallengeToken(data.challengeToken || "");
        setCode("");
        setStep("2fa");
        return;
      }
      studioSound.play("join");
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, challengeToken, code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 429) {
          rateCooldown.start(parseRetryAfter(res, data));
        }
        setError(data.error || "Invalid authenticator code.");
        return;
      }
      studioSound.play("join");
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error while verifying 2FA.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {step === "2fa" ? (
        <form onSubmit={handleVerify2fa}>
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-signal-dim text-signal">
            <ShieldCheck className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <h1 className="mt-4 text-[22px] font-medium tracking-[-0.02em]">
            Two-factor verification
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            Enter the 6-digit code from your authenticator app or a recovery code.
          </p>

          <label
            htmlFor="tfa-code"
            className="mt-6 block text-[13px] font-medium text-studio-secondary"
          >
            Verification code
          </label>
          <input
            id="tfa-code"
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="123456 or XXXXX-XXXXX"
            autoComplete="one-time-code"
            className="mt-2 h-11 w-full rounded-[10px] bg-studio-deep/80 px-3.5 font-mono text-[15px] tracking-[0.12em] text-studio-text placeholder:tracking-normal placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
          />

          {error && (
            <p role="alert" className="mt-3 text-[13px] text-danger">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading || rateCooldown.coolingDown}
            className="mt-5 h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
          >
            {rateCooldown.coolingDown
              ? `Try again in ${rateCooldown.secondsLeft}s`
              : loading
              ? "Verifying..."
              : "Verify & sign in"}
          </button>

          <button
            type="button"
            onClick={() => setStep("credentials")}
            className="mt-3 w-full text-center text-[13px] text-studio-muted hover:text-studio-secondary cursor-pointer"
          >
            Use a different account
          </button>
        </form>
      ) : step === "otp" ? (
        <form onSubmit={handleVerifyOtp}>
          <h1 className="text-[22px] font-medium tracking-[-0.02em]">
            Enter verification code
          </h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            We sent a 6-digit code to <span className="text-studio-text">{email}</span>.
          </p>

          {notice && (
            <p className="mt-4 rounded-[9px] bg-signal-dim px-3 py-2 text-[12.5px] text-signal">
              {notice}
            </p>
          )}

          <label
            htmlFor="otp-code"
            className="mt-5 block text-[13px] font-medium text-studio-secondary"
          >
            6-digit code
          </label>
          <input
            id="otp-code"
            type="text"
            inputMode="numeric"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            placeholder="000000"
            autoComplete="one-time-code"
            className="mt-2 h-12 w-full rounded-[10px] bg-studio-deep/80 px-4 text-center font-mono text-[20px] tracking-[0.28em] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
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
              ? "Checking..."
              : "Verify & continue"}
          </button>

          <button
            type="button"
            onClick={handleSendOtpLogin}
            disabled={loading || otpResendCooldown.coolingDown}
            className="mt-3 w-full text-center text-[13px] text-signal hover:underline disabled:text-studio-muted disabled:no-underline cursor-pointer"
          >
            {otpResendCooldown.coolingDown
              ? `Resend code in ${otpResendCooldown.secondsLeft}s`
              : "Resend code"}
          </button>

          <button
            type="button"
            onClick={() => setStep("credentials")}
            className="mt-3 w-full text-center text-[13px] text-studio-muted hover:text-studio-secondary cursor-pointer"
          >
            Back to password sign-in
          </button>
        </form>
      ) : (
        <>
          <h1 className="text-[24px] font-medium tracking-[-0.02em]">Sign in</h1>
          <p className="mt-1.5 text-[14px] text-studio-secondary">
            Access your scheduled rooms, host controls, and security settings.
          </p>

          <div className="mt-6">
            <OAuthButtons nextPath={nextPath} />
          </div>

          <div className="my-5 flex items-center gap-3 text-[12px] text-studio-muted">
            <span className="h-px flex-1 bg-hairline" />
            <span>or email</span>
            <span className="h-px flex-1 bg-hairline" />
          </div>

          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-[13px] font-medium text-studio-secondary"
              >
                Email
              </label>
              <input
                id="login-email"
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
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-[13px] font-medium text-studio-secondary"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[12px] text-studio-muted hover:text-signal transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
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
                ? "Signing in..."
                : "Sign in"}
            </button>
          </form>

          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handlePasskeyLogin()}
              disabled={loading}
              className="glass-control inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] text-[12.5px] font-medium text-studio-text cursor-pointer"
            >
              <Fingerprint className="h-4 w-4 text-signal" strokeWidth={1.7} />
              Sign in with Passkey
            </button>
            <button
              type="button"
              onClick={handleSendOtpLogin}
              disabled={loading || otpResendCooldown.coolingDown}
              className="glass-control h-10 rounded-[10px] text-[12.5px] font-medium text-studio-secondary hover:text-studio-text disabled:opacity-50 cursor-pointer"
            >
              {otpResendCooldown.coolingDown
                ? `Wait ${otpResendCooldown.secondsLeft}s`
                : "Email me an OTP"}
            </button>
          </div>

          <p className="mt-6 text-center text-[13px] text-studio-muted">
            New to MeetAt?{" "}
            <Link
              href={buildAuthHref("/signup", nextPath)}
              className="text-studio-text hover:text-signal"
            >
              Create account
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginFormInner />
    </Suspense>
  );
}
