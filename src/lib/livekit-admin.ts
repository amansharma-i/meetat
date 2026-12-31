import crypto from "crypto";
import {
  EgressClient,
  EgressStatus,
  RoomServiceClient,
  WebhookReceiver,
  type EgressInfo,
} from "livekit-server-sdk";

export function readLiveKitConfig() {
  const url = (process.env.LIVEKIT_URL ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  return { url, apiKey, apiSecret };
}

function toHttpUrl(url: string): string {
  return url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
}

export function getRoomServiceClient(): RoomServiceClient | null {
  const { url, apiKey, apiSecret } = readLiveKitConfig();
  if (!url || !apiKey || !apiSecret) return null;
  return new RoomServiceClient(toHttpUrl(url), apiKey, apiSecret);
}

export function getEgressClient(): EgressClient | null {
  const { url, apiKey, apiSecret } = readLiveKitConfig();
  if (!url || !apiKey || !apiSecret) return null;
  return new EgressClient(toHttpUrl(url), apiKey, apiSecret);
}

export function getWebhookReceiver(): WebhookReceiver | null {
  const { apiKey, apiSecret } = readLiveKitConfig();
  if (!apiKey || !apiSecret) return null;
  return new WebhookReceiver(apiKey, apiSecret);
}

export async function deleteLiveKitRoom(roomCode: string): Promise<void> {
  const svc = getRoomServiceClient();
  if (!svc) return;
  try {
    await svc.deleteRoom(roomCode);
  } catch {
    // Room may already be empty/closed; cleanup is best-effort.
  }
}

export function getStorageConfig() {
  const bucket = (process.env.B2_BUCKET || process.env.S3_BUCKET || "").trim();
  const endpoint = (process.env.B2_ENDPOINT || process.env.S3_ENDPOINT || "")
    .trim()
    .replace(/\/+$/, "");
  const accessKey = (
    process.env.B2_KEY_ID ||
    process.env.S3_ACCESS_KEY_ID ||
    ""
  ).trim();
  const secret = (
    process.env.B2_APPLICATION_KEY ||
    process.env.S3_SECRET_ACCESS_KEY ||
    ""
  ).trim();
  const rawRegion = (
    process.env.B2_REGION ||
    process.env.S3_REGION ||
    ""
  ).trim();
  // Backblaze B2 S3 endpoints encode the canonical bucket region in the host
  // (e.g. https://s3.us-east-005.backblazeb2.com). Prefer it when present so
  // SigV4 presigned URLs and ListObjectsV2 never fail on a mismatched B2_REGION.
  const b2RegionMatch = endpoint.match(
    /^https?:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com/i
  );
  const region = b2RegionMatch?.[1] || rawRegion || "us-west-004";
  return {
    configured: Boolean(bucket && endpoint && accessKey && secret),
    bucket,
    endpoint,
    accessKey,
    secret,
    region,
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

/**
 * Generates an AWS SigV4 presigned GET URL for a private Backblaze B2 / S3
 * recording object with zero external SDK dependencies.
 */
export function createPresignedDownloadUrl(
  storageKey: string,
  expiresInSeconds = 3600
): string | null {
  const cfg = getStorageConfig();
  if (!cfg.configured || !storageKey) return null;

  try {
    const endpointUrl = new URL(cfg.endpoint);
    const cleanKey = storageKey.replace(/^\/+/, "");
    const basePath = endpointUrl.pathname.replace(/\/+$/, "");
    const canonicalPath = `${basePath}/${encodeRfc3986(cfg.bucket)}/${cleanKey
      .split("/")
      .map(encodeRfc3986)
      .join("/")}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const clampedTtl = Math.max(60, Math.min(86_400, Math.floor(expiresInSeconds)));

    const queryParams: Array<[string, string]> = [
      ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
      ["X-Amz-Credential", `${cfg.accessKey}/${credentialScope}`],
      ["X-Amz-Date", amzDate],
      ["X-Amz-Expires", String(clampedTtl)],
      ["X-Amz-SignedHeaders", "host"],
    ];
    queryParams.sort(([a], [b]) => a.localeCompare(b));
    const canonicalQuery = queryParams
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join("&");

    const canonicalRequest = [
      "GET",
      canonicalPath,
      canonicalQuery,
      `host:${endpointUrl.host}\n`,
      "host",
      "UNSIGNED-PAYLOAD",
    ].join("\n");

    const hashedRequest = crypto
      .createHash("sha256")
      .update(canonicalRequest, "utf8")
      .digest("hex");

    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      hashedRequest,
    ].join("\n");

    const kDate = hmacSha256(`AWS4${cfg.secret}`, dateStamp);
    const kRegion = hmacSha256(kDate, cfg.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign, "utf8")
      .digest("hex");

    return `${endpointUrl.protocol}//${endpointUrl.host}${canonicalPath}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  } catch {
    return null;
  }
}

export type BucketRecordingObject = {
  storageKey: string;
  sizeBytes: number;
  lastModified: string;
};

const RECORDING_VIDEO_EXT_RE = /\.(mp4|webm|mkv|mov)$/i;

function unescapeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Lists video recording objects in the configured Backblaze B2 / S3 bucket
 * using AWS SigV4 ListObjectsV2 with zero external SDK dependencies.
 */
export async function listBucketObjects(
  prefix = "recordings/"
): Promise<BucketRecordingObject[]> {
  const cfg = getStorageConfig();
  if (!cfg.configured) return [];

  try {
    const endpointUrl = new URL(cfg.endpoint);
    const basePath = endpointUrl.pathname.replace(/\/+$/, "");
    const canonicalPath = `${basePath}/${encodeRfc3986(cfg.bucket)}`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${cfg.region}/s3/aws4_request`;
    const payloadHash = crypto
      .createHash("sha256")
      .update("", "utf8")
      .digest("hex");

    const queryParams: Array<[string, string]> = [
      ["list-type", "2"],
      ["max-keys", "100"],
    ];
    if (prefix) {
      queryParams.push(["prefix", prefix]);
    }
    queryParams.sort(([a], [b]) => a.localeCompare(b));
    const canonicalQuery = queryParams
      .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
      .join("&");

    const canonicalHeaders = `host:${endpointUrl.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      "GET",
      canonicalPath,
      canonicalQuery,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const hashedRequest = crypto
      .createHash("sha256")
      .update(canonicalRequest, "utf8")
      .digest("hex");
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      hashedRequest,
    ].join("\n");

    const kDate = hmacSha256(`AWS4${cfg.secret}`, dateStamp);
    const kRegion = hmacSha256(kDate, cfg.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign, "utf8")
      .digest("hex");

    const url = `${endpointUrl.protocol}//${endpointUrl.host}${canonicalPath}?${canonicalQuery}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });

    if (!res.ok) return [];
    const xml = await res.text();
    const results: BucketRecordingObject[] = [];
    for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const block = match[1];
      const rawKey = block.match(/<Key>([^<]+)<\/Key>/)?.[1];
      if (!rawKey) continue;
      const storageKey = unescapeXml(rawKey.trim());
      if (!RECORDING_VIDEO_EXT_RE.test(storageKey)) continue;
      const rawSize = block.match(/<Size>([^<]+)<\/Size>/)?.[1];
      const rawMod = block.match(/<LastModified>([^<]+)<\/LastModified>/)?.[1];
      const sizeBytes = rawSize ? Number(rawSize) : 0;
      results.push({
        storageKey,
        sizeBytes: Number.isFinite(sizeBytes) && sizeBytes > 0 ? Math.round(sizeBytes) : 0,
        lastModified: rawMod ? unescapeXml(rawMod.trim()) : new Date().toISOString(),
      });
    }
    results.sort(
      (a, b) =>
        new Date(b.lastModified).getTime() - new Date(a.lastModified).getTime()
    );
    return results;
  } catch {
    return [];
  }
}

export function parseRoomCodeFromStorageKey(storageKey: string): {
  roomCode: string;
  createdAtIso: string | null;
} {
  const filename = storageKey.split("/").pop() || storageKey;
  const withoutExt = filename.replace(RECORDING_VIDEO_EXT_RE, "");
  const tsMatch = withoutExt.match(/^(.+)-(\d{12,15})$/);
  if (tsMatch) {
    const ms = Number(tsMatch[2]);
    const parsedDate = Number.isFinite(ms) ? new Date(ms) : null;
    return {
      roomCode: tsMatch[1].toLowerCase(),
      createdAtIso:
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toISOString()
          : null,
    };
  }
  return {
    roomCode: withoutExt.toLowerCase(),
    createdAtIso: null,
  };
}

export type MappedEgressPatch = {
  status: "recording" | "ready" | "failed";
  url?: string | null;
  storageKey?: string | null;
  durationSeconds?: number | null;
  sizeBytes?: number | null;
  error?: string | null;
};

export function mapEgressInfoToPatch(info: EgressInfo): MappedEgressPatch {
  const file = info.fileResults?.[0];
  const rawLocation = file?.location?.trim() || "";
  const safeUrl = /^https:\/\//i.test(rawLocation) ? rawLocation : undefined;
  const storageKey = file?.filename?.trim() || undefined;
  const durationNs = file?.duration ? Number(file.duration) : 0;
  const durationSeconds =
    Number.isFinite(durationNs) && durationNs > 0
      ? Math.round(durationNs / 1_000_000_000)
      : undefined;
  const sizeNum = file?.size ? Number(file.size) : 0;
  const sizeBytes =
    Number.isFinite(sizeNum) && sizeNum > 0 ? Math.round(sizeNum) : undefined;

  let status: "recording" | "ready" | "failed" = "recording";
  if (info.status === EgressStatus.EGRESS_COMPLETE) {
    status = "ready";
  } else if (
    info.status === EgressStatus.EGRESS_FAILED ||
    info.status === EgressStatus.EGRESS_ABORTED ||
    info.status === EgressStatus.EGRESS_LIMIT_REACHED
  ) {
    status = "failed";
  }

  return {
    status,
    ...(safeUrl !== undefined ? { url: safeUrl } : {}),
    ...(storageKey !== undefined ? { storageKey } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    ...(sizeBytes !== undefined ? { sizeBytes } : {}),
    ...(info.error ? { error: info.error.slice(0, 300) } : {}),
  };
}
