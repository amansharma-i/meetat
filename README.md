# MeetAt

**App Link:** https://meetat.zeap.lol

Low-latency video meetings and conferencing built for 100+ participants using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **LiveKit SFU**, and **MongoDB**.

## Features

- Instant shareable meeting links with **Meeting** and **Webinar (100+)** modes
- Pre-join studio with live camera preview, mic/cam toggles, and invite copy
- LiveKit client configured with `adaptiveStream`, `dynacast`, and `simulcast`
- Paginated gallery grid (16 tiles per page) + screen-share spotlight stage
- Real-time chat, live reactions, and raise hand over WebRTC DataChannels
- Tactile Web Audio synthesized studio sound engine (mute persisted in `localStorage`)
- Keyboard shortcuts: `M` (Mute), `V` (Camera), `S` (Screen share), `H` (Raise hand), `C` (Chat)
- Accounts with email OTP, OAuth (Google/GitHub), passkeys/WebAuthn, 2FA, and password reset
- Meeting scheduling, waiting rooms, co-hosts, host controls, recordings, AI summaries, notifications, and activity logs
- Built-in security hardening: rate limiting, payload inspection, IP bans, security event log, and hardened headers
- Built-in SEO foundations: metadata, Open Graph, Twitter cards, JSON-LD `SoftwareApplication`, `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, and `/llms.txt`

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4
- **Realtime media:** LiveKit (`livekit-client`, `livekit-server-sdk`)
- **Database:** MongoDB via the official `mongodb` driver
- **Email:** Resend
- **Optional integrations:** Google/GitHub OAuth, Backblaze B2 / S3 recordings, Google Gemini summaries, Google reCAPTCHA v3

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the environment template:
   ```bash
   cp .env.example .env.local
   ```
3. Fill in `.env.local`:
   - Create a free project at [LiveKit Cloud](https://cloud.livekit.io) and copy `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET`.
   - Set `MONGODB_URI` and `MONGODB_DB` for your MongoDB instance (local or [MongoDB Atlas](https://www.mongodb.com/atlas)).
   - Generate `AUTH_SECRET` with `openssl rand -hex 32`.
   - Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

   Example minimal config:
   ```env
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=your_api_key
   LIVEKIT_API_SECRET=your_api_secret
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   MONGODB_URI=mongodb://127.0.0.1:27017/meetat
   MONGODB_DB=meetat
   AUTH_SECRET=replace_with_a_long_random_secret
   ```

   To run MongoDB locally:
   ```bash
   docker compose -f infra/docker-compose.yml up -d mongodb
   ```
   Or use a free MongoDB Atlas cluster.

4. Start the development server:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000).

## Environment Variables

See [`.env.example`](./.env.example) for the full, documented list. Never commit `.env.local` or real credentials.

Core variables:

| Variable | Required | Description |
| --- | --- | --- |
| `LIVEKIT_URL` | Yes | LiveKit WebSocket URL (`wss://...`) |
| `LIVEKIT_API_KEY` | Yes | LiveKit API key |
| `LIVEKIT_API_SECRET` | Yes | LiveKit API secret |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `MONGODB_DB` | No | Database name (defaults to `meetat` or the URI database) |
| `AUTH_SECRET` | Yes | Secret for hashing sessions/tokens |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public site URL for SEO, OAuth callbacks, and invite links |
| `ADMIN_EMAIL` | No | Admin account email for `/api/security/events` |

Optional integrations (Resend, Google/GitHub OAuth, B2/S3 recordings, Gemini, reCAPTCHA) are documented in `.env.example`.

## Database (MongoDB)

All persistent data is stored in MongoDB via the official `mongodb` driver:

`users`, `passkeys`, `sessions`, `tokens`, `meetings`, `waitingRoom`, `recordings`, `summaries`, `notifications`, `activityLogs`, `newsletterSubscribers`, `securityBans`, `securityEvents`.

Collections and indexes are created automatically on first connection. If you are upgrading from the legacy `.meetat-data/*.json` storage, import it once:

```bash
npm run migrate:json
```

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run typecheck` | Run TypeScript checks |
| `npm run lint` | Run ESLint |
| `npm run test:smoke` | Run smoke tests against a running server (`SMOKE_BASE_URL` optional) |
| `npm run migrate:json` | Import legacy `.meetat-data/*.json` data into MongoDB |

## Self-Hosting

A self-hosted stack (LiveKit, MongoDB, Redis, and TURN) is available in [`infra/docker-compose.yml`](./infra/docker-compose.yml):

```bash
docker compose -f infra/docker-compose.yml up -d
```

Update `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` to point at your server. No frontend code changes are required. Replace all placeholder secrets/passwords before deploying to production.

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md) first.

## Security

Please report vulnerabilities privately — see [SECURITY.md](./SECURITY.md) for details and a deployment hardening checklist.

## License

This project is licensed under the [MIT License](./LICENSE).
