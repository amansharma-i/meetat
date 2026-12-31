import crypto from "crypto";
import { getDb } from "@/lib/mongodb";

export type ThreatSeverity = "low" | "medium" | "high" | "critical";

export type SecurityEvent = {
  id: string;
  ip: string;
  type:
    | "rate_limit"
    | "brute_force"
    | "sqli_probe"
    | "xss_probe"
    | "path_traversal"
    | "scanner_probe"
    | "invalid_token"
    | "manual_ban"
    | "auto_ban"
    | "unban";
  severity: ThreatSeverity;
  path: string;
  detail: string;
  timestamp: string;
  createdAtDate?: Date;
};

// In-memory fast sliding-window rate limiter & strike tracker.
// Strikes are used for logging/severity only — ordinary visitors are never auto IP-banned.
const rateBuckets = new Map<string, number[]>();
const strikeMap = new Map<string, number>();

const NO_ID = { projection: { _id: 0 } } as const;

const SUSPICIOUS_PATH_PATTERNS = [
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

const MALICIOUS_PAYLOAD_PATTERNS = [
  { type: "sqli_probe" as const, regex: /(\bunion\b\s+\bselect\b|\bdrop\b\s+\btable\b|\bor\b\s+1\s*=\s*1|;\s*--)/i },
  { type: "xss_probe" as const, regex: /(<\s*script\b|javascript:|onerror\s*=|onload\s*=)/i },
  { type: "path_traversal" as const, regex: /(\.\.\/|\.\.\\|%2e%2e%2f)/i },
];

async function eventsCollection() {
  const db = await getDb();
  return db.collection<SecurityEvent>("securityEvents");
}

export function getClientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("cf-connecting-ip")?.trim() ||
    "127.0.0.1"
  );
}

export async function logSecurityEvent(
  event: Omit<SecurityEvent, "id" | "timestamp">
): Promise<SecurityEvent> {
  const events = await eventsCollection();
  const full: SecurityEvent = {
    ...event,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    createdAtDate: new Date(),
  };
  await events.insertOne({ ...full });
  return full;
}

export async function recordStrike(
  ip: string,
  type: SecurityEvent["type"],
  pathName: string,
  detail: string,
  weight = 1
): Promise<{ banned: boolean; strikes: number }> {
  if (ip === "127.0.0.1" || ip === "::1") {
    await logSecurityEvent({ ip, type, severity: "medium", path: pathName, detail });
    return { banned: false, strikes: 0 };
  }

  const next = (strikeMap.get(ip) ?? 0) + weight;
  strikeMap.set(ip, next);

  await logSecurityEvent({
    ip,
    type,
    severity: weight >= 3 ? "high" : "medium",
    path: pathName,
    detail,
  });

  // Never auto-ban an IP. Repeated attempts are logged for admin review only.
  return { banned: false, strikes: next };
}

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number; // unix epoch seconds
  retryAfterSeconds: number;
};

export function checkRateLimit(
  ip: string,
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const key = `${ip}:${bucketKey}`;
  const now = Date.now();
  const history = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);

  // Opportunistically drop stale buckets so spoofed/unique IPs cannot grow memory without bound.
  if (rateBuckets.size > 5000) {
    for (const [k, entries] of rateBuckets) {
      if (entries.length === 0 || now - entries[entries.length - 1] > 10 * 60 * 1000) {
        rateBuckets.delete(k);
      }
    }
  }

  if (history.length >= maxRequests) {
    rateBuckets.set(key, history);
    const oldestMs = history[0] ?? now;
    const resetMs = oldestMs + windowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - now) / 1000));
    return {
      allowed: false,
      limit: maxRequests,
      remaining: 0,
      resetAt: Math.ceil(resetMs / 1000),
      retryAfterSeconds,
    };
  }

  history.push(now);
  rateBuckets.set(key, history);
  const oldestMs = history[0] ?? now;
  const resetMs = oldestMs + windowMs;
  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - history.length),
    resetAt: Math.ceil(resetMs / 1000),
    retryAfterSeconds: 0,
  };
}

// Per-account verification attempt throttle (OTP/2FA/password-reset brute-force protection).
const authFailures = new Map<string, number[]>();

export function isAuthThrottled(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000
): boolean {
  return getAuthThrottleRetryAfter(key, maxAttempts, windowMs) > 0;
}

export function getAuthThrottleRetryAfter(
  key: string,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000
): number {
  const now = Date.now();
  const recent = (authFailures.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length === 0) {
    authFailures.delete(key);
  } else {
    authFailures.set(key, recent);
  }
  if (authFailures.size > 5000) {
    const cutoff = now - 60 * 60 * 1000;
    for (const [k, entries] of authFailures) {
      if (entries.length === 0 || entries[entries.length - 1] < cutoff) {
        authFailures.delete(k);
      }
    }
  }
  if (recent.length < maxAttempts) return 0;
  const oldest = recent[0] ?? now;
  return Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
}

export function noteAuthFailure(key: string, windowMs = 15 * 60 * 1000): number {
  const now = Date.now();
  const recent = (authFailures.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  authFailures.set(key, recent);
  return recent.length;
}

export function clearAuthFailures(key: string): void {
  authFailures.delete(key);
}

export async function inspectPayloadForAttack(
  ip: string,
  pathName: string,
  rawPayload: string
): Promise<{ blocked: boolean; reason?: string }> {
  for (const rule of MALICIOUS_PAYLOAD_PATTERNS) {
    if (rule.regex.test(rawPayload)) {
      const reason = `Blocked ${rule.type.replace("_", " ")} attempt`;
      // Still block the malicious payload even if security-event logging cannot reach MongoDB.
      void recordStrike(ip, rule.type, pathName, reason, 3).catch(() => {});
      return { blocked: true, reason };
    }
  }
  return { blocked: false };
}

export function isSuspiciousPath(pathname: string): boolean {
  return SUSPICIOUS_PATH_PATTERNS.some((re) => re.test(pathname));
}

export async function getSecuritySnapshot() {
  const events = await eventsCollection();
  const [eventList, totalEventCount] = await Promise.all([
    events.find({}, NO_ID).sort({ timestamp: -1 }).limit(100).toArray(),
    events.countDocuments(),
  ]);
  return {
    events: eventList,
    totalEventCount,
  };
}
