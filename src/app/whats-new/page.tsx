import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { WhatsNewClient } from "@/components/whats-new/whats-new-client";
import { CHANGELOG_ENTRIES } from "@/lib/changelog";

export const metadata: Metadata = {
  title: "What's New",
  description:
    "Follow MeetAt's complete product roadmap and release history from initial launch to the latest updates.",
  alternates: {
    canonical: "/whats-new",
  },
};

export default function WhatsNewPage() {
  const latest = CHANGELOG_ENTRIES[0];

  return (
    <div className="relative min-h-dvh flex flex-col text-studio-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[400px] studio-mesh-lines [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.72)_0%,transparent_100%)]"
      />
      <SiteHeader />

      <main className="relative mx-auto w-full max-w-[1040px] flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8 space-y-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[660px]">
            <p className="font-mono text-[12px] text-signal">
              Changelog &amp; Roadmap
            </p>
            <h1 className="mt-2.5 text-[32px] font-medium tracking-[-0.025em] sm:text-[44px]">
              What&apos;s New
            </h1>
            <p className="mt-3 text-[15.5px] leading-[1.65] text-studio-secondary">
              Every milestone, feature launch, security upgrade, and fix — from MeetAt&apos;s
              initial release through{" "}
              <span className="font-mono text-studio-text">{latest?.version}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 items-center rounded-[9px] bg-studio-surface px-3 font-mono text-[11.5px] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              {CHANGELOG_ENTRIES.length} releases shipped
            </span>
            <Link
              href="/api"
              className="glass-control inline-flex h-9 items-center justify-center rounded-[9px] px-3.5 text-[12.5px] font-medium text-studio-text"
            >
              API reference
            </Link>
          </div>
        </div>

        <WhatsNewClient />
      </main>

      <SiteFooter />
    </div>
  );
}
