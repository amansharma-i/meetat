import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  inspectPayloadForAttack,
  recordStrike,
  type RateLimitResult,
} from "@/lib/security/defense";

export function buildRateLimitHeaders(rl: RateLimitResult): HeadersInit {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(rl.limit),
    "X-RateLimit-Remaining": String(rl.remaining),
    "X-RateLimit-Reset": String(rl.resetAt),
  };
  if (!rl.allowed) {
    headers["Retry-After"] = String(rl.retryAfterSeconds);
  }
  return headers;
}

export async function guardApiRequest(
  request: NextRequest,
  options: {
    bucket: string;
    maxRequests: number;
    windowMs: number;
    rawBody?: string;
  }
): Promise<NextResponse | null> {
  const ip = getClientIp(request.headers);
  const pathName = request.nextUrl.pathname;

  if (options.rawBody) {
    const attack = await inspectPayloadForAttack(ip, pathName, options.rawBody);
    if (attack.blocked) {
      return NextResponse.json(
        {
          error: "This request was blocked because it contains unsafe content.",
          code: "REQUEST_BLOCKED",
        },
        { status: 403 }
      );
    }
  }

  const rl = checkRateLimit(
    ip,
    options.bucket,
    options.maxRequests,
    options.windowMs
  );
  if (!rl.allowed) {
    // Log asynchronously so a slow/unreachable database never delays or breaks HTTP 429 responses.
    void recordStrike(
      ip,
      "rate_limit",
      pathName,
      `Exceeded ${options.maxRequests} requests on ${options.bucket}`,
      2
    ).catch(() => {});
    return NextResponse.json(
      {
        error: "Too many requests. Please wait a moment and try again.",
        code: "RATE_LIMITED",
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      {
        status: 429,
        headers: buildRateLimitHeaders(rl),
      }
    );
  }

  return null;
}
