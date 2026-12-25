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
};

export type BanRecord = {
  ip: string;
  reason: string;
  permanent: boolean;
  expiresAt: string | null;
  bannedAt: string;
  strikes: number;
};

// In-memory fast sliding-window rate limiter & strike tracker
const rateBuckets = new Map<string, number[]>();
const strikeMap = new Map<string, number>();

const AUTO_BAN_STRIKE_THRESHOLD = 8;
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

async function bansCollection() {
  const db = await getDb();
  return db.collection<BanRecord>("securityBans");
}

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

export async function isIpBanned(ip: string): Promise<BanRecord | null> {
  if (ip === "127.0.0.1" || ip === "::1") return null; // Never lock out local dev loopback
  const bans = await bansCollection();
  const rec = await bans.findOne({ ip }, NO_ID);
  if (!rec) return null;
  if (!rec.permanent && rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) {
    return null;
  }
  return rec;
}

export async function logSecurityEvent(
  event: Omit<SecurityEvent, "id" | "timestamp">
): Promise<SecurityEvent> {
  const events = await eventsCollection();
  const full: SecurityEvent = {
    ...event,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  };
  await events.insertOne({ ...full });
  return full;
}

export async function banIp(
  ip: string,
  reason: string,
  options?: { permanent?: boolean; minutes?: number; eventPath?: string }
): Promise<BanRecord> {
  const bans = await bansCollection();
  const events = await eventsCollection();
  const permanent = options?.permanent ?? true;
  const expiresAt = permanent
    ? null
    : new Date(Date.now() + (options?.minutes ?? 60) * 60 * 1000).toISOString();

  const strikes = (strikeMap.get(ip) ?? 0) + 1;

  const record: BanRecord = {
    ip,
    reason,
    permanent,
    expiresAt,
    bannedAt: new Date().toISOString(),
    strikes,
  };

  await bans.updateOne({ ip }, { $set: record }, { upsert: true });
  await events.insertOne({
    id: crypto.randomUUID(),
    ip,
    type: options?.eventPath === "manual" ? "manual_ban" : "auto_ban",
    severity: "critical",
    path: options?.eventPath ?? "/",
    detail: reason,
    timestamp: new Date().toISOString(),
  });

  return record;
}

export async function unbanIp(ip: string): Promise<boolean> {
  const bans = await bansCollection();
  const events = await eventsCollection();
  const res = await bans.deleteOne({ ip });
  if (res.deletedCount === 0) return false;
  strikeMap.delete(ip);
  await events.insertOne({
    id: crypto.randomUUID(),
    ip,
    type: "unban",
    severity: "low",
    path: "/api/security/events",
    detail: "IP manually unbanned by host",
    timestamp: new Date().toISOString(),
  });
  return true;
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
    severity: next >= AUTO_BAN_STRIKE_THRESHOLD ? "critical" : weight >= 3 ? "high" : "medium",
    path: pathName,
    detail,
  });

  if (next >= AUTO_BAN_STRIKE_THRESHOLD) {
    await banIp(ip, `Auto-banned after repeated security violations: ${detail}`, {
      permanent: true,
      eventPath: pathName,
    });
    return { banned: true, strikes: next };
  }

  return { banned: false, strikes: next };
}

export function checkRateLimit(
  ip: string,
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number } {
  const key = `${ip}:${bucketKey}`;
  const now = Date.now();
  const history = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);

  if (history.length >= maxRequests) {
    rateBuckets.set(key, history);
    return { allowed: false, remaining: 0 };
  }

  history.push(now);
  rateBuckets.set(key, history);
  return { allowed: true, remaining: Math.max(0, maxRequests - history.length) };
}

export async function inspectPayloadForAttack(
  ip: string,
  pathName: string,
  rawPayload: string
): Promise<{ blocked: boolean; reason?: string }> {
  for (const rule of MALICIOUS_PAYLOAD_PATTERNS) {
    if (rule.regex.test(rawPayload)) {
      const reason = `Blocked ${rule.type.replace("_", " ")} attempt`;
      await recordStrike(ip, rule.type, pathName, reason, AUTO_BAN_STRIKE_THRESHOLD);
      return { blocked: true, reason };
    }
  }
  return { blocked: false };
}

export function isSuspiciousPath(pathname: string): boolean {
  return SUSPICIOUS_PATH_PATTERNS.some((re) => re.test(pathname));
}

export async function getSecuritySnapshot() {
  const bans = await bansCollection();
  const events = await eventsCollection();
  const [banList, eventList, totalEventCount] = await Promise.all([
    bans.find({}, NO_ID).sort({ bannedAt: -1 }).toArray(),
    events.find({}, NO_ID).sort({ timestamp: -1 }).limit(100).toArray(),
    events.countDocuments(),
  ]);
  return {
    bans: banList,
    events: eventList,
    activeBanCount: banList.length,
    totalEventCount,
  };
}
