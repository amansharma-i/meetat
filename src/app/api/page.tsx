import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ApiDocsClient } from "@/components/api/api-docs-client";
import { API_ENDPOINTS, GLOBAL_RATE_LIMIT } from "@/lib/api-catalog";

export const metadata: Metadata = {
  title: "API Reference",
  description:
    "Explore MeetAt REST API endpoints, authentication scopes, rate-limiting headers, code snippets, and live health checks.",
  alternates: {
    canonical: "/api",
  },
};

export default function ApiReferencePage() {
  return (
    <div className="relative min-h-dvh flex flex-col text-studio-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] studio-mesh-lines [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.7)_0%,transparent_100%)]"
      />
      <SiteHeader />

      <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8 space-y-6">
        {/* Compact REST Reference Header */}
        <div className="flex flex-col gap-4 border-b border-hairline pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[720px]">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11.5px]">
              <span className="inline-flex items-center rounded-[6px] bg-signal-dim px-2 py-0.5 text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]">
                REST API v1
              </span>
              <span className="text-studio-muted">
                {API_ENDPOINTS.length} endpoints · JSON · HTTPS
              </span>
            </div>
            <h1 className="mt-2.5 text-[28px] font-medium tracking-[-0.025em] sm:text-[36px]">
              MeetAt API Reference
            </h1>
            <p className="mt-2 text-[14.5px] leading-[1.6] text-studio-secondary">
              Interactive REST explorer for authentication, passkeys, LiveKit signaling,
              meetings, moderation, Backblaze B2 recordings, and Gemini AI summaries.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-9 items-center rounded-[9px] bg-studio-surface px-3 font-mono text-[11.5px] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
              Global limit: {GLOBAL_RATE_LIMIT.limit}/{GLOBAL_RATE_LIMIT.windowLabel}
            </span>
            <Link
              href="/security"
              className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3.5 text-[12.5px] font-medium text-studio-text"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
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
