export type ChangelogCategory =
  | "Feature"
  | "Improvement"
  | "Fix"
  | "Security"
  | "UI/UX"
  | "API";

export type ChangelogEntry = {
  id: string;
  version: string;
  date: string;
  category: ChangelogCategory;
  title: string;
  summary: string;
  highlights: string[];
};

/**
 * Single source of truth for MeetAt's launch-to-latest timeline (/whats-new).
 * Prepend a new entry at the top whenever shipping a new feature, fix, or improvement.
 */
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    id: "side-filmstrip-tile-polish",
    version: "v2.9.9",
    date: "2027-01-02",
    category: "Fix",
    title: "Compact Side-Strip Participant Tiles Without Clipped Glow",
    summary:
      "Fixed avatar/name overlap and clipped glowing borders on side-panel participant tiles during whiteboard and screen-share views.",
    highlights: [
      "Added compact mode to ParticipantVideoTile (smaller md avatar, extra bottom offset, tighter name capsule)",
      "Added inner horizontal/vertical padding in whiteboard and screen-share side strips so speaking glows are never clipped",
    ],
  },
  {
    id: "seamless-dock-dot-grid",
    version: "v2.9.8",
    date: "2027-01-02",
    category: "UI/UX",
    title: "Seamless Patterned Background Behind Control Dock",
    summary:
      "Extended the meeting room dot-grid background seamlessly behind the floating bottom control dock so there is no plain strip cutoff.",
    highlights: [
      "Moved studio-dot-grid from <main> to the outer full-height room container",
    ],
  },
  {
    id: "shortcut-key-repeat-fix",
    version: "v2.9.7",
    date: "2027-01-02",
    category: "Fix",
    title: "Ignore Key Repeat on Meeting Shortcuts",
    summary:
      "Holding down keyboard shortcuts (M, V, S, H, C) no longer rapidly toggles your mic, camera, screen share, hand raise, or chat on and off.",
    highlights: [
      "Added e.repeat guard to the meeting room keydown handler",
      "Each shortcut now triggers cleanly once per key press",
    ],
  },
  {
    id: "whiteboard-light-theme",
    version: "v2.9.6",
    date: "2027-01-02",
    category: "Fix",
    title: "Theme-Adaptive Whiteboard Canvas",
    summary:
      "Fixed the collaborative whiteboard canvas so it automatically switches to a clean white background with subtle slate dots in light theme instead of staying black.",
    highlights: [
      "Connected WhiteboardOverlay to ThemeProvider (dark: #0b0e14, light: #f8fafc)",
      "Updated eraser strokes and surrounding canvas letterboxing to match the active theme seamlessly",
    ],
  },
  {
    id: "avatar-ring-centering-fix",
    version: "v2.9.5",
    date: "2027-01-02",
    category: "Fix",
    title: "Centered Participant Avatar Ring",
    summary:
      "Fixed the bottom crescent gap under participant avatars inside video tiles by centering the avatar cleanly inside its outer glow ring.",
    highlights: [
      "Added inline-flex items-center justify-center to the avatar ring wrapper",
      "Softened the idle drop shadow so it looks balanced in both light and dark themes",
    ],
  },
  {
    id: "signal-tooltip-placement-fix",
    version: "v2.9.4",
    date: "2027-01-02",
    category: "Fix",
    title: "Unclipped Signal Tooltip in Participant Tiles",
    summary:
      "Opened the signal strength tooltip upward inside participant name capsules so it is no longer clipped by the bottom edge of the tile.",
    highlights: [
      "Added tooltipPlacement ('top' | 'bottom') to SignalStrength",
      "Header meter continues opening downward; participant tile meter opens cleanly upward",
    ],
  },
  {
    id: "speech-band-vad-noise-rejection",
    version: "v2.9.3",
    date: "2027-01-02",
    category: "Improvement",
    title: "Speech-Band Voice Detection with Wind & Air Rejection",
    summary:
      "Upgraded the local voice detector to isolate human speech frequencies and ignore fan, AC, wind, and brief air puffs that previously caused the speaking glow to blink.",
    highlights: [
      "512-point FFT frequency analysis targeting the 300 Hz – 3400 Hz human voice band",
      "Rejects low-frequency air/wind/AC rumble dominated by sub-200 Hz energy",
      "Two-stage hysteresis thresholds with 2-frame attack confirmation (~50ms) and 380ms hangover",
      "Self-calibrating ambient noise floor adapts automatically to quiet or noisy rooms",
    ],
  },
  {
    id: "full-height-dashboard-sidebar",
    version: "v2.9.2",
    date: "2027-01-02",
    category: "UI/UX",
    title: "Larger Full-Height Dashboard Sidebar",
    summary:
      "Expanded the dashboard sidebar to a sticky full-height layout with larger typography, icons, buttons, and generous spacing for easier scanning.",
    highlights: [
      "Widened desktop sidebar to 308px (324px on xl screens) and pinned it sticky at full viewport height (h-dvh)",
      "Increased nav label text to 15px, icons to 18px, and primary Create/Join buttons to h-11",
      "Enlarged brand header, count badges, and bottom profile footer",
    ],
  },
  {
    id: "responsive-tile-sizing",
    version: "v2.9.1",
    date: "2027-01-02",
    category: "Fix",
    title: "Viewport-Fit Widescreen Participant Containers",
    summary:
      "Resized participant tiles to 16:9 widescreen with dynamic viewport-height caps so the full card, rounded corners, glow, and name capsule fit cleanly on every screen without scrolling.",
    highlights: [
      "Switched tile aspect ratio from 4:3 to 16:9 widescreen",
      "Added dynamic max-width formulas tied to viewport height for 1, 2, and 3–4 participant layouts",
      "Added breathing room padding so the outer speaking glow is never clipped",
    ],
  },
  {
    id: "whats-new-roadmap",
    version: "v2.9.0",
    date: "2027-01-02",
    category: "Feature",
    title: "What's New & Full Product Roadmap",
    summary:
      "Launched a dedicated changelog and roadmap page accessible from both the footer and the dashboard sidebar.",
    highlights: [
      "Complete chronological timeline from launch to the latest update",
      "Filter releases by category (Feature, Security, UI/UX, API, Fix, Improvement) or search keywords",
      "Single-source changelog file kept up to date with every change",
    ],
  },
  {
    id: "auth-next-redirects",
    version: "v2.8.0",
    date: "2027-01-02",
    category: "Security",
    title: "Smart Post-Login & Post-Signup Redirects",
    summary:
      "Protected pages now return you straight to the destination you originally tried to visit after signing in or creating an account.",
    highlights: [
      "Preserves ?next= across password, passkey, email OTP, TOTP 2FA, and Google/GitHub OAuth flows",
      "Strict same-origin relative path sanitization prevents open-redirect vulnerabilities",
      "Maintains destination link when switching between Sign in and Create account",
    ],
  },
  {
    id: "meeting-signal-strength",
    version: "v2.7.0",
    date: "2027-01-02",
    category: "Feature",
    title: "Live Connection Signal Strength Meter",
    summary:
      "See real-time network quality for yourself and other participants using LiveKit's native connection telemetry.",
    highlights: [
      "4-bar color-coded indicator (Excellent, Good, Poor, Lost) in the top meeting header",
      "Compact signal bars inside each participant tile's name capsule",
      "Zero extra polling — powered directly by RoomEvent.ConnectionQualityChanged",
    ],
  },
  {
    id: "participant-tiles-and-slider",
    version: "v2.6.0",
    date: "2027-01-02",
    category: "UI/UX",
    title: "Glowing Line-Free Participant Tiles & Slide Arrows",
    summary:
      "Redesigned video tiles with ambient color-tinted glows and added smooth slide arrows for browsing large meetings.",
    highlights: [
      "Removed background grid lines inside participant containers for a cleaner studio look",
      "Added soft ambient radial glow behind avatars and luminous speaking/pinned halos",
      "Floating left/right slide arrows and animated page transitions for multi-page grids",
      "Scrollable filmstrip arrows during screen sharing so every participant stays reachable",
    ],
  },
  {
    id: "transcript-speaker-and-screenshare-fixes",
    version: "v2.5.0",
    date: "2027-01-02",
    category: "Fix",
    title: "Accurate Transcript Speakers, No Mirror Screen Share & Hide Controls",
    summary:
      "Fixed speaker attribution during transcription, eliminated the infinite screen-share mirror, and added per-viewer hide/show toggles.",
    highlights: [
      "Tracks recent local and remote speakers with audio levels so transcripts stop blaming the host",
      "Shows a 'You are sharing your screen' card instead of mirroring your own screen recursively",
      "Added Preview anyway / Stop sharing controls for the presenter",
      "Added Eye/Eye-off toggles to hide any participant's camera (audio keeps playing) or hide someone else's screen share",
    ],
  },
  {
    id: "rest-api-workbench",
    version: "v2.4.0",
    date: "2026-12-31",
    category: "API",
    title: "3-Column Interactive REST API Reference",
    summary:
      "Redesigned /api into a modern REST workbench with grouped navigation, multi-language snippets, and live header inspection.",
    highlights: [
      "Sticky endpoint sidebar with instant search ('/' shortcut) and HTTP method filters",
      "Center spec panel with Copy URL, JSON schemas, rate-limit headers, and Prev/Next controls",
      "Copyable cURL, fetch, and Python snippets alongside a live Try-It GET runner",
      "Visual rate-limit remaining meter and Body/Headers response tabs",
    ],
  },
  {
    id: "voice-wave-and-dock-tooltips",
    version: "v2.3.0",
    date: "2026-12-31",
    category: "UI/UX",
    title: "Amplitude-Reactive Voice Wave & Animated Dock Tooltips",
    summary:
      "Replaced the floating speaking pill with a live waveform indicator that scales with voice volume and added animated hover labels on meeting controls.",
    highlights: [
      "Removed the floating '<name> is speaking' pill from the meeting stage",
      "4-bar VoiceWave scales height dynamically from quiet to loud speech in tiles and the Participants tab",
      "Smooth fade/slide hover tooltips with keyboard shortcut hints on every dock button",
    ],
  },
  {
    id: "fast-local-voice-detection",
    version: "v2.2.0",
    date: "2026-12-31",
    category: "Improvement",
    title: "Instant Local Microphone Voice Detection",
    summary:
      "Eliminated SFU round-trip speaking indicator lag by analyzing local mic audio directly in the browser.",
    highlights: [
      "Web Audio AnalyserNode sampling time-domain RMS every 25ms with adaptive noise floor",
      "Instant attack with smooth 320ms hangover prevents flickering between syllables",
      "Upgraded pre-join mic meter smoothing for snappy hardware checks",
    ],
  },
  {
    id: "b2-recording-sync",
    version: "v2.1.0",
    date: "2026-12-31",
    category: "Fix",
    title: "Direct Backblaze B2 Recording Sync & Region Auto-Fix",
    summary:
      "Recordings stored in Backblaze B2 now appear reliably in the Recordings tab with working presigned download links.",
    highlights: [
      "Added zero-dependency AWS SigV4 ListObjectsV2 bucket sync for video files",
      "Automatically derives canonical Backblaze B2 region from endpoint URL",
      "Tenant-isolated visibility for hosts, co-hosts, and orphaned pre-migration files for admins",
      "LiveKit Egress status reconciliation on dashboard load and refresh",
    ],
  },
  {
    id: "multilingual-transcription-summaries",
    version: "v2.0.0",
    date: "2026-12-31",
    category: "Feature",
    title: "Fast Multilingual Live Transcription & Gemini AI Summaries",
    summary:
      "Rebuilt live captions and AI summaries from the ground up for 31 languages, instant streaming text, and resilient model fallback.",
    highlights: [
      "Added 31 speech & summary languages including auto-detect mode",
      "Instant interim streaming captions with exponential backoff restarts and clear error states",
      "Deduplicated Gemini fallback chain with 8s per-model timeout and thinkingBudget: 0 for low latency",
      "Upgraded multilingual local extractive summary fallback when AI API is unavailable",
    ],
  },
  {
    id: "rate-limiting-and-production-hardening",
    version: "v1.9.0",
    date: "2026-12-30",
    category: "Security",
    title: "Two-Layer Rate Limiting & Production Hardening",
    summary:
      "Locked down all 45 API routes, email senders, and auth forms with sliding-window throttles, live 429 cooldowns, and stricter CSP headers.",
    highlights: [
      "Edge burst shield (120 req/1m on /api/*, 40 req/1m on auth pages) plus per-route/email limits",
      "Live countdown cooldown banners on Login, Signup, Forgot Password, Reset Password, and Newsletter",
      "Hardened production CSP, signed LiveKit webhooks, and deep MongoDB/LiveKit health checks",
      "Host-only banned list & unban UI, ended-room reopening, and moderator-gated whiteboard clearing",
    ],
  },
  {
    id: "roles-moderation-and-controls",
    version: "v1.8.0",
    date: "2026-12-26",
    category: "Feature",
    title: "Co-Hosts, Kick/Ban Controls, Background Blur & Soundboard",
    summary:
      "Expanded live moderation powers and creative room controls for large meetings and webinars.",
    highlights: [
      "Host can promote/demote co-hosts, end meeting for all, remove, ban, and unban participants",
      "Co-hosts can mute individuals, mute all, request unmute, and kick/remove disruptive guests",
      "Added virtual background blur, studio video overlays, and live soundboard FX",
      "Social OAuth avatars fetched from Google/GitHub and displayed in meetings",
    ],
  },
  {
    id: "auth-2fa-passkeys-oauth",
    version: "v1.5.0",
    date: "2026-12-24",
    category: "Security",
    title: "Full Auth Suite: Passkeys, TOTP 2FA, OTP & OAuth",
    summary:
      "Built a complete zero-trust authentication system backed by MongoDB, Resend email OTP, and WebAuthn passkeys.",
    highlights: [
      "Email/password signup with OTP verification, forgot/reset password, and Resend API delivery",
      "WebAuthn passkey registration and passwordless sign-in",
      "Authenticator app TOTP 2FA with one-time recovery codes",
      "Google & GitHub OAuth with verified email enforcement and reCAPTCHA v3 protection",
    ],
  },
  {
    id: "workspace-dashboard-and-tools",
    version: "v1.2.0",
    date: "2026-12-23",
    category: "Feature",
    title: "Workspace Dashboard, Collaboration Suite & Storage",
    summary:
      "Launched the full workspace dashboard with scheduling, hardware test studio, Backblaze B2 storage, and in-meeting tools.",
    highlights: [
      "Advanced meeting scheduling with optional passcodes, waiting rooms, and recurrence",
      "In-meeting chat & private DMs, file attachments, raised hands, reactions, polls, Q&A, and whiteboard",
      "Breakout rooms, local & Backblaze B2 cloud recording, notifications, and activity logs",
      "Responsive glassmorphic design with dark/light/system themes and procedural studio sound effects",
    ],
  },
  {
    id: "initial-launch",
    version: "v1.0.0",
    date: "2026-12-20",
    category: "Feature",
    title: "MeetAt Initial Launch",
    summary:
      "First release of MeetAt: high-definition video conferencing and webinars engineered to scale past 100+ participants.",
    highlights: [
      "Next.js App Router + LiveKit SFU architecture for low-latency HD audio and video",
      "Screen sharing, adaptive paginated participant grid, and personal meeting rooms",
      "DTLS-SRTP media encryption with dedicated About, Security, Privacy, Terms, and Cookie pages",
    ],
  },
];
