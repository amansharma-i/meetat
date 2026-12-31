import { NextRequest, NextResponse } from "next/server";

const SCANNER_PATHS = [
  /\/\.env/i,
  /\/\.git/i,
  /\/wp-admin/i,
  /\/wp-login/i,
  /\/phpmyadmin/i,
  /\/xmlrpc\.php/i,
  /\/etc\/passwd/i,
  /\.\.\//,
  /%2e%2e/i,
];

const QUERY_ATTACK_REGEX =
  /(\bunion\b\s+\bselect\b|<\s*script\b|javascript:|onerror\s*=|\bdrop\b\s+\btable\b)/i;

// Edge-safe global sliding-window burst shields.
// Individual API routes also enforce stricter endpoint-specific and per-email limits via guardApiRequest.
const EDGE_GLOBAL_LIMIT = 120;
const EDGE_AUTH_PAGE_LIMIT = 40;
const EDGE_WINDOW_MS = 60_000;
const AUTH_PAGE_PATHS = new Set([
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
]);
const edgeBuckets = new Map<string, number[]>();

function getEdgeClientIp(request: NextRequest): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "127.0.0.1"
  );
}

function checkEdgeRateLimit(key: string, maxRequests: number) {
  const now = Date.now();
  const history = (edgeBuckets.get(key) ?? []).filter(
    (t) => now - t < EDGE_WINDOW_MS
  );

  if (edgeBuckets.size > 5000) {
    for (const [k, entries] of edgeBuckets) {
      if (entries.length === 0 || now - entries[entries.length - 1] > EDGE_WINDOW_MS) {
        edgeBuckets.delete(k);
      }
    }
  }

  if (history.length >= maxRequests) {
    edgeBuckets.set(key, history);
    const oldest = history[0] ?? now;
    const resetMs = oldest + EDGE_WINDOW_MS;
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAt: Math.ceil(resetMs / 1000),
      retryAfterSeconds: Math.max(1, Math.ceil((resetMs - now) / 1000)),
    };
  }

  history.push(now);
  edgeBuckets.set(key, history);
  const oldest = history[0] ?? now;
  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - history.length),
    resetAt: Math.ceil((oldest + EDGE_WINDOW_MS) / 1000),
    retryAfterSeconds: 0,
  };
}

function applySecurityHeaders(response: NextResponse) {
  const isProd = process.env.NODE_ENV === "production";
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "0");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()"
  );
  response.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      isProd
        ? "script-src 'self' 'unsafe-inline' https://www.google.com https://www.gstatic.com"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.google.com https://www.gstatic.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "media-src 'self' blob: mediastream: https:",
      "worker-src 'self' blob:",
      isProd
        ? "connect-src 'self' wss: https:"
        : "connect-src 'self' wss: https: ws: http:",
      "frame-src 'self' https://www.google.com",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );
  return response;
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Immediate edge block for vulnerability scanners & path traversal probes
  if (SCANNER_PATHS.some((re) => re.test(pathname))) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (search) {
    let decodedSearch = search;
    try {
      decodedSearch = decodeURIComponent(search);
    } catch {
      // Malformed percent-encoding: inspect the raw query string instead of throwing.
    }
    if (QUERY_ATTACK_REGEX.test(decodedSearch)) {
      return new NextResponse("Forbidden — suspicious query blocked", {
        status: 403,
      });
    }
  }

  // Global sliding-window rate limit for /api/* endpoints (excluding the /api docs page
  // and signed LiveKit webhook deliveries so event bursts are never dropped at the edge)
  // plus a tighter page-level burst limit for auth pages (/login, /signup, /forgot-password, /reset-password).
  const isApiEndpoint =
    pathname.startsWith("/api/") && pathname !== "/api/livekit/webhook";
  const isAuthPage = AUTH_PAGE_PATHS.has(pathname);

  let edgeRl: ReturnType<typeof checkEdgeRateLimit> | null = null;
  if (isApiEndpoint || isAuthPage) {
    const ip = getEdgeClientIp(request);
    edgeRl = isAuthPage
      ? checkEdgeRateLimit(`auth-page:${ip}`, EDGE_AUTH_PAGE_LIMIT)
      : checkEdgeRateLimit(`api:${ip}`, EDGE_GLOBAL_LIMIT);
    if (!edgeRl.allowed) {
      const blocked = isAuthPage
        ? new NextResponse(
            `Too many requests. Please wait ${edgeRl.retryAfterSeconds} seconds and try again.`,
            {
              status: 429,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            }
          )
        : NextResponse.json(
            {
              error: "Too many API requests. Please wait and retry.",
              code: "RATE_LIMITED",
              retryAfterSeconds: edgeRl.retryAfterSeconds,
            },
            { status: 429 }
          );
      blocked.headers.set("X-RateLimit-Limit", String(edgeRl.limit));
      blocked.headers.set("X-RateLimit-Remaining", "0");
      blocked.headers.set("X-RateLimit-Reset", String(edgeRl.resetAt));
      blocked.headers.set("Retry-After", String(edgeRl.retryAfterSeconds));
      return applySecurityHeaders(blocked);
    }
  }

  const response = NextResponse.next();
  if (edgeRl) {
    response.headers.set("X-RateLimit-Limit", String(edgeRl.limit));
    response.headers.set("X-RateLimit-Remaining", String(edgeRl.remaining));
    response.headers.set("X-RateLimit-Reset", String(edgeRl.resetAt));
  }

  return applySecurityHeaders(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
