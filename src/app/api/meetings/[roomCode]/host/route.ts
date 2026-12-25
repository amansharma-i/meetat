import { NextRequest, NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { sendMeetingInviteEmail } from "@/lib/auth/email";
import { guardApiRequest } from "@/lib/security/guard";

export const runtime = "nodejs";

function getRoomService(): RoomServiceClient | null {
  const url = (process.env.LIVEKIT_URL ?? "").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim().replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim().replace(/^['"]|['"]$/g, "");
  if (!url || !apiKey || !apiSecret) return null;
  const httpUrl = url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
  return new RoomServiceClient(httpUrl, apiKey, apiSecret);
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

  const isHost = meeting ? meeting.hostId === user.id : true;
  const isCoHost = meeting
    ? (meeting.coHostEmails ?? []).some(
        (c) => c.toLowerCase() === user.email.toLowerCase()
      )
    : false;

  if (meeting && !isHost && !isCoHost) {
    return NextResponse.json(
      { error: "Only the host or co-host can perform this action." },
      { status: 403 }
    );
  }

  const body = JSON.parse(rawText) as {
    action?:
      | "mute_all"
      | "mute_one"
      | "kick"
      | "ban"
      | "unban"
      | "promote"
      | "demote"
      | "toggle_lock"
      | "toggle_lobby"
      | "toggle_screen_lock"
      | "add_cohost"
      | "remove_cohost"
      | "transfer_host"
      | "end_meeting";
    identity?: string;
    email?: string;
    name?: string;
  };

  if (body.action === "toggle_lock" && meeting) {
    const updated = await db.updateMeeting(clean, { locked: !meeting.locked });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: updated?.locked ? "Room locked" : "Room unlocked",
      detail: `${updated?.locked ? "Locked" : "Unlocked"} room ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "toggle_lobby" && meeting) {
    const updated = await db.updateMeeting(clean, { waitingRoom: !meeting.waitingRoom });
    await db.logActivity({
      userId: user.id,
      category: "security",
      action: "Waiting room toggled",
      detail: `${updated?.waitingRoom ? "Enabled" : "Disabled"} waiting room for ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "toggle_screen_lock" && meeting) {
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
    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "add_cohost") {
    if (!meeting || !isHost) {
      return NextResponse.json(
        { error: "Only the primary host can add co-hosts." },
        { status: 403 }
      );
    }
    const email = (body.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Enter a valid co-host email." }, { status: 400 });
    }
    const list = Array.from(new Set([...(meeting.coHostEmails ?? []), email]));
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

    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "remove_cohost") {
    if (!meeting || !isHost) {
      return NextResponse.json(
        { error: "Only the primary host can remove co-hosts." },
        { status: 403 }
      );
    }
    const email = (body.email ?? "").trim().toLowerCase();
    const list = (meeting.coHostEmails ?? []).filter((e) => e.toLowerCase() !== email);
    const updated = await db.updateMeeting(clean, { coHostEmails: list });
    await db.logActivity({
      userId: user.id,
      category: "cohost",
      action: "Co-host removed",
      detail: `Removed ${email} from co-hosts on ${clean}`,
      roomCode: clean,
    });
    return NextResponse.json({ ok: true, meeting: updated });
  }

  if (body.action === "unban") {
    if (!meeting || !isHost) {
      return NextResponse.json(
        { error: "Only the primary host can unban participants." },
        { status: 403 }
      );
    }
    const targetName = (body.name ?? "").trim().toLowerCase();
    const targetEmail = (body.email ?? "").trim().toLowerCase();
    const nextBanned = (meeting.bannedEntries ?? []).filter((b) => {
      if (targetEmail && b.email?.toLowerCase() === targetEmail) return false;
      if (targetName && b.name.toLowerCase() === targetName) return false;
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
    return NextResponse.json({ ok: true, meeting: updated });
  }

  const svc = getRoomService();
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
        participants.flatMap((p) =>
          p.tracks
            .filter((t) => (t.source === 1 || t.type === 0) && !t.muted)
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
      if (!meeting || !isHost) {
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
      let targetName = (body.name ?? "").trim() || body.identity;
      let targetEmail = (body.email ?? "").trim().toLowerCase() || undefined;
      let targetUserId: string | undefined;
      try {
        const list = await svc.listParticipants(clean);
        const found = list.find((p) => p.identity === body.identity);
        if (found) {
          targetName = found.name || targetName;
          if (found.metadata) {
            const meta = JSON.parse(found.metadata) as {
              userId?: string;
              email?: string;
            };
            if (meta.userId) targetUserId = meta.userId;
            if (meta.email) targetEmail = meta.email.toLowerCase();
          }
        }
      } catch {
        // Proceed with provided details if listing participants fails.
      }

      let targetUser = targetUserId
        ? await db.findUserById(targetUserId)
        : undefined;
      if (!targetUser && targetEmail) {
        targetUser = await db.findUserByEmail(targetEmail);
      }

      await db.logActivity({
        userId: user.id,
        category: "cohost",
        action: "Host transferred",
        detail: `Transferred host controls for "${meeting.title}" (${clean}) to ${targetName}`,
        roomCode: clean,
      });

      if (!targetUser) {
        // Guest participants don't have an account to persist hostId to.
        // The in-room transfer still takes effect immediately via data broadcast.
        return NextResponse.json({ ok: true, persisted: false, targetName });
      }

      const nextCoHosts = (meeting.coHostEmails ?? []).filter(
        (e) => e.toLowerCase() !== targetUser.email.toLowerCase()
      );
      const updated = await db.updateMeeting(clean, {
        hostId: targetUser.id,
        coHostEmails: nextCoHosts,
      });

      return NextResponse.json({
        ok: true,
        persisted: true,
        meeting: updated,
        targetName,
      });
    }

    if (body.action === "end_meeting") {
      if (meeting && !isHost) {
        return NextResponse.json(
          { error: "Only the primary host can end the meeting for everyone." },
          { status: 403 }
        );
      }
      if (meeting) {
        await db.updateMeeting(clean, { endedAt: new Date().toISOString() });
      }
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

    if (body.action === "ban") {
      if (meeting && !isHost) {
        return NextResponse.json(
          { error: "Only the primary host can ban participants." },
          { status: 403 }
        );
      }
      let targetName = (body.name ?? "").trim() || body.identity;
      let targetEmail = (body.email ?? "").trim().toLowerCase() || undefined;
      try {
        const list = await svc.listParticipants(clean);
        const found = list.find((p) => p.identity === body.identity);
        if (found) {
          targetName = found.name || targetName;
          if (found.metadata) {
            const meta = JSON.parse(found.metadata) as { email?: string };
            if (meta.email) targetEmail = meta.email.toLowerCase();
          }
        }
      } catch {
        // Proceed with provided metadata even if list fails.
      }
      if (meeting) {
        const existing = meeting.bannedEntries ?? [];
        const updated = await db.updateMeeting(clean, {
          bannedEntries: [
            ...existing,
            {
              identity: body.identity,
              email: targetEmail,
              name: targetName,
              bannedAt: new Date().toISOString(),
            },
          ],
        });
        await svc.removeParticipant(clean, body.identity).catch(() => {});
        await db.logActivity({
          userId: user.id,
          category: "security",
          action: "Participant banned",
          detail: `Banned ${targetName}${targetEmail ? ` (${targetEmail})` : ""} from ${clean}`,
          roomCode: clean,
        });
        return NextResponse.json({ ok: true, meeting: updated });
      }
      await svc.removeParticipant(clean, body.identity).catch(() => {});
      return NextResponse.json({ ok: true });
    }

    if (body.action === "mute_one") {
      const participants = await svc.listParticipants(clean);
      const target = participants.find((p) => p.identity === body.identity);
      if (target) {
        await Promise.all(
          target.tracks
            .filter((t) => (t.source === 1 || t.type === 0) && !t.muted)
            .map((t) => svc.mutePublishedTrack(clean, target.identity, t.sid, true))
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (body.action === "kick") {
      await svc.removeParticipant(clean, body.identity);
      await db.logActivity({
        userId: user.id,
        category: "security",
        action: "Participant removed",
        detail: `Removed ${body.identity} from ${clean}`,
        roomCode: clean,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "promote") {
      await svc.updateParticipant(clean, body.identity, undefined, {
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "demote") {
      await svc.updateParticipant(clean, body.identity, undefined, {
        canPublish: false,
        canSubscribe: true,
        canPublishData: true,
      });
      return NextResponse.json({ ok: true });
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
