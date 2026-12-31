import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const blocked = await guardApiRequest(request, {
    bucket: "notifications-get",
    maxRequests: 60,
    windowMs: 60_000,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notifications = await db.listNotificationsByUser(user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function POST(request: NextRequest) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "notifications",
    maxRequests: 40,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { action?: string; id?: string };
  try {
    body = JSON.parse(rawText) as { action?: string; id?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (body.action === "read_one" && body.id) {
    await db.markNotificationsRead(user.id, body.id);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "read_all") {
    await db.markNotificationsRead(user.id);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "clear") {
    await db.clearNotifications(user.id);
    return NextResponse.json({ ok: true });
  }
  if (body.action === "test") {
    const n = await db.createNotification({
      userId: user.id,
      type: "system",
      title: "Notifications are active",
      message:
        "You will receive meeting alerts, co-host invites, and security notices here.",
      href: "/dashboard",
    });
    return NextResponse.json({ ok: true, notification: n });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
