import {
  Activity,
  AudioLines,
  Layers,
  LayoutGrid,
  Radio,
  ShieldCheck,
  TerminalSquare,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { RoomLauncher } from "@/components/room-launcher";
import { StagePreview } from "@/components/stage-preview";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://meetat.app";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "MeetAt",
  applicationCategory: "CommunicationApplication",
  operatingSystem: "Web, iOS, Android, Windows, macOS, Linux",
  url: SITE_URL,
  description:
    "Low-latency video meetings and conferencing platform built on WebRTC and LiveKit SFU for 100+ concurrent participants.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

const CAPABILITIES = [
  {
    icon: Users,
    title: "Built for 100+ participants",
    description:
      "Paginated gallery grids paired with simulcast and dynacast ensure off-screen tiles consume zero video bandwidth.",
  },
  {
    icon: Radio,
    title: "Meeting and Webinar modes",
    description:
      "Switch cleanly between collaborative rooms where everyone speaks and stage webinars with hundreds of listeners.",
  },
  {
    icon: AudioLines,
    title: "Tactile acoustic cues",
    description:
      "Synthesized Web Audio studio tones for join, mute, camera, chat, and raised hands with instant one-click silence.",
  },
  {
    icon: LayoutGrid,
    title: "Keyboard-first control dock",
    description:
      "Mute, toggle camera, share screen, raise hand, or open chat without hunting through menus during live calls.",
  },
  {
    icon: Layers,
    title: "Cross-platform SFU core",
    description:
      "Start on LiveKit Cloud free tier today and point the same web, desktop, and mobile clients at self-hosted servers later.",
  },
  {
    icon: ShieldCheck,
    title: "Defense-in-depth security",
    description:
      "Scoped JWT grants, hashed passcodes, waiting room approval, 2FA TOTP, reCAPTCHA v3, and automatic intrusion bans.",
  },
];

export default function HomePage() {
  return (
    <div className="relative min-h-dvh flex flex-col text-studio-text">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] studio-mesh-lines [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.8)_0%,rgba(0,0,0,0.2)_60%,transparent_100%)]"
      />

      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative mx-auto max-w-[1200px] px-4 pt-16 pb-16 sm:px-6 sm:pt-24 sm:pb-20 lg:px-8">
          <div className="mx-auto max-w-[740px] text-center">
            <h1 className="text-[38px] font-medium leading-[1.06] tracking-[-0.03em] text-studio-text sm:text-[56px] lg:text-[64px]">
              Video rooms built for one hundred people
            </h1>

            <p className="mx-auto mt-5 max-w-[560px] text-[16px] leading-[1.6] text-studio-secondary sm:text-[18px]">
              Host low-latency meetings and town halls in frosted studio rooms with
              adaptive bandwidth, keyboard controls, and tactile audio feedback.
            </p>

            <RoomLauncher className="mt-8" />
          </div>

          <div className="mt-14 sm:mt-16">
            <StagePreview />
          </div>
        </section>

        {/* Capabilities */}
        <section
          id="features"
          className="mx-auto max-w-[1200px] border-t border-hairline px-4 py-20 sm:px-6 lg:px-8"
        >
          <div className="max-w-[540px]">
            <p className="font-mono text-[12px] text-studio-muted">Capabilities</p>
            <h2 className="mt-2.5 text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-studio-text sm:text-[36px]">
              Built to stay clear at scale
            </h2>
            <p className="mt-3 text-[15px] leading-[1.6] text-studio-secondary">
              Every control and layout decision keeps large rooms legible and low-bandwidth
              without sacrificing tactile studio polish.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="group relative overflow-hidden rounded-[14px] glass-tile p-6 transition-[background-color,transform] duration-200 hover:bg-studio-raised/65"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 opacity-35 studio-hatch [mask-image:linear-gradient(to_bottom,black,transparent)]"
                />
                <div className="relative inline-flex h-9 w-9 items-center justify-center rounded-[9px] bg-studio-deep/75 text-studio-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_0_0_1px_rgba(237,241,247,0.08)] group-hover:text-signal transition-colors">
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.6} />
                </div>
                <h3 className="relative mt-4 text-[16px] font-medium tracking-[-0.01em] text-studio-text">
                  {title}
                </h3>
                <p className="relative mt-2 text-[14px] leading-[1.6] text-studio-secondary">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Architecture Band */}
        <section
          id="architecture"
          className="mx-auto max-w-[1200px] border-t border-hairline px-4 py-20 sm:px-6 lg:px-8"
        >
          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <div>
              <p className="font-mono text-[12px] text-signal">Architecture</p>
              <h2 className="mt-2.5 text-[28px] font-medium leading-[1.15] tracking-[-0.02em] text-studio-text sm:text-[36px]">
                High scale without SaaS lock-in
              </h2>
              <p className="mt-3 max-w-[540px] text-[15px] leading-[1.65] text-studio-secondary">
                MeetAt runs on LiveKit Cloud&apos;s free tier during development. When traffic
                grows past hundreds of concurrent rooms, swap three environment variables to
                run the same frontend and mobile apps on self-hosted LiveKit + Redis servers.
              </p>

              <div className="mt-7 grid grid-cols-3 gap-4 border-t border-hairline pt-6">
                <div>
                  <p className="font-mono text-[24px] font-medium tabular-nums text-studio-text">
                    100+
                  </p>
                  <p className="mt-1 text-[13px] text-studio-muted">
                    Participants per room
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[24px] font-medium tabular-nums text-studio-text">
                    2
                  </p>
                  <p className="mt-1 text-[13px] text-studio-muted">
                    Room modes
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[24px] font-medium tabular-nums text-studio-text">
                    3
                  </p>
                  <p className="mt-1 text-[13px] text-studio-muted">
                    Env vars to migrate
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-[16px] glass-panel p-5 sm:p-6">
              <div className="flex items-center gap-2 border-b border-hairline pb-3 text-[13px] font-medium text-studio-secondary">
                <TerminalSquare className="h-4 w-4 text-signal" strokeWidth={1.6} />
                <span>.env.local</span>
              </div>
              <pre className="mt-4 overflow-x-auto font-mono text-[12.5px] leading-[1.75] text-studio-secondary">
                <code>{`LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=APIxxxxxxxx
LIVEKIT_API_SECRET=xxxxxxxxxxxx`}</code>
              </pre>
              <div className="mt-5 flex items-center gap-2 rounded-[9px] bg-studio-deep/70 px-3.5 py-2.5 text-[12px] text-studio-muted shadow-[inset_0_0_0_1px_rgba(237,241,247,0.06)]">
                <Activity className="h-3.5 w-3.5 shrink-0 text-signal" strokeWidth={1.7} />
                <span>
                  Automatic adaptive stream, dynacast, and paginated video subscription
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
