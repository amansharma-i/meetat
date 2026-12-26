"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, Fingerprint, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { SecurityMonitor } from "@/components/security/security-monitor";
import { studioSound } from "@/lib/sounds";
import { registerPasskey, supportsPasskeys } from "@/lib/webauthn-client";

type SecurityUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  providers: string[];
};

export function SecurityPanel({
  initialUser,
  onTwoFactorChange,
}: {
  initialUser: SecurityUser;
  onTwoFactorChange?: (enabled: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(initialUser.twoFactorEnabled);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // WebAuthn Passkeys
  const [passkeys, setPasskeys] = useState<
    Array<{ id: string; label: string; createdAt: string; lastUsedAt: string | null }>
  >([]);
  const [passkeyLabel, setPasskeyLabel] = useState("");
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [deletingPasskeyId, setDeletingPasskeyId] = useState<string | null>(null);
  const [passkeyMsg, setPasskeyMsg] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [canUsePasskey, setCanUsePasskey] = useState(false);

  useEffect(() => {
    setCanUsePasskey(supportsPasskeys());
    fetch("/api/auth/passkey")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.passkeys) setPasskeys(d.passkeys);
      })
      .catch(() => {});
  }, []);

  const handleAddPasskey = async (e: FormEvent) => {
    e.preventDefault();
    setPasskeyBusy(true);
    setPasskeyMsg(null);
    setPasskeyError(null);
    try {
      const added = await registerPasskey(passkeyLabel.trim() || "This device");
      setPasskeys((prev) => [added, ...prev]);
      setPasskeyLabel("");
      studioSound.play("cohost");
      setPasskeyMsg("Passkey registered. You can now sign in passwordlessly.");
    } catch (err) {
      setPasskeyError(err instanceof Error ? err.message : "Could not add passkey.");
    } finally {
      setPasskeyBusy(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    setPasskeyMsg(null);
    setPasskeyError(null);
    setDeletingPasskeyId(id);
    try {
      const res = await fetch(`/api/auth/passkey?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        setPasskeyError(data.error || "Could not remove passkey.");
        return;
      }
      setPasskeys((prev) => prev.filter((p) => p.id !== id));
      studioSound.play("click");
    } catch (err) {
      setPasskeyError(
        err instanceof Error ? err.message : "Network error while removing passkey."
      );
    } finally {
      setDeletingPasskeyId(null);
    }
  };

  const startSetup = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not start 2FA setup.");
        return;
      }
      setSecret(data.secret);
      setOtpauthUri(data.otpauthUri);
      studioSound.play("click");
    } catch {
      setError("Network error while starting 2FA setup.");
    } finally {
      setLoading(false);
    }
  };

  const confirmEnable = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invalid authenticator code.");
        return;
      }
      studioSound.play("join");
      setEnabled(true);
      onTwoFactorChange?.(true);
      setRecoveryCodes(data.recoveryCodes);
      setSecret(null);
      setOtpauthUri(null);
      setCode("");
    } catch {
      setError("Network error while enabling 2FA.");
    } finally {
      setLoading(false);
    }
  };

  const disableTwoFactor = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Invalid authenticator code.");
        return;
      }
      studioSound.play("click");
      setEnabled(false);
      onTwoFactorChange?.(false);
      setRecoveryCodes(null);
      setCode("");
    } catch {
      setError("Network error while disabling 2FA.");
    } finally {
      setLoading(false);
    }
  };

  const copySecret = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the setup key. Select it and copy manually.");
    }
  };

  return (
    <div className="space-y-6">
        <div>
          <p className="font-mono text-[12px] text-signal">Account security</p>
          <h2 className="mt-1.5 text-[24px] font-medium tracking-[-0.02em]">
            Security, 2FA &amp; Passkeys
          </h2>
          <p className="mt-1 text-[14px] text-studio-secondary">
            Manage authenticator-app two-factor protection, WebAuthn passkeys, and linked OAuth accounts.
          </p>
        </div>

        {/* 2FA Panel */}
        <section className="rounded-[16px] glass-panel p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-studio-raised text-signal">
                {enabled ? (
                  <ShieldCheck className="h-5 w-5" strokeWidth={1.7} />
                ) : (
                  <ShieldOff className="h-5 w-5 text-studio-muted" strokeWidth={1.7} />
                )}
              </div>
              <div>
                <h2 className="text-[16px] font-medium text-studio-text">
                  Authenticator app (TOTP)
                </h2>
                <p className="mt-1 text-[13.5px] text-studio-secondary">
                  {enabled
                    ? "Two-factor authentication is active on your account."
                    : "Require a 6-digit code from Google Authenticator, 1Password, or Authy when signing in."}
                </p>
              </div>
            </div>

            {!enabled && !secret && (
              <button
                type="button"
                onClick={startSetup}
                disabled={loading}
                className="h-9 rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep hover:bg-white cursor-pointer"
              >
                Set up 2FA
              </button>
            )}
          </div>

          {secret && (
            <form onSubmit={confirmEnable} className="mt-6 space-y-4 border-t border-hairline pt-5">
              <p className="text-[13.5px] text-studio-secondary">
                Add this setup key to your authenticator app, then enter the 6-digit code it generates.
              </p>

              <div className="flex items-center justify-between gap-3 rounded-[10px] bg-studio-deep/85 px-4 py-3 shadow-[inset_0_0_0_1px_rgba(237,241,247,0.09)]">
                <code className="break-all font-mono text-[13px] text-signal">{secret}</code>
                <button
                  type="button"
                  onClick={copySecret}
                  className="glass-control inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[7px] px-2.5 text-[12px] cursor-pointer"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-signal" strokeWidth={1.8} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>

              {otpauthUri && (
                <a
                  href={otpauthUri}
                  className="inline-block text-[12.5px] text-signal hover:underline"
                >
                  Open directly in authenticator app
                </a>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 6-digit code"
                  className="h-10 flex-1 rounded-[9px] bg-studio-deep/80 px-3.5 font-mono text-[15px] tracking-[0.18em] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_rgba(45,212,191,0.75)]"
                />
                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="h-10 rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep hover:bg-white disabled:opacity-50 cursor-pointer"
                >
                  Verify &amp; enable
                </button>
              </div>
            </form>
          )}

          {recoveryCodes && (
            <div className="mt-6 rounded-[12px] bg-studio-deep/80 p-4 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.3)]">
              <p className="text-[13px] font-medium text-studio-text">
                Save your recovery codes
              </p>
              <p className="mt-1 text-[12.5px] text-studio-secondary">
                Each code works once if you lose access to your authenticator app.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[13px] text-signal sm:grid-cols-4">
                {recoveryCodes.map((rc) => (
                  <div
                    key={rc}
                    className="rounded-[7px] bg-studio-raised px-2.5 py-1.5 text-center"
                  >
                    {rc}
                  </div>
                ))}
              </div>
            </div>
          )}

          {enabled && !secret && (
            <form onSubmit={disableTwoFactor} className="mt-5 flex flex-col gap-2 border-t border-hairline pt-5 sm:flex-row">
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 6-digit code to disable"
                className="h-10 flex-1 rounded-[9px] bg-studio-deep/80 px-3.5 font-mono text-[14px] text-studio-text shadow-[inset_0_0_0_1px_rgba(237,241,247,0.1)]"
              />
              <button
                type="submit"
                disabled={loading || code.length !== 6}
                className="h-10 rounded-[9px] bg-danger-soft px-4 text-[13px] font-medium text-danger shadow-[inset_0_0_0_1px_rgba(229,72,77,0.35)] disabled:opacity-50 cursor-pointer"
              >
                Disable 2FA
              </button>
            </form>
          )}

          {error && (
            <p role="alert" className="mt-4 text-[13px] text-danger">
              {error}
            </p>
          )}
        </section>

        {/* Passkeys (WebAuthn) */}
        <section className="rounded-[16px] glass-panel p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-signal-dim text-signal">
              <Fingerprint className="h-5 w-5" strokeWidth={1.7} />
            </div>
            <div>
              <h2 className="text-[16px] font-medium text-studio-text">
                Passkeys (Face ID, Touch ID, Windows Hello)
              </h2>
              <p className="mt-1 text-[13.5px] text-studio-secondary">
                Sign in with hardware-backed phishing-resistant cryptography instead of typing a password.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddPasskey} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={passkeyLabel}
              onChange={(e) => setPasskeyLabel(e.target.value)}
              placeholder="Label (e.g. Work Laptop, iPhone)"
              className="h-10 flex-1 rounded-[9px] bg-studio-deep/80 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
            />
            <button
              type="submit"
              disabled={passkeyBusy || !canUsePasskey}
              className="h-10 rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
            >
              {passkeyBusy ? "Follow browser prompt..." : "Add passkey"}
            </button>
          </form>

          {!canUsePasskey && (
            <p className="text-[12px] text-amber">
              Your current browser does not expose WebAuthn passkeys. Try Chrome, Edge, or Safari over HTTPS/localhost.
            </p>
          )}
          {passkeyMsg && <p className="text-[12.5px] text-signal">{passkeyMsg}</p>}
          {passkeyError && (
            <p role="alert" className="text-[12.5px] text-danger">
              {passkeyError}
            </p>
          )}

          <div className="divide-y divide-hairline rounded-[10px] bg-studio-deep/55">
            {passkeys.length === 0 ? (
              <p className="p-3.5 text-[13px] text-studio-muted">
                No passkeys registered yet.
              </p>
            ) : (
              passkeys.map((pk) => (
                <div
                  key={pk.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]"
                >
                  <div>
                    <p className="font-medium text-studio-text">{pk.label}</p>
                    <p className="font-mono text-[11px] text-studio-muted">
                      Added {new Date(pk.createdAt).toLocaleDateString()}
                      {pk.lastUsedAt
                        ? ` · Last used ${new Date(pk.lastUsedAt).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeletePasskey(pk.id)}
                    disabled={deletingPasskeyId === pk.id}
                    aria-label={`Remove passkey ${pk.label}`}
                    className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-studio-muted hover:text-danger disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Connected accounts */}
        <section className="rounded-[16px] glass-tile p-6">
          <h2 className="text-[16px] font-medium text-studio-text">
            Sign-in methods
          </h2>
          <div className="mt-4 divide-y divide-hairline text-[13.5px]">
            <div className="flex items-center justify-between py-3">
              <span className="text-studio-secondary">Email ({initialUser.email})</span>
              <span className="font-mono text-[12px] text-signal">
                {initialUser.emailVerified ? "Verified" : "Pending"}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-studio-secondary">Google OAuth</span>
              <span className="font-mono text-[12px] text-studio-muted">
                {initialUser.providers.includes("google") ? "Connected" : "Not linked"}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-studio-secondary">GitHub OAuth</span>
              <span className="font-mono text-[12px] text-studio-muted">
                {initialUser.providers.includes("github") ? "Connected" : "Not linked"}
              </span>
            </div>
          </div>
        </section>

        {/* Security event log (admin only) */}
        <SecurityMonitor />
    </div>
  );
}

export function SecurityClient({ initialUser }: { initialUser: SecurityUser }) {
  return (
    <div className="min-h-dvh bg-studio-bg text-studio-text">
      <header className="border-b border-hairline bg-studio-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[960px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 text-[13px] text-studio-secondary hover:text-studio-text"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.6} />
              <span>Dashboard</span>
            </Link>
            <span className="h-4 w-px bg-hairline" />
            <BrandMark />
          </div>
          <SoundToggle compact />
        </div>
      </header>

      <main className="mx-auto max-w-[820px] px-4 py-10 sm:px-6">
        <SecurityPanel initialUser={initialUser} />
      </main>
    </div>
  );
}
