"use client";

import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <BrandMark size="lg" />
      <div className="mt-6 w-full max-w-[440px] rounded-[16px] glass-panel-strong p-7">
        <p className="font-mono text-[12px] text-danger">Unexpected error</p>
        <h1 className="mt-2 text-[22px] font-medium tracking-[-0.02em] text-studio-text">
          Something went wrong
        </h1>
        <p className="mt-2 text-[14px] text-studio-secondary">
          {error.message || "We hit an unexpected issue while loading this page."}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="h-10 rounded-[9px] bg-studio-text px-4 text-[13.5px] font-medium text-studio-deep cursor-pointer"
          >
            Try again
          </button>
          <Link
            href="/"
            className="glass-control inline-flex h-10 items-center justify-center rounded-[9px] px-4 text-[13.5px] font-medium text-studio-text"
          >
            Return home
          </Link>
        </div>
      </div>
    </div>
  );
}
