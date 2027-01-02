const AUTH_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

/**
 * Validates a redirect destination strictly as a same-origin relative path
 * to prevent open-redirect attacks (rejects //evil.com, https://..., backslashes,
 * control characters, and auth page loops).
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

  const pathname = value.split(/[?#]/)[0] || "/";
  if (AUTH_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return fallback;
  }
  return value;
}

export function buildAuthHref(
  base: "/login" | "/signup",
  nextPath?: string | null
): string {
  const safe = sanitizeNextPath(nextPath, "");
  if (!safe || safe === "/dashboard") return base;
  return `${base}?next=${encodeURIComponent(safe)}`;
}
