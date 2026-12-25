import { cookies } from "next/headers";
import { db, getPublicUser, type UserRecord } from "@/lib/store";
import { generateSessionToken, hashToken } from "@/lib/auth/crypto";

export const SESSION_COOKIE = "meetat_session";
const SESSION_TTL_DAYS = 14;

export async function createSessionCookie(userId: string, userAgent?: string | null) {
  const rawToken = generateSessionToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await db.createSession({
    tokenHash,
    userId,
    expiresAt: expiresAt.toISOString(),
    userAgent: userAgent ?? null,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  if (raw) {
    await db.deleteSessionByTokenHash(hashToken(raw));
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUserRecord(): Promise<UserRecord | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const session = await db.findSessionByTokenHash(hashToken(raw));
  if (!session) return null;
  return await db.findUserById(session.userId) ?? null;
}

export async function getCurrentUser() {
  const user = await getCurrentUserRecord();
  return user ? getPublicUser(user) : null;
}
