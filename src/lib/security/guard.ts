import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  inspectPayloadForAttack,
  isIpBanned,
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

  const ban = await isIpBanned(ip);
  if (ban) {
    return NextResponse.json(
      {
        error: "Access denied. This IP address has been banned.",
        code: "IP_BANNED",
      },
      { status: 403 }
    );
  }

  if (options.rawBody) {
    const attack = await inspectPayloadForAttack(ip, pathName, options.rawBody);
    if (attack.blocked) {
      return NextResponse.json(
        {
          error: "Malicious request detected. Your IP has been banned.",
          code: "AUTO_BANNED",
        },
        { status: 403 }
      );
    }
  }

  const rl = checkRateLimit(ip, options.bucket, options.maxRequests, options.windowMs);
  if (!rl.allowed) {
    const res = await recordStrike(
      ip,
      "rate_limit",
      pathName,
      `Exceeded ${options.maxRequests} requests on ${options.bucket}`,
      2
    );
    return NextResponse.json(
      {
        error: res.banned
          ? "Repeated abuse detected. Your IP has been banned."
          : "Too many requests. Please wait and try again.",
        code: res.banned ? "AUTO_BANNED" : "RATE_LIMITED",
      },
      { status: res.banned ? 403 : 429 }
    );
  }

  return null;
}
