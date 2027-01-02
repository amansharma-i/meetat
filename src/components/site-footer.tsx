import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { NewsletterForm } from "@/components/newsletter-form";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteFooter() {
  return (
    <footer className="relative border-t border-hairline bg-studio-deep/80">
      <div
        aria-hidden="true"
        className="h-2 w-full studio-hatch opacity-60 border-b border-hairline"
      />
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-[1.35fr_0.75fr_0.75fr_0.75fr_1.4fr]">
          <div className="space-y-4">
            <BrandMark size="lg" />
            <p className="max-w-[300px] text-[13.5px] leading-[1.65] text-studio-secondary">
              HD video meetings, webinars, breakout rooms, AI meeting summaries, and real-time collaboration built for 100+ participants.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <ThemeToggle showLabel />
              <span className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-studio-surface px-3 font-mono text-[11px] text-studio-secondary shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
                DTLS-SRTP Encrypted
              </span>
            </div>
          </div>

          <div>
            <p className="text-[13px] font-medium text-studio-text">Platform</p>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-studio-secondary">
              <li>
                <Link href="/#features" className="hover:text-studio-text">
                  HD Audio &amp; Video
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-studio-text">
                  Screen Sharing
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-studio-text">
                  Breakout Rooms
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-studio-text">
                  Polls, Q&amp;A &amp; Board
                </Link>
              </li>
              <li>
                <Link href="/#architecture" className="hover:text-studio-text">
                  Self-Hosting &amp; Scale
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[13px] font-medium text-studio-text">Company</p>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-studio-secondary">
              <li>
                <Link href="/about" className="hover:text-studio-text">
                  About us
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-studio-text">
                  Security
                </Link>
              </li>
              <li>
                <Link href="/whats-new" className="hover:text-studio-text">
                  What&apos;s New
                </Link>
              </li>
              <li>
                <Link href="/api" className="hover:text-studio-text">
                  API reference
                </Link>
              </li>
              <li>
                <Link href="/api/health" className="hover:text-studio-text">
                  System status
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-studio-text">
                  Sign in
                </Link>
              </li>
              <li>
                <Link href="/signup" className="hover:text-studio-text">
                  Create account
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[13px] font-medium text-studio-text">Legal</p>
            <ul className="mt-3.5 space-y-2.5 text-[13px] text-studio-secondary">
              <li>
                <Link href="/privacy" className="hover:text-studio-text">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-studio-text">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/cookies" className="hover:text-studio-text">
                  Cookie Policy
                </Link>
              </li>
            </ul>
            <p className="mt-6 text-[12px] font-medium text-studio-text">
              Available on
            </p>
            <p className="mt-1.5 text-[12px] leading-[1.6] text-studio-muted">
              Web · Windows · macOS · Linux · iOS · Android
            </p>
          </div>

          <div>
            <NewsletterForm />
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-hairline pt-6 text-[12.5px] text-studio-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} MeetAt. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            <span>LiveKit SFU</span>
            <span>·</span>
            <span>Gemini 3.5 Flash</span>
            <span>·</span>
            <span>Backblaze B2</span>
            <span>·</span>
            <span>reCAPTCHA v3</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
