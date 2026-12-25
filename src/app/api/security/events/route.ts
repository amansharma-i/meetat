import { NextRequest, NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { banIp, getSecuritySnapshot, unbanIp } from "@/lib/security/defense";

export const runtime = "nodejs";

export async function GET() {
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

export async function POST(request: NextRequest) {
  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if ((user.role ?? "user") !== "admin") {
    return NextResponse.json(
      { error: "Admin access required to manage IP bans." },
      { status: 403 }
    );
  }

  const body = (await request.json()) as {
    action?: "ban" | "unban";
    ip?: string;
    reason?: string;
  };

  const ip = (body.ip ?? "").trim();
  if (!ip || ip.length > 64) {
    return NextResponse.json({ error: "Enter a valid IP address." }, { status: 400 });
  }

  if (body.action === "ban") {
    const rec = await banIp(ip, body.reason?.trim() || "Manually banned by host", {
      permanent: true,
      eventPath: "manual",
    });
    return NextResponse.json({ ok: true, ban: rec });
  }

  if (body.action === "unban") {
    await unbanIp(ip);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
