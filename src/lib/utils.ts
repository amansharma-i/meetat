import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const ROOM_WORDS_A = [
  "amber",
  "cedar",
  "cobalt",
  "drift",
  "echo",
  "flint",
  "glass",
  "harbor",
  "linen",
  "maple",
  "north",
  "prism",
  "quartz",
  "ridge",
  "slate",
  "stone",
  "timber",
  "vapor",
];

const ROOM_WORDS_B = [
  "arch",
  "bay",
  "bench",
  "bridge",
  "court",
  "deck",
  "field",
  "frame",
  "gate",
  "hall",
  "loft",
  "node",
  "pier",
  "room",
  "stage",
  "studio",
  "vault",
  "wing",
];

export function generateRoomCode(): string {
  const a = ROOM_WORDS_A[Math.floor(Math.random() * ROOM_WORDS_A.length)];
  const b = ROOM_WORDS_B[Math.floor(Math.random() * ROOM_WORDS_B.length)];
  const digits = Math.floor(100 + Math.random() * 900);
  return `${a}-${b}-${digits}`;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export const MIN_PASSCODE_LENGTH = 4;
export const MAX_PASSCODE_LENGTH = 64;

export function validatePasscode(passcode: string): string | null {
  if (passcode.length < MIN_PASSCODE_LENGTH) {
    return `Passcode must be at least ${MIN_PASSCODE_LENGTH} characters.`;
  }
  if (passcode.length > MAX_PASSCODE_LENGTH) {
    return `Passcode must be at most ${MAX_PASSCODE_LENGTH} characters.`;
  }
  return null;
}

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
