import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "auth-me",
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUser();
  return NextResponse.json({ user });
}
