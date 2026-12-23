import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { CookieBanner } from "@/components/cookie-banner";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://meetat.app";

export const viewport: Viewport = {
  themeColor: "#0b0e14",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MeetAt — Video Meetings & Conferencing for 100+ Participants",
    template: "%s | MeetAt",
  },
  description:
    "Host low-latency video meetings, team standups, and 100+ person town halls with adaptive streaming, screen sharing, chat, and tactile studio controls.",
  applicationName: "MeetAt",
  keywords: [
    "video conferencing",
    "video meetings",
    "webinar platform",
    "LiveKit",
    "WebRTC",
    "screen sharing",
    "large group video calls",
    "online meetings",
  ],
  authors: [{ name: "MeetAt" }],
  creator: "MeetAt",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "MeetAt",
    title: "MeetAt — Video Meetings & Conferencing for 100+ Participants",
    description:
      "Low-latency video meetings and town-hall conferencing with adaptive streaming, paginated grids, and acoustic studio controls.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "MeetAt — Video Meetings & Conferencing for 100+ Participants",
    description:
      "Host low-latency video meetings and 100+ person town halls in the browser.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const recaptchaSiteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;

  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="font-sans antialiased bg-studio-bg text-studio-text selection:bg-signal/25 selection:text-studio-text">
        <ThemeProvider>
          <div className="studio-grain" aria-hidden="true" />
          {children}
          <CookieBanner />
        </ThemeProvider>
        {recaptchaSiteKey && (
          <Script
            src={`https://www.google.com/recaptcha/api.js?render=${recaptchaSiteKey}`}
            strategy="afterInteractive"
          />
        )}
      </body>
    </html>
  );
}
