/**
 * Automated MeetAt smoke & security verification script.
 * Usage:
 *   npm run dev   (in another terminal)
 *   npm run test:smoke
 *
 * Optional: SMOKE_BASE_URL=https://your-staging.app npm run test:smoke
 */

const BASE = (process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/$/, "");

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

async function run() {
  console.log(`Running MeetAt smoke tests against ${BASE}\n`);

  // 1. Health endpoint
  const healthRes = await fetch(`${BASE}/api/health`);
  const healthBody = await healthRes.json();
  check("GET /api/health returns 200 ok", healthRes.status === 200 && healthBody.status === "ok");

  // 2. Hardened security headers
  check("Security header: X-Content-Type-Options", healthRes.headers.get("x-content-type-options") === "nosniff");
  check("Security header: X-Frame-Options", healthRes.headers.get("x-frame-options") === "DENY");
  check("Security header: Content-Security-Policy", Boolean(healthRes.headers.get("content-security-policy")));

  // 3. Edge scanner blocking
  const envRes = await fetch(`${BASE}/.env`);
  check("Edge firewall blocks /.env probe with 403", envRes.status === 403, `got ${envRes.status}`);

  const gitRes = await fetch(`${BASE}/.git/config`);
  check("Edge firewall blocks /.git/config probe with 403", gitRes.status === 403, `got ${gitRes.status}`);

  // 4. Unauthenticated RBAC protection
  const secRes = await fetch(`${BASE}/api/security/events`);
  check("GET /api/security/events rejects unauthenticated with 401", secRes.status === 401, `got ${secRes.status}`);

  const meetRes = await fetch(`${BASE}/api/meetings`);
  check("GET /api/meetings rejects unauthenticated with 401", meetRes.status === 401, `got ${meetRes.status}`);

  const recRes = await fetch(`${BASE}/api/recordings`);
  check("GET /api/recordings rejects unauthenticated with 401", recRes.status === 401, `got ${recRes.status}`);

  const notifRes = await fetch(`${BASE}/api/notifications`);
  check("GET /api/notifications rejects unauthenticated with 401", notifRes.status === 401, `got ${notifRes.status}`);

  const actRes = await fetch(`${BASE}/api/activity`);
  check("GET /api/activity rejects unauthenticated with 401", actRes.status === 401, `got ${actRes.status}`);

  const sumRes = await fetch(`${BASE}/api/summaries`);
  check("GET /api/summaries rejects unauthenticated with 401", sumRes.status === 401, `got ${sumRes.status}`);

  const pkRes = await fetch(`${BASE}/api/auth/passkey`);
  check("GET /api/auth/passkey rejects unauthenticated with 401", pkRes.status === 401, `got ${pkRes.status}`);

  // 5. Validation on LiveKit token endpoint
  const badTokenRes = await fetch(`${BASE}/api/livekit/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room: "", name: "" }),
  });
  check("POST /api/livekit/token rejects empty payload with 400", badTokenRes.status === 400, `got ${badTokenRes.status}`);

  // 6. SEO files
  const robotsRes = await fetch(`${BASE}/robots.txt`);
  check("GET /robots.txt returns 200", robotsRes.status === 200);

  const sitemapRes = await fetch(`${BASE}/sitemap.xml`);
  check("GET /sitemap.xml returns 200", sitemapRes.status === 200);

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error("Smoke test error:", err);
  process.exit(1);
});
