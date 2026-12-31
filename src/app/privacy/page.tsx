import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How MeetAt collects, uses, and protects your personal information.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[820px] flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[12px] text-signal">Legal</p>
        <h1 className="mt-2 text-[32px] font-medium tracking-[-0.025em] sm:text-[40px]">
          Privacy Policy
        </h1>
        <p className="mt-2 text-[13px] text-studio-muted">Last updated: December 23, 2026</p>

        <div className="mt-8 space-y-6 rounded-[16px] glass-panel p-6 sm:p-8 text-[14.5px] leading-[1.7] text-studio-secondary">
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">1. Information we collect</h2>
            <p className="mt-2">
              We collect account information you provide (name, email, hashed password,
              optional WebAuthn passkey public keys, and optional OAuth profile from Google
              or GitHub), meeting metadata (room code, schedule, hashed passcode), and
              security telemetry (IP address and threat events strictly for abuse prevention),
              stored in MongoDB with automatic expiration on temporary tokens and logs.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">2. Audio, video &amp; recordings</h2>
            <p className="mt-2">
              Live audio and video are transmitted in real time over WebRTC via LiveKit. We
              only store recordings when a host explicitly starts recording, saving files to
              the configured Backblaze B2 bucket.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">3. Third-party services</h2>
            <p className="mt-2">
              MeetAt may use LiveKit (real-time media), Resend (transactional OTP &amp; reset
              emails), Google Gemini (optional meeting summaries when triggered by a user),
              Google reCAPTCHA v3 (bot prevention), and Backblaze B2 (cloud recordings).
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">4. Data retention &amp; deletion</h2>
            <p className="mt-2">
              Hosts can delete scheduled meetings and recording records directly from their
              dashboard at any time. Security logs are automatically trimmed to preserve only
              recent operational events.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
