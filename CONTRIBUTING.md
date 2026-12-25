# Contributing to MeetAt

Thanks for taking the time to contribute! Please read this guide before opening
an issue or pull request.

## Code of Conduct

By participating in this project, you agree to follow our
[Code of Conduct](./CODE_OF_CONDUCT.md).

## Getting Started

1. Fork the repository and clone your fork.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create your local environment file:
   ```bash
   cp .env.example .env.local
   ```
4. Start a MongoDB instance (local or Atlas) and configure `MONGODB_URI` and
   `MONGODB_DB` in `.env.local`. For a local instance:
   ```bash
   docker compose -f infra/docker-compose.yml up -d mongodb
   ```
5. Add your LiveKit credentials (`LIVEKIT_URL`, `LIVEKIT_API_KEY`,
   `LIVEKIT_API_SECRET`) and `AUTH_SECRET` to `.env.local`.
6. Start the dev server:
   ```bash
   npm run dev
   ```

Optional: if you are migrating from the legacy `.meetat-data/*.json` files, run
`npm run migrate:json` after configuring `MONGODB_URI`.

## Project Structure

- `src/app` — Next.js App Router pages and API routes
- `src/components` — UI components (meeting room, dashboard, auth, settings)
- `src/lib` — MongoDB data access, auth, WebAuthn, security, and utilities
- `scripts` — migration and smoke-test scripts
- `infra` — self-hosted LiveKit, MongoDB, Redis, and TURN stack
- `desktop` / `mobile` — Tauri and mobile shells

## Development Guidelines

- Use TypeScript and keep strict types; avoid introducing `any` where practical.
- Keep changes focused and consistent with existing patterns and naming.
- Never commit secrets, `.env.local`, or local data dumps. Use `.env.example`
  for documenting new environment variables.
- Store persistent data through MongoDB helpers in `src/lib/store.ts` (or a
  dedicated collection helper); do not add new file-based JSON storage.
- Update `README.md` and `.env.example` when you add or change configuration.
- Test your change locally, especially auth, meeting, and security flows.

## Checks Before Submitting

```bash
npm run typecheck
npm run build
```

If you can run a dev server and MongoDB locally, also run:

```bash
npm run test:smoke
```

## Commit and Pull Request Process

- Use clear, descriptive commit messages (e.g. `feat: add ...`,
  `fix: ...`, `docs: ...`).
- Fill out the pull request template, describing what changed and how it was
  tested.
- Link related issues where applicable.
- Keep pull requests small and reviewable. Maintainers may request changes or
  squash commits when merging.

## Reporting Bugs and Requesting Features

Use the GitHub issue templates. For security vulnerabilities, do **not** open a
public issue — follow [SECURITY.md](./SECURITY.md).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](./LICENSE).
