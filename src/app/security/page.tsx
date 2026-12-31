import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, Lock, ShieldCheck, ShieldAlert, UserCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Security",
  description:
    "How MeetAt protects video meetings, accounts, and infrastructure with request filtering, 2FA, passcodes, and scoped LiveKit tokens.",
};

const PILLARS = [
  {
    icon: ShieldAlert,
    title: "Request filtering & logging",
    body: "Vulnerability scanners (/.env, /.git, /wp-admin), SQL injection, XSS, and path traversal probes are blocked and logged for review. Ordinary visitors are never automatically IP-banned.",
  },
  {
    icon: KeyRound,
    title: "Scoped LiveKit JWT tokens",
    body: "Host privileges are derived strictly from the verified server session. Unauthenticated guests never receive roomAdmin permissions.",
  },
  {
    icon: Lock,
    title: "Passcodes, room lock & lobby",
    body: "Hosts can require hashed meeting passcodes, lock active rooms, and hold guests in a waiting room until explicitly admitted.",
  },
  {
    icon: UserCheck,
    title: "2FA, OTP & reCAPTCHA v3",
    body: "Passwords are hashed with scrypt, verified with timing-safe comparisons, and backed by WebAuthn passkeys, RFC 6238 TOTP authenticator 2FA (with atomic replay protection), recovery codes, email OTP, and reCAPTCHA v3.",
  },
  {
    icon: ShieldCheck,
    title: "Hardened HTTP headers",
    body: "Every response ships with strict Content-Security-Policy, HSTS, X-Frame-Options: DENY, nosniff, Referrer-Policy, and scoped Permissions-Policy.",
  },
];

export default function SecurityPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[1000px] flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[12px] text-signal">Security architecture</p>
        <h1 className="mt-2.5 text-[32px] font-medium tracking-[-0.025em] sm:text-[44px]">
          Defense in depth for every room
        </h1>
        <p className="mt-4 max-w-[660px] text-[16px] leading-[1.65] text-studio-secondary">
          MeetAt protects accounts, signaling tokens, and meeting media across multiple
          independent security layers.
        </p>

        <div className="mt-12 grid gap-4 sm:grid-cols-2">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <article key={title} className="rounded-[14px] glass-tile p-6">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-signal-dim text-signal">
                <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
              </div>
              <h2 className="mt-4 text-[16px] font-medium text-studio-text">
                {title}
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-studio-secondary">
                {body}
              </p>
            </article>
          ))}
        </div>

        <div className="mt-10 rounded-[14px] glass-panel p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-medium text-studio-text">
              Manage your account security
            </h2>
            <p className="mt-1 text-[13.5px] text-studio-secondary">
              Enable authenticator-app 2FA and review connected OAuth sign-in methods.
            </p>
          </div>
          <Link
            href="/settings/security"
            className="inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-4 text-[13.5px] font-medium text-studio-deep"
          >
            Open Security Settings
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
