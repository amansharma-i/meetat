# MeetAt

⚠ This project is currently under development and is not ready for production use, we will be not responsible for data curroption and breaches

Low-latency video meetings and conferencing built for 100+ participants using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **LiveKit SFU**.

## Quick Start (LiveKit Cloud Free Tier)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
3. Create a free project at [LiveKit Cloud](https://cloud.livekit.io), copy your project keys into `.env.local`:
   ```env
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=your_api_key
   LIVEKIT_API_SECRET=your_api_secret
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000).

## Phase 1 Features
- Instant shareable meeting links with **Meeting** and **Webinar (100+)** modes
- Pre-join studio with live camera preview, mic/cam toggles, and invite copy
- LiveKit client configured with `adaptiveStream`, `dynacast`, and `simulcast`
- Paginated gallery grid (16 tiles per page) + screen-share spotlight stage
- Real-time chat, live reactions, and raise hand over WebRTC DataChannels
- Tactile Web Audio synthesized studio sound engine (mute persisted in `localStorage`)
- Keyboard shortcuts: `M` (Mute), `V` (Camera), `S` (Screen share), `H` (Raise hand), `C` (Chat)
- Built-in SEO foundations: metadata, Open Graph, Twitter cards, JSON-LD `SoftwareApplication`, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and `/llms.txt`

## Scaling to Self-Hosted LiveKit
When traffic grows, deploy LiveKit Server + Redis on your own infrastructure and update `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`. No frontend code changes required.
