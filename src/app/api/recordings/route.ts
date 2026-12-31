import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { loadUserRecordings } from "@/lib/recordings";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "recordings-get",
    maxRequests: 40,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const recordings = await loadUserRecordings(user, {
    reconcileEgress: true,
    includeBucket: true,
  });

  return NextResponse.json({ recordings });
}

export async function DELETE(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "recordings-delete",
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
    return NextResponse.json({ error: "Recording id required." }, { status: 400 });
  }
  const deleted = await db.deleteRecording(id, user.id);
  if (!deleted) {
    return NextResponse.json({ error: "Recording not found." }, { status: 404 });
  }
  await db.logActivity({
    userId: user.id,
    category: "recording",
    action: "Recording removed",
    detail: "Removed a recording record from your workspace",
    roomCode: null,
  });
  return NextResponse.json({ ok: true });
}
