import fs from "fs";
import path from "path";
import crypto from "crypto";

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

type SecurityStore = {
  bans: BanRecord[];
  events: SecurityEvent[];
};

const DATA_DIR = path.join(process.cwd(), ".meetat-data");
const SECURITY_FILE = path.join(DATA_DIR, "security.json");

const EMPTY_SECURITY: SecurityStore = { bans: [], events: [] };

// In-memory fast sliding-window rate limiter & strike tracker
const rateBuckets = new Map<string, number[]>();
const strikeMap = new Map<string, number>();

const AUTO_BAN_STRIKE_THRESHOLD = 8;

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

function readSecurity(): SecurityStore {
  try {
    if (!fs.existsSync(SECURITY_FILE)) return { ...EMPTY_SECURITY };
    const raw = fs.readFileSync(SECURITY_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<SecurityStore>;
    return {
      bans: parsed.bans ?? [],
      events: parsed.events ?? [],
    };
  } catch {
    return { ...EMPTY_SECURITY };
  }
}

function writeSecurity(data: SecurityStore) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${SECURITY_FILE}.tmp`;
  // Keep latest 500 events so file stays compact.
  const trimmed: SecurityStore = {
    bans: data.bans,
    events: data.events.slice(-500),
  };
  fs.writeFileSync(tmp, JSON.stringify(trimmed, null, 2), "utf8");
  fs.renameSync(tmp, SECURITY_FILE);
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

export function isIpBanned(ip: string): BanRecord | null {
  if (ip === "127.0.0.1" || ip === "::1") return null; // Never lock out local dev loopback
  const store = readSecurity();
  const rec = store.bans.find((b) => b.ip === ip);
  if (!rec) return null;
  if (!rec.permanent && rec.expiresAt && new Date(rec.expiresAt).getTime() < Date.now()) {
    return null;
  }
  return rec;
}

export function logSecurityEvent(
  event: Omit<SecurityEvent, "id" | "timestamp">
): SecurityEvent {
  const store = readSecurity();
  const full: SecurityEvent = {
    ...event,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  };
  store.events.push(full);
  writeSecurity(store);
  return full;
}

export function banIp(
  ip: string,
  reason: string,
  options?: { permanent?: boolean; minutes?: number; eventPath?: string }
): BanRecord {
  const store = readSecurity();
  const permanent = options?.permanent ?? true;
  const expiresAt = permanent
    ? null
    : new Date(Date.now() + (options?.minutes ?? 60) * 60 * 1000).toISOString();

  const existingIdx = store.bans.findIndex((b) => b.ip === ip);
  const strikes = (strikeMap.get(ip) ?? 0) + 1;

  const record: BanRecord = {
    ip,
    reason,
    permanent,
    expiresAt,
    bannedAt: new Date().toISOString(),
    strikes,
  };

  if (existingIdx !== -1) {
    store.bans[existingIdx] = record;
  } else {
    store.bans.push(record);
  }

  store.events.push({
    id: crypto.randomUUID(),
    ip,
    type: options?.eventPath === "manual" ? "manual_ban" : "auto_ban",
    severity: "critical",
    path: options?.eventPath ?? "/",
    detail: reason,
    timestamp: new Date().toISOString(),
  });

  writeSecurity(store);
  return record;
}

export function unbanIp(ip: string): boolean {
  const store = readSecurity();
  const before = store.bans.length;
  store.bans = store.bans.filter((b) => b.ip !== ip);
  if (store.bans.length === before) return false;
  strikeMap.delete(ip);
  store.events.push({
    id: crypto.randomUUID(),
    ip,
    type: "unban",
    severity: "low",
    path: "/api/security/events",
    detail: "IP manually unbanned by host",
    timestamp: new Date().toISOString(),
  });
  writeSecurity(store);
  return true;
}

export function recordStrike(
  ip: string,
  type: SecurityEvent["type"],
  pathName: string,
  detail: string,
  weight = 1
): { banned: boolean; strikes: number } {
  if (ip === "127.0.0.1" || ip === "::1") {
    logSecurityEvent({ ip, type, severity: "medium", path: pathName, detail });
    return { banned: false, strikes: 0 };
  }

  const next = (strikeMap.get(ip) ?? 0) + weight;
  strikeMap.set(ip, next);

  logSecurityEvent({
    ip,
    type,
    severity: next >= AUTO_BAN_STRIKE_THRESHOLD ? "critical" : weight >= 3 ? "high" : "medium",
    path: pathName,
    detail,
  });

  if (next >= AUTO_BAN_STRIKE_THRESHOLD) {
    banIp(ip, `Auto-banned after repeated security violations: ${detail}`, {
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

export function inspectPayloadForAttack(
  ip: string,
  pathName: string,
  rawPayload: string
): { blocked: boolean; reason?: string } {
  for (const rule of MALICIOUS_PAYLOAD_PATTERNS) {
    if (rule.regex.test(rawPayload)) {
      const reason = `Blocked ${rule.type.replace("_", " ")} attempt`;
      recordStrike(ip, rule.type, pathName, reason, AUTO_BAN_STRIKE_THRESHOLD);
      return { blocked: true, reason };
    }
  }
  return { blocked: false };
}

export function isSuspiciousPath(pathname: string): boolean {
  return SUSPICIOUS_PATH_PATTERNS.some((re) => re.test(pathname));
}

export function getSecuritySnapshot() {
  const store = readSecurity();
  return {
    bans: store.bans.sort((a, b) => b.bannedAt.localeCompare(a.bannedAt)),
    events: [...store.events].reverse().slice(0, 100),
    activeBanCount: store.bans.length,
    totalEventCount: store.events.length,
  };
}
