"use client";

import { useEffect, useMemo, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Ban,
  Bell,
  Calendar,
  CalendarPlus,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  User,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { SoundToggle } from "@/components/sound-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserAvatar } from "@/components/user-avatar";
import { SecurityPanel } from "@/components/settings/security-client";
import { DeviceCheckStudio } from "@/components/device-check-studio";
import { CreateMeetingModal } from "@/components/meeting/create-meeting-modal";
import { studioSound } from "@/lib/sounds";
import { cn, MIN_PASSCODE_LENGTH, sanitizeRoomCode } from "@/lib/utils";
import { buildIcsInvite, downloadTextFile } from "@/lib/video-effects";
import type {
  ActivityLogRecord,
  ClientMeetingRecord,
  MeetingRecurrence,
  NotificationRecord,
  RecordingRecord,
  SummaryRecord,
} from "@/lib/store";

type ClientRecordingRecord = RecordingRecord & {
  downloadUrl?: string | null;
  syncedFromBucket?: boolean;
};

type PublicUser = {
  id: string;
  email: string;
  name: string;
  role?: string;
  avatarUrl?: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  providers: string[];
};

type DashTab =
  | "overview"
  | "meetings"
  | "devices"
  | "recordings"
  | "summaries"
  | "notifications"
  | "activity"
  | "security"
  | "profile";

const DEFAULT_TIMEZONE = "Asia/Kolkata";

function toLocalDateTimeInput(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Los_Angeles",
  "America/Chicago",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
];

export function DashboardClient({
  user,
  initialMeetings,
  initialRecordings,
  initialSummaries,
  initialNotifications,
  initialActivity,
}: {
  user: PublicUser;
  initialMeetings: ClientMeetingRecord[];
  initialRecordings: ClientRecordingRecord[];
  initialSummaries: SummaryRecord[];
  initialNotifications: NotificationRecord[];
  initialActivity: ActivityLogRecord[];
}) {
  const router = useRouter();
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<DashTab>("overview");
  const [meetings, setMeetings] = useState<ClientMeetingRecord[]>(initialMeetings);
  const [recordings, setRecordings] = useState<ClientRecordingRecord[]>(initialRecordings);
  const [refreshingRecs, setRefreshingRecs] = useState(false);
  const [summaries, setSummaries] = useState<SummaryRecord[]>(initialSummaries);
  const [notifications, setNotifications] =
    useState<NotificationRecord[]>(initialNotifications);
  const [activityLogs, setActivityLogs] =
    useState<ActivityLogRecord[]>(initialActivity);

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "meeting" | "webinar" | "upcoming">("all");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [profile, setProfile] = useState<PublicUser>(user);
  const [profileName, setProfileName] = useState(user.name);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(user.avatarUrl || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [detectedTz, setDetectedTz] = useState(DEFAULT_TIMEZONE);

  // Modals: Join Room & Advanced Schedule Room
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [joinPasscode, setJoinPasscode] = useState("");
  const [joinNeedsPasscode, setJoinNeedsPasscode] = useState(false);
  const [joinChecking, setJoinChecking] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<"meeting" | "webinar">("meeting");
  const [deleteTarget, setDeleteTarget] = useState<ClientMeetingRecord | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingRoomCode, setEditingRoomCode] = useState<string | null>(null);

  // Schedule form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [mode, setMode] = useState<"meeting" | "webinar">("meeting");
  const [scheduledAt, setScheduledAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [recurrence, setRecurrence] = useState<MeetingRecurrence>("none");
  const [passcode, setPasscode] = useState("");
  const [coHostsInput, setCoHostsInput] = useState("");
  const [inviteEmailsInput, setInviteEmailsInput] = useState("");
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [screenShareLocked, setScreenShareLocked] = useState(false);
  const [muteOnEntry, setMuteOnEntry] = useState(false);
  const [autoRecord, setAutoRecord] = useState(false);
  const [allowFileSharing, setAllowFileSharing] = useState(true);
  const [allowPolls, setAllowPolls] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Co-host & Bans dialogs per room
  const [coHostDialogRoom, setCoHostDialogRoom] = useState<ClientMeetingRecord | null>(null);
  const [coHostAddEmail, setCoHostAddEmail] = useState("");
  const [bansDialogRoom, setBansDialogRoom] = useState<ClientMeetingRecord | null>(null);

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) setDetectedTz(tz);
    } catch {
      // Fall back to default timezone.
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (joinOpen) setJoinOpen(false);
      else if (scheduleOpen) setScheduleOpen(false);
      else if (deleteTarget) setDeleteTarget(null);
      else if (coHostDialogRoom) setCoHostDialogRoom(null);
      else if (bansDialogRoom) setBansDialogRoom(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [joinOpen, scheduleOpen, deleteTarget, coHostDialogRoom, bansDialogRoom]);

  const timezoneOptions = useMemo(() => {
    return TIMEZONES.includes(detectedTz)
      ? TIMEZONES
      : [detectedTz, ...TIMEZONES];
  }, [detectedTz]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const refreshAux = async () => {
    try {
      const [nRes, aRes] = await Promise.all([
        fetch("/api/notifications"),
        fetch("/api/activity"),
      ]);
      if (nRes.ok) {
        const nd = await nRes.json().catch(() => ({}));
        if (Array.isArray(nd.notifications)) setNotifications(nd.notifications);
      }
      if (aRes.ok) {
        const ad = await aRes.json().catch(() => ({}));
        if (Array.isArray(ad.logs)) setActivityLogs(ad.logs);
      }
    } catch {
      // Auxiliary refresh failure is non-fatal; keep current data.
    }
  };

  const openNewSchedule = () => {
    setEditingRoomCode(null);
    setTitle("");
    setDescription("");
    setCustomCode("");
    setMode("meeting");
    setScheduledAt("");
    setDurationMinutes(60);
    setTimezone(detectedTz);
    setRecurrence("none");
    setPasscode("");
    setCoHostsInput("");
    setInviteEmailsInput("");
    setWaitingRoom(false);
    setScreenShareLocked(false);
    setMuteOnEntry(false);
    setAutoRecord(false);
    setAllowFileSharing(true);
    setAllowPolls(true);
    setFormError(null);
    setScheduleOpen(true);
  };

  const openEditSchedule = (m: ClientMeetingRecord) => {
    setEditingRoomCode(m.roomCode);
    setTitle(m.title);
    setDescription(m.description || "");
    setCustomCode(m.roomCode);
    setMode(m.mode);
    setScheduledAt(m.scheduledAt ? toLocalDateTimeInput(m.scheduledAt) : "");
    setDurationMinutes(m.durationMinutes ?? 60);
    setTimezone(m.timezone ?? "UTC");
    setRecurrence(m.recurrence ?? "none");
    setPasscode("");
    setCoHostsInput((m.coHostEmails ?? []).join(", "));
    setInviteEmailsInput("");
    setWaitingRoom(m.waitingRoom);
    setScreenShareLocked(Boolean(m.screenShareLocked));
    setMuteOnEntry(Boolean(m.muteOnEntry));
    setAutoRecord(Boolean(m.autoRecord));
    setAllowFileSharing(m.allowFileSharing ?? true);
    setAllowPolls(m.allowPolls ?? true);
    setFormError(null);
    setScheduleOpen(true);
  };

  const openCreateModal = (roomMode: "meeting" | "webinar") => {
    studioSound.play("click");
    setCreateMode(roomMode);
    setCreateOpen(true);
  };

  const openJoinModal = () => {
    setJoinCode("");
    setJoinPasscode("");
    setJoinNeedsPasscode(false);
    setJoinChecking(false);
    setJoinError(null);
    setJoinOpen(true);
  };

  const handleJoinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = sanitizeRoomCode(joinCode);
    if (!clean) {
      setJoinError("Enter a room code.");
      return;
    }
    setJoinError(null);

    if (!joinNeedsPasscode) {
      setJoinChecking(true);
      try {
        const res = await fetch(`/api/meetings/${encodeURIComponent(clean)}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.meeting?.hasPasscode) {
            setJoinNeedsPasscode(true);
            setJoinChecking(false);
            return;
          }
        }
      } catch {
        // If lookup fails, the pre-join lobby will prompt if needed.
      }
      setJoinChecking(false);
    } else if (!joinPasscode.trim()) {
      setJoinError("Enter the meeting passcode.");
      return;
    }

    studioSound.play("click");
    try {
      if (joinPasscode.trim()) {
        window.sessionStorage.setItem(
          `meetat:room-passcode:${clean}`,
          joinPasscode.trim()
        );
      }
    } catch {
      // Ignore storage access errors.
    }
    setJoinOpen(false);
    router.push(`/room/${clean}`);
  };

  const handleScheduleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (!editingRoomCode && !passcode.trim()) {
      setFormError("Enter a meeting passcode.");
      return;
    }
    if (passcode.trim() && passcode.trim().length < MIN_PASSCODE_LENGTH) {
      setFormError(`Passcode must be at least ${MIN_PASSCODE_LENGTH} characters.`);
      return;
    }
    setSubmitting(true);
    setFormError(null);

    try {
      const coHostEmails = coHostsInput
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const inviteEmails = inviteEmailsInput
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      if (editingRoomCode) {
        const res = await fetch(`/api/meetings/${editingRoomCode}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description: description || null,
            scheduledAt: scheduledAt || null,
            durationMinutes,
            timezone,
            recurrence,
            waitingRoom,
            screenShareLocked,
            muteOnEntry,
            autoRecord,
            allowFileSharing,
            allowPolls,
            coHostEmails,
            ...(passcode.trim() ? { passcode: passcode.trim() } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || "Could not update meeting.");
          return;
        }
        setMeetings((prev) =>
          prev.map((m) => (m.roomCode === editingRoomCode ? data.meeting : m))
        );
        showToast("Meeting updated.");
      } else {
        const res = await fetch("/api/meetings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            description,
            roomCode: customCode || undefined,
            mode,
            scheduledAt: scheduledAt || null,
            durationMinutes,
            timezone,
            recurrence,
            coHostEmails,
            inviteEmails,
            waitingRoom,
            screenShareLocked,
            muteOnEntry,
            autoRecord,
            allowFileSharing,
            allowPolls,
            passcode: passcode.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setFormError(data.error || "Could not create meeting.");
          return;
        }
        setMeetings((prev) => [data.meeting, ...prev]);
        showToast(`Room "${data.meeting.title}" scheduled.`);
      }

      studioSound.play("notification");
      setScheduleOpen(false);
      void refreshAux();
    } catch {
      setFormError("Network error while saving meeting.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyInvite = async (m: ClientMeetingRecord) => {
    const url = `${window.location.origin}/room/${m.roomCode}${
      m.mode === "webinar" ? "?mode=webinar" : ""
    }`;
    const text = [
      `MeetAt Invite: ${m.title}`,
      m.scheduledAt ? `When: ${new Date(m.scheduledAt).toLocaleString()} (${m.timezone || "UTC"})` : "Type: Instant Room",
      `Room code: ${m.roomCode}`,
      `Join: ${url}`,
      m.hasPasscode ? "Note: Passcode required (shared separately by host)." : "Passcode: None required",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      studioSound.play("click");
      setCopiedCode(m.roomCode);
      showToast("Full meeting invite copied.");
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const handleExportIcs = (m: ClientMeetingRecord) => {
    const url = `${window.location.origin}/room/${m.roomCode}${
      m.mode === "webinar" ? "?mode=webinar" : ""
    }`;
    const ics = buildIcsInvite({
      title: m.title,
      roomCode: m.roomCode,
      description: m.description,
      scheduledAt: m.scheduledAt,
      durationMinutes: m.durationMinutes,
      joinUrl: url,
    });
    downloadTextFile(`${m.roomCode}.ics`, ics, "text/calendar");
    studioSound.play("click");
    showToast("Calendar invite (.ics) downloaded.");
  };

  const toggleLock = async (m: ClientMeetingRecord) => {
    try {
      const res = await fetch(`/api/meetings/${m.roomCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locked: !m.locked }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.meeting) {
        showToast(data.error || "Could not update room lock.");
        return;
      }
      studioSound.play("click");
      setMeetings((prev) =>
        prev.map((item) => (item.id === m.id ? data.meeting : item))
      );
      void refreshAux();
    } catch {
      showToast("Network error while updating room lock.");
    }
  };

  const reopenMeeting = async (m: ClientMeetingRecord) => {
    try {
      const res = await fetch(`/api/meetings/${m.roomCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endedAt: null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.meeting) {
        showToast(data.error || "Could not reopen meeting.");
        return;
      }
      setMeetings((prev) =>
        prev.map((item) => (item.id === m.id ? data.meeting : item))
      );
      studioSound.play("notification");
      showToast("Meeting reopened and ready for participants.");
      void refreshAux();
    } catch {
      showToast("Network error while reopening meeting.");
    }
  };

  const removePasscode = async (m: ClientMeetingRecord) => {
    try {
      const res = await fetch(`/api/meetings/${m.roomCode}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.meeting) {
        showToast(data.error || "Could not remove passcode.");
        return;
      }
      setMeetings((prev) =>
        prev.map((item) => (item.id === m.id ? data.meeting : item))
      );
      showToast("Room passcode removed.");
    } catch {
      showToast("Network error while removing passcode.");
    }
  };

  const handleUnban = async (
    room: ClientMeetingRecord,
    entry: { email?: string; name: string }
  ) => {
    try {
      const res = await fetch(`/api/meetings/${room.roomCode}/host`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unban",
          email: entry.email,
          name: entry.name,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.meeting) {
        setMeetings((prev) =>
          prev.map((m) => (m.id === data.meeting.id ? data.meeting : m))
        );
        setBansDialogRoom(data.meeting);
        showToast(`${entry.name} has been unbanned.`);
        void refreshAux();
      } else {
        showToast(data.error || "Could not unban participant.");
      }
    } catch {
      showToast("Network error while unbanning participant.");
    }
  };

  const refreshRecordings = async () => {
    setRefreshingRecs(true);
    try {
      const res = await fetch("/api/recordings");
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.recordings)) {
        setRecordings(data.recordings);
        showToast("Recording statuses refreshed.");
      } else {
        showToast(data.error || "Could not refresh recordings.");
      }
    } catch {
      showToast("Network error while refreshing recordings.");
    } finally {
      setRefreshingRecs(false);
    }
  };

  const handleDeleteMeeting = async (m: ClientMeetingRecord) => {
    try {
      const res = await fetch(`/api/meetings/${m.roomCode}`, {
        method: "DELETE",
      });
      if (res.ok) {
        studioSound.play("click");
        setMeetings((prev) => prev.filter((item) => item.id !== m.id));
        setDeleteTarget(null);
        showToast("Meeting deleted.");
        void refreshAux();
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "Could not delete meeting.");
      }
    } catch {
      showToast("Network error while deleting meeting.");
    }
  };

  const handleAddCoHost = async (e: FormEvent) => {
    e.preventDefault();
    if (!coHostDialogRoom || !coHostAddEmail.trim()) return;
    try {
      const res = await fetch(`/api/meetings/${coHostDialogRoom.roomCode}/host`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_cohost", email: coHostAddEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.meeting) {
        setMeetings((prev) =>
          prev.map((m) => (m.id === data.meeting.id ? data.meeting : m))
        );
        setCoHostDialogRoom(data.meeting);
        setCoHostAddEmail("");
        studioSound.play("cohost");
        showToast("Co-host added & notified.");
        void refreshAux();
      } else {
        showToast(data.error || "Could not add co-host.");
      }
    } catch {
      showToast("Network error while adding co-host.");
    }
  };

  const handleRemoveCoHost = async (email: string) => {
    if (!coHostDialogRoom) return;
    try {
      const res = await fetch(`/api/meetings/${coHostDialogRoom.roomCode}/host`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_cohost", email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.meeting) {
        setMeetings((prev) =>
          prev.map((m) => (m.id === data.meeting.id ? data.meeting : m))
        );
        setCoHostDialogRoom(data.meeting);
        showToast("Co-host removed.");
        void refreshAux();
      } else {
        showToast(data.error || "Could not remove co-host.");
      }
    } catch {
      showToast("Network error while removing co-host.");
    }
  };

  const enableBrowserNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      showToast("Browser notifications are not supported on this device.");
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        new Notification("MeetAt notifications enabled", {
          body: "You will be notified for scheduled meetings and co-host invites.",
          icon: "/logo.png",
        });
        await fetch("/api/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "test" }),
        }).catch(() => {});
        void refreshAux();
        studioSound.play("notification");
        showToast("Browser notifications enabled.");
      } else {
        showToast("Notification permission was declined.");
      }
    } catch {
      showToast("Could not request notification permission.");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    studioSound.play("leave");
    router.push("/");
    router.refresh();
  };

  const filteredMeetings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return meetings.filter((m) => {
      if (filterMode === "meeting" && m.mode !== "meeting") return false;
      if (filterMode === "webinar" && m.mode !== "webinar") return false;
      if (
        filterMode === "upcoming" &&
        (!m.scheduledAt || new Date(m.scheduledAt).getTime() < Date.now())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.roomCode.toLowerCase().includes(q) ||
        (m.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [meetings, search, filterMode]);

  const upcomingCount = useMemo(
    () =>
      meetings.filter(
        (m) => m.scheduledAt && new Date(m.scheduledAt).getTime() >= Date.now()
      ).length,
    [meetings]
  );

  const navItems: Array<{
    id: DashTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "meetings", label: "Meetings", icon: Calendar, badge: meetings.length },
    { id: "devices", label: "Audio & Video", icon: Camera },
    { id: "recordings", label: "Recordings", icon: Video, badge: recordings.length },
    { id: "summaries", label: "AI Notes", icon: Sparkles, badge: summaries.length },
    { id: "notifications", label: "Notifications", icon: Bell, badge: unreadCount },
    { id: "activity", label: "Activity Log", icon: Activity },
    { id: "security", label: "Security & Passkeys", icon: Shield },
    { id: "profile", label: "Profile", icon: User },
  ];

  const personalRoomCode = `pmi-${user.id.slice(0, 8)}`;

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row text-studio-text">
      {/* Patternic Left Sidebar */}
      <aside className="relative z-20 flex shrink-0 flex-col border-b border-hairline bg-studio-deep/85 backdrop-blur-xl lg:sticky lg:top-0 lg:h-dvh lg:w-[308px] xl:w-[324px] lg:overflow-y-auto lg:border-b-0 lg:border-r studio-scroll">
        <div className="flex h-[74px] shrink-0 items-center justify-between px-5 border-b border-hairline">
          <Link href="/">
            <BrandMark size="lg" />
          </Link>
          <span className="rounded-[7px] bg-signal-dim px-2.5 py-1 font-mono text-[11px] font-medium uppercase text-signal">
            {user.role === "admin" ? "Admin" : "Host"}
          </span>
        </div>

        {/* Primary CTA */}
        <div className="p-5 hidden lg:flex flex-col gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openCreateModal("meeting")}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[11px] bg-studio-text text-[14.5px] font-medium text-studio-deep hover:opacity-90 cursor-pointer"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />
            Create room
          </button>
          <button
            type="button"
            onClick={openJoinModal}
            className="glass-control inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[11px] text-[14.5px] font-medium text-studio-text cursor-pointer"
          >
            <Users className="h-[18px] w-[18px] text-signal" strokeWidth={1.7} />
            Join room
          </button>
        </div>

        {/* Nav items */}
        <nav
          aria-label="Dashboard navigation"
          className="flex gap-1.5 overflow-x-auto px-3 py-2.5 lg:flex-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-4 lg:py-2"
        >
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  studioSound.play("click");
                  setTab(id);
                }}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-3 rounded-[11px] px-3.5 py-2.5 text-[14px] font-medium transition-colors cursor-pointer lg:px-4 lg:py-3 lg:text-[15px]",
                  active
                    ? "bg-studio-raised text-studio-text shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_0_0_1px_var(--line-strong)]"
                    : "text-studio-secondary hover:bg-studio-surface hover:text-studio-text"
                )}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon
                    className={cn("h-4 w-4 lg:h-[18px] lg:w-[18px]", active && "text-signal")}
                    strokeWidth={1.7}
                  />
                  <span>{label}</span>
                </span>
                {badge !== undefined && badge > 0 && (
                  <span
                    className={cn(
                      "rounded-[6px] px-2 py-0.5 font-mono text-[11px] tabular-nums lg:text-[11.5px]",
                      id === "notifications"
                        ? "bg-signal text-studio-deep font-semibold"
                        : "bg-studio-deep/75 text-studio-muted"
                    )}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
          <Link
            href="/whats-new"
            className="flex shrink-0 items-center gap-3 rounded-[11px] px-3.5 py-2.5 text-[14px] font-medium text-studio-secondary hover:bg-studio-surface hover:text-studio-text transition-colors lg:px-4 lg:py-3 lg:text-[15px]"
          >
            <Megaphone className="h-4 w-4 text-signal lg:h-[18px] lg:w-[18px]" strokeWidth={1.7} />
            <span>What&apos;s New</span>
          </Link>
        </nav>

        <div className="mt-auto hidden shrink-0 lg:block border-t border-hairline p-5 space-y-2.5">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-[10px] px-3.5 py-2.5 text-[14px] font-medium text-studio-secondary hover:bg-studio-surface hover:text-studio-text"
          >
            <Home className="h-[18px] w-[18px]" strokeWidth={1.65} />
            <span>Back to website</span>
          </Link>
          <div className="mt-2 flex items-center justify-between gap-2.5 rounded-[12px] glass-tile p-3.5">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
            >
              <UserAvatar name={profile.name} src={profile.avatarUrl} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-studio-text">
                  {profile.name}
                </p>
                <p className="truncate text-[12px] text-studio-muted">{profile.email}</p>
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="glass-control inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] text-studio-muted hover:text-danger cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-10 flex h-[68px] items-center justify-between gap-3 border-b border-hairline bg-studio-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="truncate text-[18px] font-medium tracking-[-0.02em] sm:text-[20px]">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
            <span className="hidden md:inline font-mono text-[11.5px] text-studio-muted">
              Workspace · {user.email}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCreateModal("meeting")}
              className="inline-flex lg:hidden h-9 items-center gap-1.5 rounded-[9px] bg-studio-text px-3 text-[12.5px] font-medium text-studio-deep cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
              <span>Create</span>
            </button>
            <button
              type="button"
              onClick={openJoinModal}
              className="glass-control inline-flex lg:hidden h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium text-studio-text cursor-pointer"
            >
              Join
            </button>
            <ThemeToggle />
            <SoundToggle compact />
            <button
              type="button"
              onClick={() => setTab("notifications")}
              aria-label="Open notifications"
              className="glass-control relative inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-studio-secondary hover:text-studio-text cursor-pointer"
            >
              <Bell className="h-4 w-4" strokeWidth={1.65} />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-signal" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("security")}
              className="glass-control hidden sm:inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium text-studio-secondary hover:text-studio-text cursor-pointer"
            >
              <Shield
                className={cn(
                  "h-3.5 w-3.5",
                  profile.twoFactorEnabled ? "text-signal" : "text-studio-muted"
                )}
                strokeWidth={1.7}
              />
              <span>{profile.twoFactorEnabled ? "2FA on" : "Security"}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 space-y-6">
          {toast && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 rounded-[11px] glass-panel-strong px-4 py-2.5 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
            >
              {toast}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === "overview" && (
            <div className="space-y-6">
              {/* Hero Command Banner */}
              <section className="relative overflow-hidden rounded-[20px] glass-panel-strong p-6 sm:p-8 lg:p-10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 studio-mesh-lines opacity-65"
                />
                <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                  <div className="max-w-[640px]">
                    <p className="font-mono text-[12px] text-signal">
                      MeetAt Command Center
                    </p>
                    <h2 className="mt-2 text-[26px] font-medium leading-[1.15] tracking-[-0.025em] sm:text-[36px]">
                      Start, join, or orchestrate a 100+ person call
                    </h2>
                    <p className="mt-2.5 text-[15px] leading-[1.6] text-studio-secondary">
                      Full HD calls, breakout rooms, live transcripts, Gemini 3.5 Flash summaries,
                      virtual backgrounds, passkeys, and co-host moderation in one studio.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => openCreateModal("meeting")}
                      className="inline-flex h-12 items-center gap-2 rounded-[11px] bg-studio-text px-5 text-[14px] font-medium text-studio-deep hover:opacity-90 cursor-pointer"
                    >
                      <Video className="h-4 w-4" strokeWidth={1.9} />
                      Create Room
                    </button>
                    <button
                      type="button"
                      onClick={openJoinModal}
                      className="glass-control inline-flex h-12 items-center gap-2 rounded-[11px] px-5 text-[14px] font-medium text-studio-text cursor-pointer"
                    >
                      <Users className="h-4 w-4 text-signal" strokeWidth={1.7} />
                      Join Room
                    </button>
                    <button
                      type="button"
                      onClick={openNewSchedule}
                      className="glass-control inline-flex h-12 items-center gap-2 rounded-[11px] px-5 text-[14px] font-medium text-studio-text cursor-pointer"
                    >
                      <CalendarPlus className="h-4 w-4 text-signal" strokeWidth={1.7} />
                      Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("devices")}
                      className="glass-control inline-flex h-12 items-center gap-2 rounded-[11px] px-5 text-[14px] font-medium text-studio-text cursor-pointer"
                    >
                      <Camera className="h-4 w-4" strokeWidth={1.7} />
                      Test Devices
                    </button>
                  </div>
                </div>
              </section>

              {/* KPI Stats Row */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Total rooms", value: meetings.length, sub: "Meetings & webinars" },
                  { label: "Upcoming scheduled", value: upcomingCount, sub: "Future calendar sessions" },
                  { label: "Cloud recordings", value: recordings.length, sub: "Saved on Backblaze B2" },
                  { label: "AI notes saved", value: summaries.length, sub: "Gemini 3.5 Flash summaries" },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-[16px] glass-tile p-5">
                    <p className="text-[12.5px] text-studio-muted">{stat.label}</p>
                    <p className="mt-2 font-mono text-[30px] font-medium tabular-nums text-studio-text">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-[12px] text-studio-secondary">{stat.sub}</p>
                  </div>
                ))}
              </div>

              {/* Quick Launch Cards + Personal Room + Recent Activity */}
              <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[16px] font-medium">Recent &amp; upcoming rooms</h3>
                    <button
                      type="button"
                      onClick={() => setTab("meetings")}
                      className="text-[13px] text-signal hover:underline cursor-pointer"
                    >
                      View all →
                    </button>
                  </div>

                  {meetings.length === 0 ? (
                    <div className="rounded-[16px] glass-tile p-10 text-center">
                      <Calendar className="mx-auto h-7 w-7 text-studio-muted" strokeWidth={1.5} />
                      <p className="mt-3 text-[15px] font-medium">No meetings created yet</p>
                      <p className="mt-1 text-[13.5px] text-studio-secondary">
                        Click Create Room to start immediately or Schedule to plan ahead.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {meetings.slice(0, 4).map((m) => (
                        <article
                          key={m.id}
                          className="rounded-[15px] glass-tile p-5 flex flex-col justify-between gap-4"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-[15px] font-medium text-studio-text truncate">
                                {m.title}
                              </h4>
                              <span className="rounded-[6px] bg-studio-deep/75 px-2 py-0.5 font-mono text-[10.5px] text-signal">
                                {m.mode}
                              </span>
                            </div>
                            <p className="mt-1 font-mono text-[12px] text-studio-muted">
                              {m.roomCode}
                            </p>
                            {m.scheduledAt && (
                              <p className="mt-1.5 text-[12.5px] text-studio-secondary inline-flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5" strokeWidth={1.6} />
                                {new Date(m.scheduledAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              href={m.mode === "webinar" ? `/room/${m.roomCode}?mode=webinar` : `/room/${m.roomCode}`}
                              className="inline-flex h-9 flex-1 items-center justify-center rounded-[8px] bg-studio-text text-[12.5px] font-medium text-studio-deep hover:opacity-90"
                            >
                              Start room
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleCopyInvite(m)}
                              className="glass-control inline-flex h-9 w-9 items-center justify-center rounded-[8px] cursor-pointer"
                              aria-label="Copy invite"
                            >
                              {copiedCode === m.roomCode ? (
                                <Check className="h-3.5 w-3.5 text-signal" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  {/* Personal Meeting Room (PMI) */}
                  <div className="rounded-[16px] glass-panel p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-mono text-[11px] text-signal">Personal Meeting Room</p>
                      <h4 className="mt-1 text-[16px] font-medium font-mono">
                        {personalRoomCode}
                      </h4>
                      <p className="mt-0.5 text-[12.5px] text-studio-muted">
                        Your always-ready room URL for quick 1:1 or team drop-ins.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              `${window.location.origin}/room/${personalRoomCode}`
                            );
                            studioSound.play("click");
                            showToast("Personal room invite link copied.");
                          } catch {
                            showToast("Could not copy link.");
                          }
                        }}
                        className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" strokeWidth={1.7} />
                        Copy PMI link
                      </button>
                      <button
                        type="button"
                        onClick={() => openCreateModal("webinar")}
                        className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] cursor-pointer"
                      >
                        <Radio className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                        New Webinar (100+)
                      </button>
                      <Link
                        href={`/room/${personalRoomCode}`}
                        className="inline-flex h-9 items-center justify-center rounded-[9px] bg-studio-text px-4 text-[12.5px] font-medium text-studio-deep"
                      >
                        Enter PMI
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Right rail: Recent Activity */}
                <div className="rounded-[16px] glass-panel p-5 flex flex-col">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[15.5px] font-medium">Recent activity</h3>
                    <button
                      type="button"
                      onClick={() => setTab("activity")}
                      className="text-[12px] text-signal hover:underline cursor-pointer"
                    >
                      All logs
                    </button>
                  </div>
                  <div className="mt-4 space-y-3 flex-1">
                    {activityLogs.length === 0 ? (
                      <p className="text-[13px] text-studio-muted">
                        Activity events (meetings, co-hosts, passkeys, summaries) appear here.
                      </p>
                    ) : (
                      activityLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="rounded-[10px] bg-studio-deep/55 px-3 py-2.5 text-[12.5px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-studio-text">{log.action}</span>
                            <span className="font-mono text-[10.5px] text-studio-muted">
                              {new Date(log.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          <p className="mt-0.5 text-studio-secondary">{log.detail}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MEETINGS */}
          {tab === "meetings" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[240px]">
                  <div className="relative flex-1 max-w-[380px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-studio-muted" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search rooms by title or code..."
                      className="h-10 w-full rounded-[10px] bg-studio-surface pl-9 pr-3 text-[13.5px] text-studio-text placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
                    />
                  </div>
                  <div className="inline-flex rounded-[9px] bg-studio-deep/70 p-0.5 shadow-[inset_0_0_0_1px_var(--line-subtle)]">
                    {(["all", "upcoming", "meeting", "webinar"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFilterMode(f)}
                        className={cn(
                          "rounded-[7px] px-3 py-1.5 text-[12px] font-medium capitalize cursor-pointer",
                          filterMode === f
                            ? "bg-studio-raised text-studio-text"
                            : "text-studio-muted hover:text-studio-secondary"
                        )}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={openJoinModal}
                    className="glass-control inline-flex h-10 items-center gap-2 rounded-[9px] px-4 text-[13px] font-medium cursor-pointer"
                  >
                    Join room
                  </button>
                  <button
                    type="button"
                    onClick={openNewSchedule}
                    className="inline-flex h-10 items-center gap-2 rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep cursor-pointer"
                  >
                    <CalendarPlus className="h-4 w-4" strokeWidth={1.8} />
                    Schedule meeting
                  </button>
                </div>
              </div>

              {filteredMeetings.length === 0 ? (
                <div className="rounded-[18px] glass-tile p-12 text-center">
                  <Calendar className="mx-auto h-8 w-8 text-studio-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[16px] font-medium">No matching meetings</p>
                  <p className="mt-1 text-[13.5px] text-studio-secondary">
                    Adjust your search filter or schedule a new room.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredMeetings.map((m) => (
                    <article
                      key={m.id}
                      className="rounded-[16px] glass-tile p-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-medium text-studio-text">
                            {m.title}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-[6px] bg-studio-deep/75 px-2 py-0.5 font-mono text-[11px] text-signal">
                            {m.mode === "webinar" ? (
                              <Radio className="h-3 w-3" />
                            ) : (
                              <Users className="h-3 w-3" />
                            )}
                            {m.mode}
                          </span>
                          {m.endedAt && (
                            <span className="rounded-[6px] bg-amber/15 px-2 py-0.5 font-mono text-[11px] text-amber">
                              Ended
                            </span>
                          )}
                          {m.locked && (
                            <span className="rounded-[6px] bg-danger-soft px-2 py-0.5 font-mono text-[11px] text-danger">
                              Locked
                            </span>
                          )}
                          {m.hasPasscode && (
                            <button
                              type="button"
                              onClick={() => void removePasscode(m)}
                              title="Click to remove optional passcode"
                              className="rounded-[6px] bg-signal-dim px-2 py-0.5 font-mono text-[11px] text-signal cursor-pointer hover:opacity-80"
                            >
                              Passcode ×
                            </button>
                          )}
                          {m.hostId === user.id && m.bannedCount > 0 && (
                            <button
                              type="button"
                              onClick={() => setBansDialogRoom(m)}
                              className="inline-flex items-center gap-1 rounded-[6px] bg-danger-soft px-2 py-0.5 font-mono text-[11px] text-danger cursor-pointer hover:opacity-85"
                            >
                              <Ban className="h-3 w-3" />
                              {m.bannedCount} banned
                            </button>
                          )}
                          {m.waitingRoom && (
                            <span className="rounded-[6px] bg-studio-raised px-2 py-0.5 font-mono text-[11px] text-studio-secondary">
                              Lobby
                            </span>
                          )}
                          {m.recurrence && m.recurrence !== "none" && (
                            <span className="rounded-[6px] bg-studio-raised px-2 py-0.5 font-mono text-[11px] text-studio-secondary capitalize">
                              {m.recurrence}
                            </span>
                          )}
                        </div>
                        {m.description && (
                          <p className="text-[13px] text-studio-secondary line-clamp-1">
                            {m.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 font-mono text-[12px] text-studio-muted">
                          <span>{m.roomCode}</span>
                          {m.scheduledAt && (
                            <span>
                              {new Date(m.scheduledAt).toLocaleString()} · {m.durationMinutes ?? 60}m ({m.timezone ?? "UTC"})
                            </span>
                          )}
                          {(m.coHostEmails ?? []).length > 0 && (
                            <span className="text-studio-secondary">
                              {m.coHostEmails!.length} co-host(s)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setCoHostDialogRoom(m)}
                          className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] cursor-pointer"
                          title="Manage co-hosts"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-signal" />
                          Co-hosts
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditSchedule(m)}
                          className="glass-control inline-flex h-9 items-center rounded-[8px] px-2.5 text-[12px] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportIcs(m)}
                          className="glass-control inline-flex h-9 items-center gap-1 rounded-[8px] px-2.5 text-[12px] cursor-pointer"
                          title="Export .ics calendar file"
                        >
                          <Download className="h-3.5 w-3.5" />
                          .ics
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(m)}
                          className="glass-control inline-flex h-9 items-center gap-1 rounded-[8px] px-2.5 text-[12px] cursor-pointer"
                        >
                          {copiedCode === m.roomCode ? (
                            <Check className="h-3.5 w-3.5 text-signal" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Invite
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleLock(m)}
                          aria-label={m.locked ? "Unlock room" : "Lock room"}
                          className="glass-control inline-flex h-9 w-9 items-center justify-center rounded-[8px] cursor-pointer"
                        >
                          {m.locked ? (
                            <Lock className="h-3.5 w-3.5 text-danger" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {m.hostId === user.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            aria-label={`Delete meeting ${m.title}`}
                            title="Delete meeting"
                            className="glass-control inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-studio-muted hover:text-danger cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {m.endedAt && m.hostId === user.id ? (
                          <button
                            type="button"
                            onClick={() => void reopenMeeting(m)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] bg-signal-dim px-3.5 text-[12.5px] font-medium text-signal cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reopen
                          </button>
                        ) : (
                          <Link
                            href={m.mode === "webinar" ? `/room/${m.roomCode}?mode=webinar` : `/room/${m.roomCode}`}
                            className="inline-flex h-9 items-center justify-center rounded-[8px] bg-studio-text px-4 text-[12.5px] font-medium text-studio-deep hover:opacity-90"
                          >
                            Start
                          </Link>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* AUDIO & VIDEO TEST STUDIO */}
          {tab === "devices" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[20px] font-medium">Camera, microphone &amp; speaker studio</h2>
                <p className="mt-1 text-[14px] text-studio-secondary">
                  Configure HD resolution, virtual backgrounds, noise cancellation, and test your hardware before joining a room.
                </p>
              </div>
              <DeviceCheckStudio />
            </div>
          )}

          {/* RECORDINGS */}
          {tab === "recordings" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-medium">Cloud &amp; studio recordings</h2>
                  <p className="mt-1 text-[14px] text-studio-secondary">
                    Recordings captured to Backblaze B2 appear here with signed playback/download links once finalized.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={refreshingRecs}
                  onClick={() => void refreshRecordings()}
                  className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", refreshingRecs && "animate-spin")} />
                  Refresh status
                </button>
              </div>
              {recordings.length === 0 ? (
                <div className="rounded-[18px] glass-tile p-12 text-center">
                  <Video className="mx-auto h-8 w-8 text-studio-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[15px] font-medium">No cloud recordings yet</p>
                  <p className="mt-1 text-[13.5px] text-studio-secondary">
                    Start a call and click Record to capture locally or save MP4 to Backblaze B2.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {recordings.map((rec) => {
                    const sizeMb =
                      rec.sizeBytes && rec.sizeBytes > 0
                        ? `${(rec.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        : null;
                    const dur =
                      rec.durationSeconds && rec.durationSeconds > 0
                        ? `${Math.floor(rec.durationSeconds / 60)}m ${rec.durationSeconds % 60}s`
                        : null;
                    return (
                    <div
                      key={rec.id}
                      className="rounded-[16px] glass-tile p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[15px] font-medium">{rec.title}</p>
                          <span
                            className={cn(
                              "rounded-[6px] px-2 py-0.5 font-mono text-[10.5px] uppercase",
                              rec.status === "ready"
                                ? "bg-signal-dim text-signal"
                                : rec.status === "recording"
                                ? "bg-amber/15 text-amber"
                                : "bg-danger-soft text-danger"
                            )}
                          >
                            {rec.status}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[12px] text-studio-muted">
                          {rec.roomCode} · {new Date(rec.createdAt).toLocaleString()}
                        </p>
                        {(dur || sizeMb || rec.storage === "b2") && (
                          <p className="mt-1 font-mono text-[11.5px] text-studio-secondary">
                            {[
                              dur,
                              sizeMb,
                              rec.syncedFromBucket
                                ? "Synced from Backblaze B2"
                                : rec.storage === "b2"
                                ? "Backblaze B2"
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                        {rec.status === "failed" && rec.error && (
                          <p className="mt-1.5 text-[12px] text-danger">{rec.error}</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {rec.status === "ready" && rec.downloadUrl && (
                          <a
                            href={rec.downloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-studio-text px-3 text-[12px] font-medium text-studio-deep hover:opacity-90"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Watch / Download
                          </a>
                        )}
                        {!rec.syncedFromBucket && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch(
                                  `/api/recordings?id=${encodeURIComponent(rec.id)}`,
                                  { method: "DELETE" }
                                );
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  showToast(data.error || "Could not remove recording.");
                                  return;
                                }
                                setRecordings((prev) => prev.filter((r) => r.id !== rec.id));
                                showToast("Recording removed.");
                              } catch {
                                showToast("Network error while removing recording.");
                              }
                            }}
                            className="glass-control inline-flex h-8 items-center gap-1 rounded-[7px] px-3 text-[12px] text-studio-muted hover:text-danger cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* AI SUMMARIES & TRANSCRIPTS */}
          {tab === "summaries" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[20px] font-medium">AI meeting notes &amp; transcripts</h2>
                <p className="mt-1 text-[14px] text-studio-secondary">
                  Summaries generated with Gemini 3.5 Flash during meetings are automatically archived here.
                </p>
              </div>
              {summaries.length === 0 ? (
                <div className="rounded-[18px] glass-tile p-12 text-center">
                  <FileText className="mx-auto h-8 w-8 text-studio-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[15px] font-medium">No saved summaries yet</p>
                  <p className="mt-1 text-[13.5px] text-studio-secondary">
                    Enable live captions in a call and click Summarize with Gemini.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {summaries.map((s) => (
                    <article key={s.id} className="rounded-[16px] glass-panel p-6 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-[11px] text-signal">
                            {s.provider} · {s.transcriptCount} lines
                          </p>
                          <h3 className="mt-1 text-[16px] font-medium">{s.title}</h3>
                          <p className="text-[12px] text-studio-muted">
                            {new Date(s.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const md = `# ${s.title}\n\n${s.overview}\n\n## Highlights\n${s.highlights
                                .map((h) => `- ${h}`)
                                .join("\n")}\n\n## Action Items\n${s.actionItems
                                .map((a) => `- ${a}`)
                                .join("\n")}${
                                s.transcriptText ? `\n\n## Transcript\n${s.transcriptText}` : ""
                              }`;
                              downloadTextFile(`${s.roomCode}-notes.md`, md, "text/markdown");
                            }}
                            className="glass-control inline-flex h-8 items-center gap-1 rounded-[7px] px-2.5 text-[12px] cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            .md
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch(
                                  `/api/summaries?id=${encodeURIComponent(s.id)}`,
                                  { method: "DELETE" }
                                );
                                const data = await res.json().catch(() => ({}));
                                if (!res.ok) {
                                  showToast(data.error || "Could not delete summary.");
                                  return;
                                }
                                setSummaries((prev) => prev.filter((item) => item.id !== s.id));
                              } catch {
                                showToast("Network error while deleting summary.");
                              }
                            }}
                            className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-studio-muted hover:text-danger cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[13.5px] leading-[1.6] text-studio-secondary">
                        {s.overview}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2 text-[12.5px] text-studio-secondary pt-2 border-t border-hairline">
                        <div>
                          <p className="font-medium text-studio-text mb-1">Highlights</p>
                          <ul className="list-disc pl-4 space-y-1">
                            {s.highlights.slice(0, 4).map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <p className="font-medium text-studio-text mb-1">Action items</p>
                          <ul className="list-disc pl-4 space-y-1">
                            {s.actionItems.slice(0, 4).map((a, i) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === "notifications" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-medium">Notifications center</h2>
                  <p className="mt-1 text-[14px] text-studio-secondary">
                    Real-time alerts for scheduled meetings, co-host assignments, recordings, and security events.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void enableBrowserNotifications()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[9px] bg-studio-text px-3.5 text-[12.5px] font-medium text-studio-deep cursor-pointer"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    Enable browser alerts
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch("/api/notifications", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "read_all" }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast(data.error || "Could not mark notifications read.");
                          return;
                        }
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                      } catch {
                        showToast("Network error while updating notifications.");
                      }
                    }}
                    className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch("/api/notifications", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "clear" }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          showToast(data.error || "Could not clear notifications.");
                          return;
                        }
                        setNotifications([]);
                      } catch {
                        showToast("Network error while clearing notifications.");
                      }
                    }}
                    className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] text-studio-muted hover:text-danger cursor-pointer"
                  >
                    Clear all
                  </button>
                </div>
              </div>

              {notifications.length === 0 ? (
                <div className="rounded-[18px] glass-tile p-12 text-center">
                  <Bell className="mx-auto h-8 w-8 text-studio-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[15px] font-medium">All caught up</p>
                </div>
              ) : (
                <div className="divide-y divide-hairline rounded-[16px] glass-panel overflow-hidden">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-3 px-5 py-4",
                        !n.read && "bg-signal-dim/40"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {!n.read && (
                            <span className="h-2 w-2 rounded-full bg-signal shrink-0" />
                          )}
                          <p className="text-[14px] font-medium text-studio-text">
                            {n.title}
                          </p>
                        </div>
                        <p className="mt-1 text-[13px] text-studio-secondary">{n.message}</p>
                        <p className="mt-1 font-mono text-[11px] text-studio-muted">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </div>
                      {n.href && (
                        <Link
                          href={n.href}
                          className="glass-control inline-flex h-8 items-center rounded-[8px] px-3 text-[12px]"
                        >
                          Open
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ACTIVITY LOGS */}
          {tab === "activity" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-medium">Activity &amp; audit logs</h2>
                  <p className="mt-1 text-[14px] text-studio-secondary">
                    Chronological trail of created rooms, co-host changes, locks, passkeys, and AI notes.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await fetch("/api/activity", { method: "DELETE" });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        showToast(data.error || "Could not clear activity log.");
                        return;
                      }
                      setActivityLogs([]);
                      showToast("Activity log cleared.");
                    } catch {
                      showToast("Network error while clearing activity log.");
                    }
                  }}
                  className="glass-control inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] text-studio-muted hover:text-danger cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Clear history
                </button>
              </div>

              {activityLogs.length === 0 ? (
                <div className="rounded-[18px] glass-tile p-12 text-center">
                  <Activity className="mx-auto h-8 w-8 text-studio-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-[15px] font-medium">No activity logged yet</p>
                </div>
              ) : (
                <div className="divide-y divide-hairline rounded-[16px] glass-panel overflow-hidden">
                  {activityLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-[13.5px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="rounded-[6px] bg-studio-deep/75 px-2 py-0.5 font-mono text-[10.5px] uppercase text-signal shrink-0">
                          {log.category}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-studio-text">{log.action}</p>
                          <p className="truncate text-[12.5px] text-studio-secondary">
                            {log.detail}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[11.5px] text-studio-muted shrink-0">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SECURITY, 2FA, PASSKEYS & FIREWALL (embedded tab — no separate page jump!) */}
          {tab === "security" && (
            <SecurityPanel
              initialUser={profile}
              onTwoFactorChange={(enabled) =>
                setProfile((prev) => ({ ...prev, twoFactorEnabled: enabled }))
              }
            />
          )}

          {/* PROFILE & SOCIAL AVATAR */}
          {tab === "profile" && (
            <div className="max-w-[680px] space-y-6">
              <div>
                <p className="font-mono text-[12px] text-signal">Identity</p>
                <h2 className="mt-1.5 text-[24px] font-medium tracking-[-0.02em]">
                  Profile &amp; avatar
                </h2>
                <p className="mt-1 text-[14px] text-studio-secondary">
                  Google and GitHub profile pictures sync automatically on sign-in and appear in every meeting you join.
                </p>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingProfile(true);
                  try {
                    const res = await fetch("/api/auth/profile", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        name: profileName,
                        avatarUrl: profileAvatarUrl.trim() || null,
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && data.user) {
                      setProfile(data.user);
                      try {
                        window.localStorage.setItem("meetat:display-name", data.user.name);
                      } catch {}
                      studioSound.play("notification");
                      showToast("Profile updated.");
                    } else {
                      showToast(data.error || "Could not update profile.");
                    }
                  } catch {
                    showToast("Network error while updating profile.");
                  } finally {
                    setSavingProfile(false);
                  }
                }}
                className="rounded-[16px] glass-panel p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center gap-4">
                  <UserAvatar
                    name={profileName || profile.name}
                    src={profileAvatarUrl || profile.avatarUrl}
                    size="xl"
                  />
                  <div>
                    <p className="text-[15px] font-medium text-studio-text">
                      {profile.name}
                    </p>
                    <p className="text-[13px] text-studio-muted">{profile.email}</p>
                    <p className="mt-1 font-mono text-[11px] text-signal">
                      Linked: {profile.providers.length > 0 ? profile.providers.join(", ") : "email"}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Display name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13.5px] shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Avatar image URL or upload (auto-filled from Google / GitHub)
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      type="text"
                      value={profileAvatarUrl}
                      onChange={(e) => setProfileAvatarUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-10 flex-1 rounded-[9px] bg-studio-deep/85 px-3 text-[13px] shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                    />
                    <input
                      ref={avatarFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        if (file.size > 180_000) {
                          showToast("Choose a PNG, JPG, or WebP image under 180 KB.");
                          return;
                        }
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === "string") {
                            setProfileAvatarUrl(reader.result);
                            showToast("Image loaded — click Save profile to apply.");
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => avatarFileRef.current?.click()}
                      className="glass-control inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[9px] px-3 text-[12.5px] font-medium cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-signal" />
                      Upload
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                  <div className="flex items-center gap-2">
                    <ThemeToggle showLabel />
                    <SoundToggle />
                  </div>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="h-10 rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
                  >
                    {savingProfile ? "Saving..." : "Save profile"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* JOIN ROOM MODAL */}
      {joinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleJoinSubmit}
            className="w-full max-w-[420px] rounded-[18px] glass-panel-strong p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-medium">Join a room</h2>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[13.5px] text-studio-secondary">
              Enter a room code or slug to open the pre-join device check.
            </p>
            <div>
              <input
                type="text"
                required
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value);
                  setJoinNeedsPasscode(false);
                  setJoinPasscode("");
                  if (joinError) setJoinError(null);
                }}
                placeholder="e.g. slate-hall-420"
                aria-label="Room code"
                className="h-11 w-full rounded-[10px] bg-studio-deep/85 px-3.5 font-mono text-[14px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
              />
            </div>
            {joinNeedsPasscode && (
              <div>
                <label
                  htmlFor="dashboard-join-passcode"
                  className="flex items-center gap-1.5 text-[12.5px] font-medium text-studio-secondary"
                >
                  <Lock className="h-3.5 w-3.5 text-signal" strokeWidth={1.7} />
                  Meeting passcode
                </label>
                <input
                  id="dashboard-join-passcode"
                  type="password"
                  required
                  maxLength={24}
                  value={joinPasscode}
                  onChange={(e) => {
                    setJoinPasscode(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Enter the passcode shared by the host"
                  autoComplete="off"
                  className="mt-1.5 h-11 w-full rounded-[10px] bg-studio-deep/85 px-3.5 font-mono text-[14px] text-studio-text placeholder:font-sans placeholder:text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)] focus:outline-none focus:shadow-[inset_0_0_0_1.5px_var(--accent-signal)]"
                />
                <p className="mt-1.5 text-[12px] text-studio-muted">
                  This room is passcode protected. Enter the passcode to continue.
                </p>
              </div>
            )}
            {joinError && (
              <p role="alert" className="text-[12.5px] text-danger">
                {joinError}
              </p>
            )}
            <button
              type="submit"
              disabled={joinChecking}
              className="h-11 w-full rounded-[10px] bg-studio-text text-[14px] font-medium text-studio-deep disabled:opacity-60 cursor-pointer"
            >
              {joinChecking
                ? "Checking room..."
                : joinNeedsPasscode
                ? "Continue with passcode"
                : "Continue to lobby"}
            </button>
          </form>
        </div>
      )}

      {/* ADVANCED SCHEDULE / EDIT MODAL */}
      {scheduleOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={handleScheduleSubmit}
            className="my-auto w-full max-w-[680px] rounded-[20px] glass-panel-strong p-6 sm:p-7 space-y-5 max-h-[92dvh] overflow-y-auto studio-scroll"
          >
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <div>
                <p className="font-mono text-[11px] text-signal">
                  {editingRoomCode ? "Update schedule" : "Advanced scheduling"}
                </p>
                <h2 className="text-[20px] font-medium">
                  {editingRoomCode ? `Edit ${editingRoomCode}` : "Schedule a meeting"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Meeting title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Quarterly engineering town hall"
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Agenda / description (optional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Share goals, links, or topics for attendees..."
                  className="mt-1.5 w-full rounded-[9px] bg-studio-deep/85 p-3 text-[13.5px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Start date &amp; time (optional)
                </label>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Duration (min)
                  </label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-2.5 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  >
                    {[15, 30, 45, 60, 90, 120, 180, 240].map((d) => (
                      <option key={d} value={d}>
                        {d} min
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Recurrence
                  </label>
                  <select
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as MeetingRecurrence)}
                    className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-2.5 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  >
                    <option value="none">One-time</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Timezone
                </label>
                <select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Room format
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(["meeting", "webinar"] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      disabled={Boolean(editingRoomCode)}
                      onClick={() => setMode(item)}
                      className={cn(
                        "h-10 rounded-[9px] text-[12.5px] font-medium cursor-pointer disabled:opacity-50",
                        mode === item
                          ? "bg-signal-dim text-signal shadow-[inset_0_0_0_1px_var(--accent-signal-border)]"
                          : "bg-studio-deep/75 text-studio-muted shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                      )}
                    >
                      {item === "meeting" ? "Meeting" : "Webinar (100+)"}
                    </button>
                  ))}
                </div>
              </div>

              {!editingRoomCode && (
                <div>
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Custom room code (optional)
                  </label>
                  <input
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    placeholder="auto-generated if blank"
                    className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 font-mono text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Passcode {editingRoomCode ? "(optional)" : "(required)"}
                </label>
                <input
                  type="text"
                  required={!editingRoomCode}
                  minLength={MIN_PASSCODE_LENGTH}
                  maxLength={24}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={editingRoomCode ? "Leave blank to keep current" : "Set a passcode for guests"}
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 font-mono text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[13px] font-medium text-studio-secondary">
                  Co-host emails (comma separated, optional)
                </label>
                <input
                  type="text"
                  value={coHostsInput}
                  onChange={(e) => setCoHostsInput(e.target.value)}
                  placeholder="cohost1@company.com, cohost2@company.com"
                  className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                />
              </div>

              {!editingRoomCode && (
                <div className="sm:col-span-2">
                  <label className="block text-[13px] font-medium text-studio-secondary">
                    Send email invites via Resend (comma separated, optional)
                  </label>
                  <input
                    type="text"
                    value={inviteEmailsInput}
                    onChange={(e) => setInviteEmailsInput(e.target.value)}
                    placeholder="team@company.com, guest@example.com"
                    className="mt-1.5 h-10 w-full rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
                  />
                </div>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 border-t border-hairline pt-4 text-[13px] text-studio-secondary">
              {[
                { label: "Enable waiting room lobby", val: waitingRoom, set: setWaitingRoom },
                { label: "Lock screen sharing (host/co-host only)", val: screenShareLocked, set: setScreenShareLocked },
                { label: "Mute participants upon entry", val: muteOnEntry, set: setMuteOnEntry },
                { label: "Allow in-chat file sharing", val: allowFileSharing, set: setAllowFileSharing },
                { label: "Allow polls & Q&A", val: allowPolls, set: setAllowPolls },
                { label: "Flag for cloud auto-record", val: autoRecord, set: setAutoRecord },
              ].map((opt) => (
                <label key={opt.label} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opt.val}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="h-4 w-4 accent-[#2dd4bf]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {formError && (
              <p role="alert" className="text-[13px] text-danger">
                {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="glass-control h-10 rounded-[9px] px-4 text-[13.5px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 rounded-[9px] bg-studio-text px-5 text-[13.5px] font-medium text-studio-deep disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? "Saving..."
                  : editingRoomCode
                  ? "Save changes"
                  : "Create & schedule"}
              </button>
            </div>
          </form>
        </div>
      )}

      <CreateMeetingModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        initialMode={createMode}
        onCreated={(meeting) => {
          setMeetings((prev) => [
            meeting,
            ...prev.filter((item) => item.id !== meeting.id),
          ]);
          router.push(
            meeting.mode === "webinar"
              ? `/room/${meeting.roomCode}?mode=webinar`
              : `/room/${meeting.roomCode}`
          );
        }}
      />

      {/* DELETE MEETING CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-meeting-title"
            className="w-full max-w-[420px] rounded-[18px] glass-panel-strong p-6 space-y-4"
          >
            <div>
              <p className="font-mono text-[11px] text-danger">Delete meeting</p>
              <h2 id="delete-meeting-title" className="mt-1 text-[18px] font-medium">
                Delete “{deleteTarget.title}”?
              </h2>
              <p className="mt-2 text-[13.5px] leading-[1.6] text-studio-secondary">
                This permanently removes room{" "}
                <span className="font-mono text-studio-text">{deleteTarget.roomCode}</span>{" "}
                from your workspace. Anyone with the link will no longer find this room.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="glass-control h-10 rounded-[9px] px-4 text-[13.5px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteMeeting(deleteTarget)}
                className="inline-flex h-10 items-center justify-center rounded-[9px] bg-danger px-4 text-[13.5px] font-medium text-white hover:bg-[#d53c41] cursor-pointer"
              >
                Delete meeting
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BANNED PARTICIPANTS MODAL */}
      {bansDialogRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bans-dialog-title"
            className="w-full max-w-[460px] rounded-[18px] glass-panel-strong p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[11px] text-danger">Room bans</p>
                <h2 id="bans-dialog-title" className="text-[18px] font-medium">
                  {bansDialogRoom.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBansDialogRoom(null)}
                aria-label="Close banned users dialog"
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-hairline rounded-[10px] bg-studio-deep/60">
              {(bansDialogRoom.bannedEntries ?? []).length === 0 ? (
                <p className="p-3.5 text-[13px] text-studio-muted">
                  No participants are currently banned from this room.
                </p>
              ) : (
                (bansDialogRoom.bannedEntries ?? []).map((entry, idx) => (
                  <div
                    key={`${entry.email || entry.name}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-studio-text">{entry.name}</p>
                      {entry.email && (
                        <p className="truncate font-mono text-[11px] text-studio-muted">
                          {entry.email}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleUnban(bansDialogRoom, {
                          email: entry.email,
                          name: entry.name,
                        })
                      }
                      className="glass-control shrink-0 rounded-[7px] px-2.5 py-1 text-[12px] font-medium text-signal cursor-pointer"
                    >
                      Unban
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CO-HOST MANAGEMENT MODAL */}
      {coHostDialogRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[460px] rounded-[18px] glass-panel-strong p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-[11px] text-signal">Co-host controls</p>
                <h2 className="text-[18px] font-medium">{coHostDialogRoom.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setCoHostDialogRoom(null)}
                className="glass-control inline-flex h-8 w-8 items-center justify-center rounded-[8px] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddCoHost} className="flex gap-2">
              <input
                type="email"
                required
                value={coHostAddEmail}
                onChange={(e) => setCoHostAddEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="h-10 flex-1 rounded-[9px] bg-studio-deep/85 px-3 text-[13px] text-studio-text shadow-[inset_0_0_0_1px_var(--line-subtle)]"
              />
              <button
                type="submit"
                className="h-10 rounded-[9px] bg-studio-text px-4 text-[13px] font-medium text-studio-deep cursor-pointer"
              >
                Add
              </button>
            </form>

            <div className="divide-y divide-hairline rounded-[10px] bg-studio-deep/60">
              {(coHostDialogRoom.coHostEmails ?? []).length === 0 ? (
                <p className="p-3.5 text-[13px] text-studio-muted">
                  No co-hosts assigned yet.
                </p>
              ) : (
                (coHostDialogRoom.coHostEmails ?? []).map((email) => (
                  <div
                    key={email}
                    className="flex items-center justify-between px-3.5 py-2.5 text-[13px]"
                  >
                    <span className="truncate text-studio-text">{email}</span>
                    <button
                      type="button"
                      onClick={() => void handleRemoveCoHost(email)}
                      className="text-[12px] text-danger hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
