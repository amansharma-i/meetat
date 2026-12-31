import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { getSecuritySnapshot } from "@/lib/security/defense";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "security-events",
    maxRequests: 30,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if ((user.role ?? "user") !== "admin") {
    return NextResponse.json(
      { error: "Admin access required to view security logs." },
      { status: 403 }
    );
  }
  return NextResponse.json(await getSecuritySnapshot());
}
