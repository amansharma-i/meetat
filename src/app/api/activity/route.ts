import { NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ logs: await db.listActivityByUser(user.id) });
}

export async function DELETE() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await db.clearActivity(user.id);
  return NextResponse.json({ ok: true });
}
