import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MeetAtRoomClient } from "@/components/meeting/room-client";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, getPersonalRoomCode } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";

type RoomPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    mode?: string;
    role?: string;
    passcode?: string;
    pwd?: string;
  }>;
};

export async function generateMetadata({
  params,
}: RoomPageProps): Promise<Metadata> {
  const { slug } = await params;
  const clean = sanitizeRoomCode(slug) || "studio";
  const meeting = await db.findMeetingByRoomCode(clean);
  return {
    title: meeting?.title || `Room ${clean}`,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function RoomPage({
  params,
  searchParams,
}: RoomPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const room = sanitizeRoomCode(slug) || "studio-room";
  const currentUser = await getCurrentUserRecord();
  let meeting = await db.findMeetingByRoomCode(room);

  // Auto-provision the signed-in user's Personal Meeting Room on first visit.
  if (
    !meeting &&
    currentUser &&
    room === getPersonalRoomCode(currentUser.id)
  ) {
    meeting = await db.ensurePersonalMeeting(currentUser);
  }

  // Keep public URLs clean — never expose ?role=host in the address bar for scheduled rooms.
  if (meeting && query.role !== undefined) {
    const cleanTarget =
      meeting.mode === "webinar" ? `/room/${room}?mode=webinar` : `/room/${room}`;
    redirect(cleanTarget);
  }

  let effectiveMode: "meeting" | "webinar" =
    query.mode === "webinar" ? "webinar" : "meeting";
  let effectiveRole: "host" | "cohost" | "participant" = "participant";

  if (meeting) {
    effectiveMode = meeting.mode;
    const isHost = Boolean(currentUser && currentUser.id === meeting.hostId);
    const isCoHost = Boolean(
      currentUser &&
        (meeting.coHostEmails ?? []).some(
          (c) => c.toLowerCase() === currentUser.email.toLowerCase()
        )
    );
    effectiveRole = isHost ? "host" : isCoHost ? "cohost" : "participant";
  }

  const initialPasscode = (query.passcode || query.pwd || "").trim();

  return (
    <MeetAtRoomClient
      room={room}
      initialMode={effectiveMode}
      initialRole={effectiveRole === "cohost" ? "host" : effectiveRole}
      meetingTitle={meeting?.title ?? null}
      hasPasscode={Boolean(meeting?.passcodeHash)}
      isEnded={Boolean(meeting?.endedAt)}
      isScheduledMeeting={Boolean(meeting)}
      initialPasscode={initialPasscode}
      initialAvatarUrl={currentUser?.avatarUrl ?? null}
    />
  );
}
