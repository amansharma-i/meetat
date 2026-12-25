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
      return new NextResponse("Forbidden — suspicious query blocked", { status: 403 });
    }
  }

  const response = NextResponse.next();

  // Hardened production security headers
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-XSS-Protection", "0");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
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
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.google.com https://www.gstatic.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "media-src 'self' blob: mediastream:",
      "worker-src 'self' blob:",
      "connect-src 'self' wss: https: ws: http:",
      "frame-src 'self' https://www.google.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
