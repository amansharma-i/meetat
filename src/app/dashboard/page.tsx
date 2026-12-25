import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata = {
  title: "Workspace Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const meetings = await db.listMeetingsByHostOrCoHost(user.id, user.email);
  const recordings = await db.listRecordingsByHost(user.id);
  const summaries = await db.listSummariesByHost(user.id);
  const notifications = await db.listNotificationsByUser(user.id);
  const activityLogs = await db.listActivityByUser(user.id);

  return (
    <DashboardClient
      user={user}
      initialMeetings={meetings}
      initialRecordings={recordings}
      initialSummaries={summaries}
      initialNotifications={notifications}
      initialActivity={activityLogs}
    />
  );
}
