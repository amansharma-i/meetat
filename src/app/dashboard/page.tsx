import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { db, serializeMeetingForUser } from "@/lib/store";
import { loadUserRecordings } from "@/lib/recordings";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata = {
  title: "Workspace Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/dashboard");
  }

  const [rawMeetings, recordings, summaries, notifications, activityLogs] =
    await Promise.all([
      db.listMeetingsByHostOrCoHost(user.id, user.email),
      loadUserRecordings(user, { reconcileEgress: true, includeBucket: true }),
      db.listSummariesByHost(user.id),
      db.listNotificationsByUser(user.id),
      db.listActivityByUser(user.id),
    ]);

  const meetings = rawMeetings.map((m) => serializeMeetingForUser(m, user.id));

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
