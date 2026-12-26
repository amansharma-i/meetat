export type VirtualBackgroundId =
  | "none"
  | "blur-light"
  | "blur-strong"
  | "obsidian"
  | "slate-grid"
  | "forest"
  | "horizon"
  | "custom";

export type VideoOverlayId =
  | "none"
  | "vignette"
  | "studio-frame"
  | "spotlight"
  | "letterbox";

export const VIDEO_OVERLAYS: Array<{
  id: VideoOverlayId;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "vignette", label: "Vignette" },
  { id: "studio-frame", label: "Broadcast" },
  { id: "spotlight", label: "Spotlight" },
  { id: "letterbox", label: "Cinema" },
];

export type VideoResolutionId = "360p" | "720p" | "1080p";

export const VIRTUAL_BACKGROUNDS: Array<{
  id: VirtualBackgroundId;
  label: string;
  cssPreview: string;
}> = [
  { id: "none", label: "None", cssPreview: "transparent" },
  {
    id: "blur-light",
    label: "Soft blur",
    cssPreview: "linear-gradient(135deg,#253041,#141a24)",
  },
  {
    id: "blur-strong",
    label: "Deep blur",
    cssPreview: "linear-gradient(135deg,#1b2434,#0d1118)",
  },
  {
    id: "obsidian",
    label: "Studio dark",
    cssPreview: "radial-gradient(circle at 25% 25%, #1e293b, #07090d 72%)",
  },
  {
    id: "slate-grid",
    label: "Grid loft",
    cssPreview: "linear-gradient(160deg,#0f2027,#203a43,#2c5364)",
  },
  {
    id: "forest",
    label: "Deep pine",
    cssPreview: "linear-gradient(135deg,#0d2818,#183a2d,#091913)",
  },
  {
    id: "horizon",
    label: "Dusk sky",
    cssPreview: "linear-gradient(135deg,#172554,#1e3a5f,#0f172a)",
  },
];

export const RESOLUTION_MAP: Record<
  VideoResolutionId,
  { width: number; height: number; label: string }
> = {
  "360p": { width: 640, height: 360, label: "360p Saver" },
  "720p": { width: 1280, height: 720, label: "720p HD" },
  "1080p": { width: 1920, height: 1080, label: "1080p Full HD" },
};

export function getBackgroundCss(
  bg: VirtualBackgroundId,
  customUrl?: string | null
): string | undefined {
  if (bg === "custom" && customUrl) {
    return `url("${customUrl}") center/cover no-repeat`;
  }
  const found = VIRTUAL_BACKGROUNDS.find((b) => b.id === bg);
  return found && found.id !== "none" ? found.cssPreview : undefined;
}

export function isBlurBackground(bg: VirtualBackgroundId): boolean {
  return bg === "blur-light" || bg === "blur-strong";
}

export function buildIcsInvite(meeting: {
  title: string;
  roomCode: string;
  description?: string | null;
  scheduledAt: string | null;
  durationMinutes?: number;
  joinUrl: string;
}): string {
  const start = meeting.scheduledAt ? new Date(meeting.scheduledAt) : new Date();
  const end = new Date(start.getTime() + (meeting.durationMinutes ?? 60) * 60_000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/[\r\n]+/g, "\\n").replace(/[,;]/g, "\\$&");

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MeetAt//Video Conferencing//EN",
    "BEGIN:VEVENT",
    `UID:${meeting.roomCode}@meetat.app`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(meeting.title)}`,
    `DESCRIPTION:${esc(
      `${meeting.description ? `${meeting.description}\n\n` : ""}Join MeetAt room: ${
        meeting.joinUrl
      }\nRoom code: ${meeting.roomCode}`
    )}`,
    `URL:${meeting.joinUrl}`,
    `LOCATION:${meeting.joinUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
