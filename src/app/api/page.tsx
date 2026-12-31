import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ApiDocsClient } from "@/components/api/api-docs-client";
import { API_ENDPOINTS, GLOBAL_RATE_LIMIT } from "@/lib/api-catalog";

export const metadata: Metadata = {
  title: "API Reference",
  description:
    "Explore MeetAt REST API endpoints, authentication scopes, rate-limiting headers, and live health checks.",
  alternates: {
    canonical: "/api",
  },
};

export default function ApiReferencePage() {
  return (
    <div className="relative min-h-dvh flex flex-col text-studio-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] studio-mesh-lines [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.75)_0%,transparent_100%)]"
      />
      <SiteHeader />

      <main className="relative mx-auto w-full max-w-[1200px] flex-1 px-4 py-12 sm:px-6 sm:py-16 lg:px-8 space-y-10">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[700px]">
            <p className="font-mono text-[12px] text-signal">Developer API</p>
            <h1 className="mt-2.5 text-[32px] font-medium tracking-[-0.025em] sm:text-[44px]">
              MeetAt API Reference
            </h1>
            <p className="mt-3 text-[15.5px] leading-[1.65] text-studio-secondary">
              Complete index of all {API_ENDPOINTS.length} HTTP endpoints powering authentication,
              WebAuthn passkeys, LiveKit signaling, meetings, moderation, recordings, and Gemini AI notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 items-center rounded-[9px] bg-studio-surface px-3 font-mono text-[11.5px] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              Global limit: {GLOBAL_RATE_LIMIT.limit}/{GLOBAL_RATE_LIMIT.windowLabel}
            </span>
            <Link
              href="/security"
              className="glass-control inline-flex h-9 items-center justify-center rounded-[9px] px-3.5 text-[12.5px] font-medium text-studio-text"
            >
              Security docs
            </Link>
          </div>
        </div>

        <ApiDocsClient />
      </main>

      <SiteFooter />
    </div>
  );
}
