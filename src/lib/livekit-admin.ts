import { EgressClient, RoomServiceClient } from "livekit-server-sdk";

function readLiveKitConfig() {
  const url = (process.env.LIVEKIT_URL ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/\/+$/, "");
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "")
    .trim()
    .replace(/^['"]|['"]$/g, "");
  return { url, apiKey, apiSecret };
}

function toHttpUrl(url: string): string {
  return url.replace(/^wss:/, "https:").replace(/^ws:/, "http:");
}

export function getRoomServiceClient(): RoomServiceClient | null {
  const { url, apiKey, apiSecret } = readLiveKitConfig();
  if (!url || !apiKey || !apiSecret) return null;
  return new RoomServiceClient(toHttpUrl(url), apiKey, apiSecret);
}

export function getEgressClient(): EgressClient | null {
  const { url, apiKey, apiSecret } = readLiveKitConfig();
  if (!url || !apiKey || !apiSecret) return null;
  return new EgressClient(toHttpUrl(url), apiKey, apiSecret);
}

export async function deleteLiveKitRoom(roomCode: string): Promise<void> {
  const svc = getRoomServiceClient();
  if (!svc) return;
  try {
    await svc.deleteRoom(roomCode);
  } catch {
    // Room may already be empty/closed; cleanup is best-effort.
  }
}
