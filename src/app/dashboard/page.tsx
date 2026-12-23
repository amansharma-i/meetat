import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata = {
  title: "Meetings Dashboard",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const meetings = db.listMeetingsByHost(user.id);
  const recordings = db.listRecordingsByHost(user.id);
  return (
    <DashboardClient
      user={user}
      initialMeetings={meetings}
      initialRecordings={recordings}
    />
  );
}
