import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "summaries-get",
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ summaries: await db.listSummariesByHost(user.id) });
}

export async function DELETE(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "summaries-delete",
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Summary id required." }, { status: 400 });
  }
  const deleted = await db.deleteSummary(id, user.id);
  if (!deleted) {
    return NextResponse.json({ error: "Summary not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
