import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Details about the essential cookies and local preferences used by MeetAt.",
};

export default function CookiesPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[820px] flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[12px] text-signal">Legal</p>
        <h1 className="mt-2 text-[32px] font-medium tracking-[-0.025em] sm:text-[40px]">
          Cookie Policy
        </h1>
        <p className="mt-2 text-[13px] text-studio-muted">Last updated: December 23, 2026</p>

        <div className="mt-8 space-y-6 rounded-[16px] glass-panel p-6 sm:p-8 text-[14.5px] leading-[1.7] text-studio-secondary">
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">Essential cookies</h2>
            <p className="mt-2">
              <code className="font-mono text-studio-text">meetat_session</code> keeps you
              signed in securely via HTTP-only, SameSite=Lax storage.{" "}
              <code className="font-mono text-studio-text">meetat_oauth_state_google</code> and{" "}
              <code className="font-mono text-studio-text">meetat_oauth_state_github</code> protect
              OAuth sign-in flows against CSRF attacks, and{" "}
              <code className="font-mono text-studio-text">meetat_2fa_challenge</code> holds
              short-lived two-factor verification challenges.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">Local preferences</h2>
            <p className="mt-2">
              MeetAt stores your chosen theme (dark, light, or system), sound-cue mute state,
              display name, cookie consent decision, and newsletter subscription state in
              your browser&apos;s local storage so your experience stays consistent.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">Managing cookies</h2>
            <p className="mt-2">
              You can clear cookies or local storage in your browser settings at any time.
              Clearing essential cookies will sign you out of active sessions.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
