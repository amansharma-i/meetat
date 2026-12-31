import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "auth-logout",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
