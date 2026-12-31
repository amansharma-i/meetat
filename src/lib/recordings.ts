import { db, type RecordingRecord } from "@/lib/store";
import {
  createPresignedDownloadUrl,
  getEgressClient,
  listBucketObjects,
  mapEgressInfoToPatch,
  parseRoomCodeFromStorageKey,
} from "@/lib/livekit-admin";

export type EnrichedRecordingRecord = RecordingRecord & {
  downloadUrl: string | null;
  syncedFromBucket?: boolean;
};

type UserLike = {
  id: string;
  email: string;
  role?: "user" | "admin";
};

function matchesExistingRecording(
  storageKey: string,
  recordings: RecordingRecord[]
): boolean {
  const normalizedKey = storageKey.replace(/^\/+/, "");
  return recordings.some((r) => {
    if (r.storageKey && r.storageKey.replace(/^\/+/, "") === normalizedKey) {
      return true;
    }
    if (r.url && r.url.includes(normalizedKey)) {
      return true;
    }
    return false;
  });
}

export async function loadUserRecordings(
  user: UserLike,
  options: { reconcileEgress?: boolean; includeBucket?: boolean } = {}
): Promise<EnrichedRecordingRecord[]> {
  const { reconcileEgress = true, includeBucket = true } = options;

  const userMeetings = await db.listMeetingsByHostOrCoHost(user.id, user.email);
  const ownedRoomCodes = userMeetings.map((m) => m.roomCode.toLowerCase());
  const ownedRoomSet = new Set(ownedRoomCodes);
  const titleByRoom = new Map(
    userMeetings.map((m) => [m.roomCode.toLowerCase(), m.title])
  );

  let recordings = await db.listRecordingsForUser(user.id, ownedRoomCodes);

  // Reconcile up to 5 active recordings directly with LiveKit Egress so status
  // still updates cleanly when webhooks aren't reachable (e.g. local/staging).
  if (reconcileEgress) {
    const active = recordings
      .filter((r) => r.status === "recording" && r.egressId)
      .slice(0, 5);
    if (active.length > 0) {
      const egress = getEgressClient();
      if (egress) {
        await Promise.all(
          active.map(async (rec) => {
            try {
              const list = await egress.listEgress({
                egressId: rec.egressId!,
              });
              const info = list[0];
              if (!info) return;
              const patch = mapEgressInfoToPatch(info);
              if (
                patch.status !== rec.status ||
                patch.url ||
                patch.storageKey
              ) {
                await db.updateRecordingByEgressId(rec.egressId!, patch);
              }
            } catch {
              // Keep existing status if LiveKit cannot be reached right now.
            }
          })
        );
        recordings = await db.listRecordingsForUser(user.id, ownedRoomCodes);
      }
    }
  }

  // Enrich DB recordings with fresh signed Backblaze B2 download URLs.
  const enriched: EnrichedRecordingRecord[] = recordings.map((r) => {
    let downloadUrl: string | null = null;
    if (r.status === "ready") {
      if (r.storageKey) {
        downloadUrl = createPresignedDownloadUrl(r.storageKey, 3600);
      }
      if (!downloadUrl && r.url && /^https:\/\//i.test(r.url)) {
        downloadUrl = r.url;
      }
    }
    return {
      ...r,
      downloadUrl,
    };
  });

  // Discover finalized video files directly from Backblaze B2 for rooms the
  // user hosts/co-hosts (and orphaned pre-migration files for admins only).
  if (includeBucket) {
    const bucketObjects = await listBucketObjects("recordings/");
    const unmatched = bucketObjects.filter(
      (obj) => !matchesExistingRecording(obj.storageKey, recordings)
    );
    if (unmatched.length > 0) {
      const parsed = unmatched.map((obj) => ({
        obj,
        ...parseRoomCodeFromStorageKey(obj.storageKey),
      }));
      const unknownCodes = Array.from(
        new Set(
          parsed
            .map((p) => p.roomCode)
            .filter((code) => !ownedRoomSet.has(code))
        )
      );
      const existingOtherRooms =
        user.role === "admin"
          ? await db.findExistingMeetingRoomCodes(unknownCodes)
          : new Set<string>();

      for (const item of parsed) {
        const isOwnedRoom = ownedRoomSet.has(item.roomCode);
        const isOrphanForAdmin =
          user.role === "admin" && !existingOtherRooms.has(item.roomCode);
        if (!isOwnedRoom && !isOrphanForAdmin) continue;

        const meetingTitle = titleByRoom.get(item.roomCode);
        enriched.push({
          id: `b2:${item.obj.storageKey}`,
          roomCode: item.roomCode,
          hostId: user.id,
          title: meetingTitle
            ? `Recording · ${meetingTitle}`
            : `Recording · ${item.roomCode}`,
          egressId: null,
          url: null,
          storageKey: item.obj.storageKey,
          storage: "b2",
          sizeBytes: item.obj.sizeBytes || null,
          durationSeconds: null,
          error: null,
          status: "ready",
          createdAt: item.createdAtIso || item.obj.lastModified,
          downloadUrl: createPresignedDownloadUrl(item.obj.storageKey, 3600),
          syncedFromBucket: true,
        });
      }
    }
  }

  enriched.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return enriched;
}
