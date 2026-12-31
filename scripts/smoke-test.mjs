/**
 * Automated MeetAt smoke & security verification script.
 * Usage:
 *   npm run dev   (in another terminal)
 *   npm run test:smoke
 *
 * Optional: SMOKE_BASE_URL=https://your-staging.app npm run test:smoke
 */

const BASE = (process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const REQUEST_TIMEOUT_MS = 10_000;

let passed = 0;
let failed = 0;

function check(label, ok, detail = "") {
  if (ok) {
    passed++;
    console.log(`PASS  ${label}`);
  } else {
    failed++;
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function run() {
  console.log(`Running MeetAt smoke tests against ${BASE}\n`);

  // 1. Health endpoint
  const healthRes = await apiFetch(`${BASE}/api/health`);
  const healthBody = await healthRes.json();
  check("GET /api/health returns 200 ok", healthRes.status === 200 && healthBody.status === "ok");

  // 2. Hardened security & rate-limit headers
  check("Security header: X-Content-Type-Options", healthRes.headers.get("x-content-type-options") === "nosniff");
  check("Security header: X-Frame-Options", healthRes.headers.get("x-frame-options") === "DENY");
  check("Security header: Content-Security-Policy", Boolean(healthRes.headers.get("content-security-policy")));
  check("Rate-limit header: X-RateLimit-Limit", Boolean(healthRes.headers.get("x-ratelimit-limit")));
  check("Rate-limit header: X-RateLimit-Remaining", healthRes.headers.get("x-ratelimit-remaining") !== null);
  check("Rate-limit header: X-RateLimit-Reset", Boolean(healthRes.headers.get("x-ratelimit-reset")));

  const apiPageRes = await apiFetch(`${BASE}/api`);
  check("GET /api documentation page returns 200", apiPageRes.status === 200, `got ${apiPageRes.status}`);

  // 3. Edge scanner blocking
  const envRes = await apiFetch(`${BASE}/.env`);
  check("Edge firewall blocks /.env probe with 403", envRes.status === 403, `got ${envRes.status}`);

  const gitRes = await apiFetch(`${BASE}/.git/config`);
  check("Edge firewall blocks /.git/config probe with 403", gitRes.status === 403, `got ${gitRes.status}`);

  // 4. Unauthenticated RBAC protection
  const secRes = await apiFetch(`${BASE}/api/security/events`);
  check("GET /api/security/events rejects unauthenticated with 401", secRes.status === 401, `got ${secRes.status}`);

  const meetRes = await apiFetch(`${BASE}/api/meetings`);
  check("GET /api/meetings rejects unauthenticated with 401", meetRes.status === 401, `got ${meetRes.status}`);

  const recRes = await apiFetch(`${BASE}/api/recordings`);
  check("GET /api/recordings rejects unauthenticated with 401", recRes.status === 401, `got ${recRes.status}`);

  const notifRes = await apiFetch(`${BASE}/api/notifications`);
  check("GET /api/notifications rejects unauthenticated with 401", notifRes.status === 401, `got ${notifRes.status}`);

  const actRes = await apiFetch(`${BASE}/api/activity`);
  check("GET /api/activity rejects unauthenticated with 401", actRes.status === 401, `got ${actRes.status}`);

  const sumRes = await apiFetch(`${BASE}/api/summaries`);
  check("GET /api/summaries rejects unauthenticated with 401", sumRes.status === 401, `got ${sumRes.status}`);

  const pkRes = await apiFetch(`${BASE}/api/auth/passkey`);
  check("GET /api/auth/passkey rejects unauthenticated with 401", pkRes.status === 401, `got ${pkRes.status}`);

  // 5. Validation on LiveKit token endpoint
  const badTokenRes = await apiFetch(`${BASE}/api/livekit/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: "", name: "" }),
  });
  check("POST /api/livekit/token rejects empty payload with 400", badTokenRes.status === 400, `got ${badTokenRes.status}`);

  const unknownRoomRes = await apiFetch(`${BASE}/api/livekit/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: "nonexistent-smoke-room-xyz", name: "Smoke Tester" }),
  });
  check("POST /api/livekit/token rejects unknown meetings with 404", unknownRoomRes.status === 404, `got ${unknownRoomRes.status}`);

  // 6. Meeting action endpoints require auth and reject unknown rooms
  const hostRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz/host`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "mute_all" }),
  });
  check("POST /api/meetings/[room]/host rejects unauthenticated with 401", hostRes.status === 401, `got ${hostRes.status}`);

  const recPostRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz/recording`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "start" }),
  });
  check("POST /api/meetings/[room]/recording rejects unauthenticated with 401", recPostRes.status === 401, `got ${recPostRes.status}`);

  const summaryPostRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz/summary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript: [{ speaker: "Smoke", text: "hello" }] }),
  });
  check("POST /api/meetings/[room]/summary rejects unauthenticated with 401", summaryPostRes.status === 401, `got ${summaryPostRes.status}`);

  const waitingPatchRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz/waiting`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entryId: "missing", status: "admitted" }),
  });
  check("PATCH /api/meetings/[room]/waiting rejects unauthenticated with 401", waitingPatchRes.status === 401, `got ${waitingPatchRes.status}`);

  const waitingPostRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz/waiting`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Smoke Guest" }),
  });
  check("POST /api/meetings/[room]/waiting rejects unknown meetings with 404", waitingPostRes.status === 404, `got ${waitingPostRes.status}`);

  const patchMeetingRes = await apiFetch(`${BASE}/api/meetings/nonexistent-smoke-room-xyz`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locked: true }),
  });
  check("PATCH /api/meetings/[room] rejects unauthenticated with 401", patchMeetingRes.status === 401, `got ${patchMeetingRes.status}`);

  const webhookRes = await apiFetch(`${BASE}/api/livekit/webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event: "room_finished" }),
  });
  check("POST /api/livekit/webhook rejects unsigned requests with 401/503", webhookRes.status === 401 || webhookRes.status === 503, `got ${webhookRes.status}`);

  const deepRes = await apiFetch(`${BASE}/api/health?deep=1`);
  const deepBody = await deepRes.json();
  check(
    "GET /api/health?deep=1 reports MongoDB connectivity",
    deepBody.mongodb !== undefined,
    `status=${deepRes.status}`
  );

  // 7. SEO files
  const robotsRes = await apiFetch(`${BASE}/robots.txt`);
  check("GET /robots.txt returns 200", robotsRes.status === 200);

  const sitemapRes = await apiFetch(`${BASE}/sitemap.xml`);
  check("GET /sitemap.xml returns 200", sitemapRes.status === 200);

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Smoke test error:", err);
  process.exit(1);
});
