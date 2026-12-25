import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notifications = await db.listNotificationsByUser(user.id);
  const unreadCount = notifications.filter((n) => !n.read).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as {
    action?: "read_one" | "read_all" | "clear" | "test";
    id?: string;
  };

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
      message: "You will receive meeting alerts, co-host invites, and security notices here.",
      href: "/dashboard",
    });
    return NextResponse.json({ ok: true, notification: n });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
