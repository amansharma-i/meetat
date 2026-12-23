import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { NewsletterForm } from "@/components/newsletter-form";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteFooter() {
  return (
    <footer className="border-t border-hairline bg-studio-deep/70">
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr_0.8fr_1.2fr]">
          <div className="space-y-3">
            <BrandMark />
            <p className="max-w-[280px] text-[13.5px] leading-[1.6] text-studio-secondary">
              Low-latency video meetings and town halls built on WebRTC and LiveKit SFU for 100+ participants.
            </p>
            <div className="pt-1">
              <ThemeToggle showLabel />
            </div>
          </div>

          <div>
            <p className="text-[13px] font-medium text-studio-text">Product</p>
            <ul className="mt-3 space-y-2 text-[13px] text-studio-secondary">
              <li>
                <Link href="/#features" className="hover:text-studio-text">
                  Capabilities
                </Link>
              </li>
              <li>
                <Link href="/#architecture" className="hover:text-studio-text">
                  Architecture
                </Link>
              </li>
              <li>
                <Link href="/security" className="hover:text-studio-text">
                  Security
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-studio-text">
                  About us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[13px] font-medium text-studio-text">Legal</p>
            <ul className="mt-3 space-y-2 text-[13px] text-studio-secondary">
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
          </div>

          <div>
            <NewsletterForm />
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-hairline pt-6 text-[12.5px] text-studio-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} MeetAt. All rights reserved.</p>
          <p>Protected by reCAPTCHA v3 &amp; MeetAt Edge Firewall</p>
        </div>
      </div>
    </footer>
  );
}
