import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms and acceptable use rules for MeetAt video meetings and conferencing.",
};

export default function TermsPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[820px] flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[12px] text-signal">Legal</p>
        <h1 className="mt-2 text-[32px] font-medium tracking-[-0.025em] sm:text-[40px]">
          Terms of Service
        </h1>
        <p className="mt-2 text-[13px] text-studio-muted">Last updated: December 23, 2026</p>

        <div className="mt-8 space-y-6 rounded-[16px] glass-panel p-6 sm:p-8 text-[14.5px] leading-[1.7] text-studio-secondary">
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">1. Acceptable use</h2>
            <p className="mt-2">
              You agree not to use MeetAt to distribute malware, run automated attacks,
              attempt unauthorized access, bypass room locks or passcodes, or violate any
              applicable laws.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">2. Accounts &amp; security</h2>
            <p className="mt-2">
              You are responsible for keeping your password, authenticator app, and recovery
              codes secure. We recommend enabling two-factor authentication for all host
              accounts.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">3. Recording consent</h2>
            <p className="mt-2">
              Hosts must notify and obtain any legally required consent from participants
              before starting cloud recording or live caption transcription.
            </p>
          </section>
          <section>
            <h2 className="text-[17px] font-medium text-studio-text">4. Availability &amp; liability</h2>
            <p className="mt-2">
              MeetAt is provided on an as-is basis. While we design for high reliability and
              availability, we are not liable for network interruptions outside our control.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
