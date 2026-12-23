import type { Metadata } from "next";
import { MeetAtRoomClient } from "@/components/meeting/room-client";
import { sanitizeRoomCode } from "@/lib/utils";

type RoomPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string; role?: string }>;
};

export async function generateMetadata({
  params,
}: RoomPageProps): Promise<Metadata> {
  const { slug } = await params;
  const clean = sanitizeRoomCode(slug) || "studio";
  return {
    title: `Room ${clean}`,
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
  const mode = query.mode === "webinar" ? "webinar" : "meeting";
  const role = query.role === "host" ? "host" : "participant";

  return <MeetAtRoomClient room={room} initialMode={mode} initialRole={role} />;
}
