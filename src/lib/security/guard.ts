import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  inspectPayloadForAttack,
  recordStrike,
} from "@/lib/security/defense";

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

  const rl = checkRateLimit(ip, options.bucket, options.maxRequests, options.windowMs);
  if (!rl.allowed) {
    await recordStrike(
      ip,
      "rate_limit",
      pathName,
      `Exceeded ${options.maxRequests} requests on ${options.bucket}`,
      2
    );
    return NextResponse.json(
      {
        error: "Too many requests. Please wait a moment and try again.",
        code: "RATE_LIMITED",
      },
      { status: 429 }
    );
  }

  return null;
}
