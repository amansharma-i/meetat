import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { db, serializeMeetingForUser } from "@/lib/store";
import { createPresignedDownloadUrl } from "@/lib/livekit-admin";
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

  const [rawMeetings, rawRecordings, summaries, notifications, activityLogs] =
    await Promise.all([
      db.listMeetingsByHostOrCoHost(user.id, user.email),
      db.listRecordingsByHost(user.id),
      db.listSummariesByHost(user.id),
      db.listNotificationsByUser(user.id),
      db.listActivityByUser(user.id),
    ]);

  const meetings = rawMeetings.map((m) => serializeMeetingForUser(m, user.id));
  const recordings = rawRecordings.map((r) => {
    let downloadUrl: string | null = null;
    if (r.status === "ready") {
      if (r.storageKey) {
        downloadUrl = createPresignedDownloadUrl(r.storageKey, 3600);
      }
      if (!downloadUrl && r.url && /^https:\/\//i.test(r.url)) {
        downloadUrl = r.url;
      }
    }
    return { ...r, downloadUrl };
  });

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
