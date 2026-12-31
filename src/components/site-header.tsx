"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  const [signedIn, setSignedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.user) setSignedIn(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const links = [
    { href: "/#features", label: "Capabilities" },
    { href: "/#architecture", label: "Architecture" },
    { href: "/api", label: "API" },
    { href: "/security", label: "Security" },
    { href: "/about", label: "About" },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-studio-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="focus-visible:rounded-[8px]">
          <BrandMark />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-[14px] text-studio-secondary"
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="transition-colors hover:text-studio-text"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <SoundToggle compact />

          {signedIn ? (
            <Link
              href="/dashboard"
              className="hidden sm:inline-flex h-9 items-center justify-center rounded-[9px] bg-studio-text px-3.5 text-[13px] font-medium text-studio-deep transition-opacity hover:opacity-90"
            >
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-[9px] px-3 text-[13px] font-medium text-studio-secondary transition-colors hover:text-studio-text"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="hidden sm:inline-flex h-9 items-center justify-center rounded-[9px] bg-studio-text px-3.5 text-[13px] font-medium text-studio-deep transition-opacity hover:opacity-90"
              >
                Get started
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="glass-control inline-flex md:hidden h-9 w-9 items-center justify-center rounded-[9px] text-studio-text cursor-pointer"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-hairline bg-studio-bg/95 px-4 py-4 md:hidden space-y-2">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setMenuOpen(false)}
              className="block rounded-[8px] px-3 py-2 text-[14px] text-studio-secondary hover:bg-studio-raised hover:text-studio-text"
            >
              {l.label}
            </Link>
          ))}
          <div className="flex gap-2 pt-2">
            {signedIn ? (
              <Link
                href="/dashboard"
                onClick={() => setMenuOpen(false)}
                className="inline-flex h-10 flex-1 items-center justify-center rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="glass-control inline-flex h-10 flex-1 items-center justify-center rounded-[9px] text-[13.5px] font-medium text-studio-text"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-[9px] bg-studio-text text-[13.5px] font-medium text-studio-deep"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
