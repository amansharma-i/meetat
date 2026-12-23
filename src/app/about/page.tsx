import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about MeetAt — our mission to build fast, low-cost, privacy-respecting video meetings for 100+ participants.",
};

export default function AboutPage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[960px] flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="font-mono text-[12px] text-signal">About MeetAt</p>
        <h1 className="mt-2.5 text-[32px] font-medium tracking-[-0.025em] sm:text-[44px]">
          Built for clear calls at real scale
        </h1>
        <p className="mt-4 max-w-[680px] text-[16px] leading-[1.65] text-studio-secondary">
          MeetAt started with a simple goal: video conferencing for over 100 people
          should feel fast, calm, and predictable without bloated downloads or punishing
          per-minute SaaS fees.
        </p>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          <div className="rounded-[14px] glass-tile p-5">
            <p className="font-mono text-[26px] font-medium tabular-nums text-studio-text">
              100+
            </p>
            <p className="mt-1 text-[13.5px] text-studio-secondary">
              Concurrent participants per room using LiveKit SFU dynacast
            </p>
          </div>
          <div className="rounded-[14px] glass-tile p-5">
            <p className="font-mono text-[26px] font-medium tabular-nums text-studio-text">
              WebRTC
            </p>
            <p className="mt-1 text-[13.5px] text-studio-secondary">
              Direct browser audio, video, screen share, and whiteboard sync
            </p>
          </div>
          <div className="rounded-[14px] glass-tile p-5">
            <p className="font-mono text-[26px] font-medium tabular-nums text-studio-text">
              Zero lock-in
            </p>
            <p className="mt-1 text-[13.5px] text-studio-secondary">
              Switch between managed cloud and self-hosted infrastructure anytime
            </p>
          </div>
        </div>

        <section className="mt-12 rounded-[16px] glass-panel p-6 sm:p-8 space-y-4 text-[14.5px] leading-[1.7] text-studio-secondary">
          <h2 className="text-[20px] font-medium text-studio-text">
            Our design principles
          </h2>
          <p>
            <strong className="text-studio-text">Respect bandwidth and devices.</strong>{" "}
            Paginated galleries and adaptive streaming ensure laptops and phones stay cool
            and responsive during large town halls.
          </p>
          <p>
            <strong className="text-studio-text">Security by default.</strong>{" "}
            Every room uses scoped server-signed JWT grants, optional passcodes, waiting
            room admission, 2FA authenticator protection, and automated intrusion blocking.
          </p>
          <p>
            <strong className="text-studio-text">Own your stack.</strong>{" "}
            Recordings go straight to your Backblaze B2 bucket, emails go through Resend,
            and AI summaries run on Google Gemini — transparent, modular, and easy to audit.
          </p>
          <div className="pt-2">
            <Link
              href="/signup"
              className="inline-flex h-10 items-center justify-center rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep"
            >
              Create a free account
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
