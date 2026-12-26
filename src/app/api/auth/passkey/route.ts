import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const passkeys = (await db.listPasskeysByUser(user.id)).map((p) => ({
    id: p.id,
    label: p.label,
    algorithm: p.algorithm,
    createdAt: p.createdAt,
    lastUsedAt: p.lastUsedAt,
  }));
  return NextResponse.json({ passkeys });
}

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Passkey id required." }, { status: 400 });
  }
  const removed = await db.deletePasskey(id, user.id);
  if (removed) {
    await db.logActivity({
      userId: user.id,
      category: "auth",
      action: "Passkey removed",
      detail: "Revoked a WebAuthn passkey from your account",
      roomCode: null,
    });
  }
  if (!removed) {
    return NextResponse.json({ error: "Passkey not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
