import { NextResponse } from "next/server";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { getSecuritySnapshot } from "@/lib/security/defense";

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
