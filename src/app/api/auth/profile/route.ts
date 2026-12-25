import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, getPublicUser } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function PATCH(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "auth-profile",
    maxRequests: 20,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawText) as { name?: string; avatarUrl?: string | null };
    const patch: { name?: string; avatarUrl?: string | null } = {};

    if (body.name !== undefined) {
      const cleanName = body.name.trim().slice(0, 64);
      if (!cleanName) {
        return NextResponse.json({ error: "Name cannot be empty." }, { status: 400 });
      }
      patch.name = cleanName;
    }

    if (body.avatarUrl !== undefined) {
      const url = (body.avatarUrl ?? "").trim();
      if (!url) {
        patch.avatarUrl = null;
      } else if (/^https:\/\//i.test(url) || /^data:image\/(png|jpeg|webp);base64,/i.test(url)) {
        if (url.length > 250_000) {
          return NextResponse.json({ error: "Avatar image is too large." }, { status: 400 });
        }
        patch.avatarUrl = url;
      } else {
        return NextResponse.json(
          { error: "Use an https:// image URL or upload PNG/JPG/WebP." },
          { status: 400 }
        );
      }
    }

    const updated = await db.updateUser(user.id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    await db.logActivity({
      userId: user.id,
      category: "auth",
      action: "Profile updated",
      detail: "Updated display name or profile avatar",
      roomCode: null,
    });

    return NextResponse.json({ ok: true, user: getPublicUser(updated) });
  } catch {
    return NextResponse.json({ error: "Could not update profile." }, { status: 500 });
  }
}
