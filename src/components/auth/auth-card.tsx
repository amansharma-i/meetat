import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col bg-studio-bg text-studio-text">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 studio-dot-grid opacity-50 [mask-image:radial-gradient(ellipse_at_center,black_18%,transparent_72%)]"
      />

      <header className="relative z-10 flex h-16 items-center justify-between border-b border-hairline px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] text-studio-secondary hover:text-studio-text transition-colors"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.6} />
            <span className="hidden sm:inline">Home</span>
          </Link>
          <span className="h-4 w-px bg-hairline" aria-hidden="true" />
          <BrandMark />
        </div>
        <SoundToggle compact />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-[420px] rounded-[18px] glass-panel-strong p-6 sm:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}

export function OAuthButtons({ nextPath }: { nextPath?: string }) {
  const suffix =
    nextPath && nextPath !== "/dashboard"
      ? `?next=${encodeURIComponent(nextPath)}`
      : "";
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {/* OAuth initiation must be a full-page navigation to the API route. */}
      <a
        href={`/api/auth/oauth/google${suffix}`}
        className="glass-control inline-flex h-10 items-center justify-center gap-2 rounded-[9px] text-[13px] font-medium text-studio-text"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.13 12.17 3.13 7.1 3.13 3 7.23 3 12.5s4.1 9.37 9.17 9.37c5.29 0 8.8-3.72 8.8-8.95 0-.6-.06-1.06-.12-1.82z"
          />
        </svg>
        Google
      </a>
      <a
        href={`/api/auth/oauth/github${suffix}`}
        className="glass-control inline-flex h-10 items-center justify-center gap-2 rounded-[9px] text-[13px] font-medium text-studio-text"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2C6.48 2 2 6.58 2 12.22c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.36-3.37-1.36-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.22 10.22 0 0 0 22 12.22C22 6.58 17.52 2 12 2z"
          />
        </svg>
        GitHub
      </a>
    </div>
  );
}
