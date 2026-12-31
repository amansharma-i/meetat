import { NextRequest, NextResponse } from "next/server";
import { TrackSource, TrackType } from "livekit-server-sdk";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db, serializeMeetingForUser, type MeetingRecord } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { sendMeetingInviteEmail } from "@/lib/auth/email";
import { guardApiRequest } from "@/lib/security/guard";
import { checkRateLimit } from "@/lib/security/defense";
import { getRoomServiceClient } from "@/lib/livekit-admin";

export const runtime = "nodejs";

const VALID_ACTIONS = new Set([
  "mute_all",
  "mute_one",
  "kick",
  "ban",
  "unban",
  "promote",
  "demote",
  "toggle_lock",
  "toggle_lobby",
  "toggle_screen_lock",
  "add_cohost",
  "remove_cohost",
  "transfer_host",
  "end_meeting",
]);

type HostActionBody = {
  action?: string;
  identity?: string;
  email?: string;
  name?: string;
};

type ParticipantMeta = {
  role?: string;
  userId?: string;
  email?: string;
};

function parseParticipantMeta(metadata?: string): ParticipantMeta {
  if (!metadata) return {};
  try {
    const parsed = JSON.parse(metadata) as ParticipantMeta;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function moderatorLevel(
  metadata: string | undefined,
  meeting: MeetingRecord
): "host" | "cohost" | null {
  const meta = parseParticipantMeta(metadata);
  if (meta.role === "host" || (meta.userId && meta.userId === meeting.hostId)) {
    return "host";
  }
  if (
    meta.role === "cohost" ||
    (meta.email &&
      (meeting.coHostEmails ?? []).some(
        (e) => e.toLowerCase() === meta.email!.toLowerCase()
      ))
  ) {
    return "cohost";
  }
  return null;
}

async function syncParticipantRoleInLiveKit(
  roomCode: string,
  participantIdentity: string,
  currentMetadata: string | undefined,
  nextRole: "host" | "cohost" | "participant",
  mode: "meeting" | "webinar"
) {
  const svc = getRoomServiceClient();
  if (!svc) return;
  try {
    const meta = parseParticipantMeta(currentMetadata);
    const updatedMeta = JSON.stringify({ ...meta, role: nextRole });
    const isMod = nextRole === "host" || nextRole === "cohost";
    await svc.updateParticipant(roomCode, participantIdentity, updatedMeta, {
      canPublish: mode === "meeting" || isMod,
      canSubscribe: true,
      canPublishData: true,
    });
  } catch {
    // Non-fatal: participant may have already disconnected.
  }
}

async function syncCoHostRoleByEmail(
  roomCode: string,
  email: string,
  nextRole: "cohost" | "participant",
  mode: "meeting" | "webinar"
) {
  const svc = getRoomServiceClient();
  if (!svc) return;
  try {
    const list = await svc.listParticipants(roomCode);
    const match = list.find(
      (p) => parseParticipantMeta(p.metadata).email?.toLowerCase() === email.toLowerCase()
    );
    if (match) {
      await syncParticipantRoleInLiveKit(
        roomCode,
        match.identity,
        match.metadata,
        nextRole,
        mode
      );
    }
  } catch {
    // Room may not have active LiveKit peers yet.
  }
}

function isAudioTrack(track: { source: TrackSource; type: TrackType }): boolean {
  return track.source === TrackSource.MICROPHONE || track.type === TrackType.AUDIO;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "host-control",
    maxRequests: 60,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  const user = await getCurrentUserRecord();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { roomCode } = await context.params;
  const clean = sanitizeRoomCode(roomCode);
  const meeting = await db.findMeetingByRoomCode(clean);
  if (!meeting) {
    return NextResponse.json({ error: "Meeting not found." }, { status: 404 });
  }

  const isHost = meeting.hostId === user.id;
  const isCoHost = (meeting.coHostEmails ?? []).some(
    (c) => c.toLowerCase() === user.email.toLowerCase()
  );

  if (!isHost && !isCoHost) {
    return NextResponse.json(
      { error: "Only the host or co-host can perform this action." },
      { status: 403 }
    );
  }

  let body: HostActionBody;
  try {
    body = JSON.parse(rawText) as HostActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!body.action || !VALID_ACTIONS.has(body.action)) {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  if (body.action === "toggle_lock") {
    const updated = await db.updateMeeting(clean, { locked: !meeting.locked });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: updated?.locked ? "Room locked" : "Room unlocked",
      detail: `${updated?.locked ? "Locked" : "Unlocked"} room ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  if (body.action === "toggle_lobby") {
    const updated = await db.updateMeeting(clean, { waitingRoom: !meeting.waitingRoom });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: "Waiting room toggled",
      detail: `${updated?.waitingRoom ? "Enabled" : "Disabled"} waiting room for ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  if (body.action === "toggle_screen_lock") {
    const updated = await db.updateMeeting(clean, {
      screenShareLocked: !meeting.screenShareLocked,
    });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: "Screen-share lock toggled",
      detail: `${updated?.screenShareLocked ? "Locked" : "Unlocked"} screen sharing in ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  if (body.action === "add_cohost") {
    if (!isHost) {
      return NextResponse.json(
        { error: "Only the primary host can add co-hosts." },
        { status: 403 }
      );
    }
    const email = (body.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid co-host email." }, { status: 400 });
    }
    const list = Array.from(new Set([...(meeting.coHostEmails ?? []), email])).slice(0, 50);
    const updated = await db.updateMeeting(clean, { coHostEmails: list });

    await db.logActivity({
      userId: user.id,
      category: "cohost",
      action: "Co-host added",
      detail: `Added ${email} as co-host on ${clean}`,
      roomCode: clean,
    });

    const target = await db.findUserByEmail(email);
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
      /\/+$/,
      ""
    );
    const joinUrl = `${siteUrl}/room/${clean}${
      meeting.mode === "webinar" ? "?mode=webinar" : ""
    }`;

    if (target) {
      await db.createNotification({
        userId: target.id,
        type: "cohost",
        title: `You are now a co-host`,
        message: `${user.name} added you as co-host for "${meeting.title}".`,
        href: joinUrl,
      });
    }

    await syncCoHostRoleByEmail(clean, email, "cohost", meeting.mode);

    if (checkRateLimit(email, "meeting-invite-email", 5, 10 * 60 * 1000).allowed) {
      sendMeetingInviteEmail({
        to: email,
        title: meeting.title,
        roomCode: clean,
        joinUrl,
        hostName: user.name,
        role: "co-host",
        scheduledAt: meeting.scheduledAt,
        hasPasscode: Boolean(meeting.passcodeHash),
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  if (body.action === "remove_cohost") {
    if (!isHost) {
      return NextResponse.json(
        { error: "Only the primary host can remove co-hosts." },
        { status: 403 }
      );
    }
    const email = (body.email ?? "").trim().toLowerCase();
    const list = (meeting.coHostEmails ?? []).filter((e) => e.toLowerCase() !== email);
    const updated = await db.updateMeeting(clean, { coHostEmails: list });
    await syncCoHostRoleByEmail(clean, email, "participant", meeting.mode);
    await db.logActivity({
      userId: user.id,
      category: "cohost",
      action: "Co-host removed",
      detail: `Removed ${email} from co-hosts on ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  if (body.action === "unban") {
    if (!isHost) {
      return NextResponse.json(
        { error: "Only the primary host can unban participants." },
        { status: 403 }
      );
    }
    const targetName = (body.name ?? "").trim().toLowerCase();
    const targetEmail = (body.email ?? "").trim().toLowerCase();
    if (!targetName && !targetEmail) {
      return NextResponse.json(
        { error: "Provide the name or email of the participant to unban." },
        { status: 400 }
      );
    }
    const nextBanned = (meeting.bannedEntries ?? []).filter((b) => {
      const bEmail = b.email?.trim().toLowerCase();
      const bName = (b.name ?? "").trim().toLowerCase();
      if (targetEmail && bEmail === targetEmail) return false;
      if (targetName && bName === targetName) return false;
      return true;
    });
    const updated = await db.updateMeeting(clean, { bannedEntries: nextBanned });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: "Participant unbanned",
      detail: `Unbanned ${body.email || body.name || "participant"} from ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({
      ok: true,
      meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
    });
  }

  const svc = getRoomServiceClient();
  if (!svc) {
    return NextResponse.json(
      { error: "LiveKit is not configured yet." },
      { status: 503 }
    );
  }

  try {
    if (body.action === "mute_all") {
      const participants = await svc.listParticipants(clean);
      await Promise.all(
        participants
          .filter((p) => moderatorLevel(p.metadata, meeting) === null)
          .flatMap((p) =>
            p.tracks
              .filter((t) => isAudioTrack(t) && !t.muted)
              .map((t) => svc.mutePublishedTrack(clean, p.identity, t.sid, true))
          )
      );
      await db.logActivity({
        userId: user.id,
        category: "meeting",
        action: "Muted all participants",
        detail: `Muted microphones in room ${clean}`,
        roomCode: clean,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "transfer_host") {
      if (!isHost) {
        return NextResponse.json(
          { error: "Only the primary host can transfer host controls." },
          { status: 403 }
        );
      }
      if (!body.identity) {
        return NextResponse.json(
          { error: "Choose a participant to transfer host controls to." },
          { status: 400 }
        );
      }
      const list = await svc.listParticipants(clean);
      const found = list.find((p) => p.identity === body.identity);
      if (!found) {
        return NextResponse.json(
          { error: "That participant is no longer in the room." },
          { status: 400 }
        );
      }
      if (moderatorLevel(found.metadata, meeting) === "host") {
        return NextResponse.json(
          { error: "You cannot transfer host controls to yourself." },
          { status: 400 }
        );
      }
      const targetName = found.name || (body.name ?? "").trim() || found.identity;
      const meta = parseParticipantMeta(found.metadata);

      let targetUser = meta.userId
        ? await db.findUserById(meta.userId)
        : undefined;
      if (!targetUser && meta.email) {
        targetUser = await db.findUserByEmail(meta.email);
      }
      if (!targetUser) {
        return NextResponse.json(
          {
            error:
              "Host controls can only be transferred to a participant signed in with a registered MeetAt account.",
          },
          { status: 400 }
        );
      }

      const nextCoHosts = (meeting.coHostEmails ?? []).filter(
        (e) => e.toLowerCase() !== targetUser.email.toLowerCase()
      );
      const updated = await db.updateMeeting(clean, {
        hostId: targetUser.id,
        coHostEmails: nextCoHosts,
      });

      // Immediately update live LiveKit metadata so peers honor the new host's
      // moderator DataChannel controls without requiring a reconnect.
      await syncParticipantRoleInLiveKit(
        clean,
        found.identity,
        found.metadata,
        "host",
        meeting.mode
      );
      const prevHostPeer = list.find(
        (p) => parseParticipantMeta(p.metadata).userId === user.id
      );
      if (prevHostPeer) {
        await syncParticipantRoleInLiveKit(
          clean,
          prevHostPeer.identity,
          prevHostPeer.metadata,
          "participant",
          meeting.mode
        );
      }

      await db.logActivity({
        userId: user.id,
        category: "cohost",
        action: "Host transferred",
        detail: `Transferred host controls for "${meeting.title}" (${clean}) to ${targetName}`,
        roomCode: clean,
      });

      return NextResponse.json({
        ok: true,
        persisted: true,
        meeting: updated ? serializeMeetingForUser(updated, targetUser.id) : null,
        targetName,
      });
    }

    if (body.action === "end_meeting") {
      if (!isHost) {
        return NextResponse.json(
          { error: "Only the primary host can end the meeting for everyone." },
          { status: 403 }
        );
      }
      await db.updateMeeting(clean, { endedAt: new Date().toISOString() });
      await db.deleteWaitingEntries(clean);
      await svc.deleteRoom(clean).catch(() => {});
      await db.logActivity({
        userId: user.id,
        category: "meeting",
        action: "Ended meeting",
        detail: `Closed room ${clean} for all participants`,
        roomCode: clean,
      });
      return NextResponse.json({ ok: true });
    }

    if (!body.identity) {
      return NextResponse.json(
        { error: "Participant identity required." },
        { status: 400 }
      );
    }
    const targetIdentity = body.identity;
    const participants = await svc.listParticipants(clean);
    const target = participants.find((p) => p.identity === targetIdentity);

    if (body.action === "promote" || body.action === "demote") {
      if (!target) {
        return NextResponse.json({ error: "Participant not found." }, { status: 404 });
      }
      if (moderatorLevel(target.metadata, meeting) !== null) {
        return NextResponse.json(
          { error: "Host and co-host permissions cannot be changed here." },
          { status: 400 }
        );
      }
      await svc.updateParticipant(clean, targetIdentity, undefined, {
        canPublish: body.action === "promote",
        canSubscribe: true,
        canPublishData: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (!target) {
      return NextResponse.json({ error: "Participant not found." }, { status: 404 });
    }
    const targetLevel = moderatorLevel(target.metadata, meeting);

    if (body.action === "mute_one") {
      if (targetLevel === "host") {
        return NextResponse.json(
          { error: "The host cannot be muted from host controls." },
          { status: 400 }
        );
      }
      if (targetLevel === "cohost" && !isHost) {
        return NextResponse.json(
          { error: "Co-hosts cannot act on another co-host." },
          { status: 403 }
        );
      }
      await Promise.all(
        target.tracks
          .filter((t) => isAudioTrack(t) && !t.muted)
          .map((t) => svc.mutePublishedTrack(clean, target.identity, t.sid, true))
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "kick") {
      if (targetLevel === "host") {
        return NextResponse.json(
          { error: "The host cannot be removed from the meeting." },
          { status: 400 }
        );
      }
      if (targetLevel === "cohost" && !isHost) {
        return NextResponse.json(
          { error: "Co-hosts cannot remove another co-host." },
          { status: 403 }
        );
      }
      await svc.removeParticipant(clean, targetIdentity);
      await db.logActivity({
        userId: user.id,
        category: "security",
        action: "Participant removed",
        detail: `Removed ${targetIdentity} from ${clean}`,
        roomCode: clean,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "ban") {
      if (!isHost) {
        return NextResponse.json(
          { error: "Only the primary host can ban participants." },
          { status: 403 }
        );
      }
      if (targetLevel === "host") {
        return NextResponse.json(
          { error: "The host cannot be banned from their own meeting." },
          { status: 400 }
        );
      }
      const meta = parseParticipantMeta(target.metadata);
      const targetName = target.name || (body.name ?? "").trim() || targetIdentity;
      const targetEmail = meta.email?.trim().toLowerCase() || undefined;

      const existing = meeting.bannedEntries ?? [];
      const nextBanned = existing.filter((b) => {
        const bEmail = b.email?.trim().toLowerCase();
        const bName = (b.name ?? "").trim().toLowerCase();
        if (targetEmail && bEmail === targetEmail) return false;
        if (bName === targetName.toLowerCase() && (!bEmail || !targetEmail)) return false;
        return true;
      });

      const updated = await db.updateMeeting(clean, {
        bannedEntries: [
          ...nextBanned,
          {
            identity: targetIdentity,
            email: targetEmail,
            name: targetName,
            bannedAt: new Date().toISOString(),
          },
        ],
      });
      await svc.removeParticipant(clean, targetIdentity).catch(() => {});
      await db.logActivity({
        userId: user.id,
        category: "security",
        action: "Participant banned",
        detail: `Banned ${targetName}${targetEmail ? ` (${targetEmail})` : ""} from ${clean}`,
        roomCode: clean,
      });
      return NextResponse.json({
        ok: true,
        meeting: updated ? serializeMeetingForUser(updated, user.id) : null,
      });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    console.error("Host control error:", err);
    return NextResponse.json(
      { error: "Could not apply host control action." },
      { status: 500 }
    );
  }
}
