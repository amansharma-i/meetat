import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ recordings: await db.listRecordingsByHost(user.id) });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Recording id required." }, { status: 400 });
  }
  await db.deleteRecording(id, user.id);
  return NextResponse.json({ ok: true });
}
