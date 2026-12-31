export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type ApiCategory =
  | "System"
  | "Auth & 2FA"
  | "Passkeys"
  | "Meetings"
  | "LiveKit"
  | "Recordings & AI"
  | "Workspace"
  | "Security"
  | "Public";

export type ApiAuthLevel =
  | "Public"
  | "Session"
  | "Host / Co-Host"
  | "Host Only"
  | "Admin"
  | "Webhook Sig";

export type ApiEndpointDoc = {
  id: string;
  method: HttpMethod;
  path: string;
  category: ApiCategory;
  auth: ApiAuthLevel;
  rateLimit: string;
  summary: string;
  requestExample?: string;
  responseExample?: string;
  tryable?: boolean;
};

export const GLOBAL_RATE_LIMIT = {
  limit: 120,
  windowLabel: "1 min",
  scope: "per IP across /api/* (excluding /api/livekit/webhook); auth pages limited to 40 req / 1m",
};

export const API_ENDPOINTS: ApiEndpointDoc[] = [
  // System
  {
    id: "health-get",
    method: "GET",
    path: "/api/health",
    category: "System",
    auth: "Public",
    rateLimit: "60 req / 1m",
    summary:
      "Returns service status and configured integration flags. Pass ?deep=1 to ping MongoDB and LiveKit Cloud live (returns 503 if degraded).",
    responseExample: `{
  "status": "ok",
  "service": "meetat",
  "configured": { "livekit": true, "mongodb": true, "backblazeB2": true }
}`,
    tryable: true,
  },

  // Auth & 2FA
  {
    id: "auth-me-get",
    method: "GET",
    path: "/api/auth/me",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "60 req / 1m",
    summary: "Returns the currently authenticated user profile or null.",
    responseExample: `{ "user": { "id": "...", "email": "...", "name": "...", "twoFactorEnabled": true } }`,
    tryable: true,
  },
  {
    id: "auth-signup-post",
    method: "POST",
    path: "/api/auth/signup",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "10 req / 1m + 3/10m email",
    summary: "Creates an unverified account and sends a 6-digit email OTP via Resend.",
    requestExample: `{ "name": "Alex", "email": "alex@example.com", "password": "••••••••" }`,
    responseExample: `{ "ok": true, "email": "alex@example.com", "requiresOtp": true }`,
  },
  {
    id: "auth-login-post",
    method: "POST",
    path: "/api/auth/login",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "12 req / 1m + 8/15m acct",
    summary:
      "Signs in with email and scrypt-verified password. Returns a short-lived 2FA challenge if TOTP is enabled.",
    requestExample: `{ "email": "alex@example.com", "password": "••••••••" }`,
    responseExample: `{ "ok": true, "user": { ... } }`,
  },
  {
    id: "auth-logout-post",
    method: "POST",
    path: "/api/auth/logout",
    category: "Auth & 2FA",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Deletes the active session from MongoDB and clears the session cookie.",
    responseExample: `{ "ok": true }`,
  },
  {
    id: "auth-profile-patch",
    method: "PATCH",
    path: "/api/auth/profile",
    category: "Auth & 2FA",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Updates display name and/or avatar URL (HTTPS URL or PNG/JPEG/WebP data URI <= 250 KB).",
    requestExample: `{ "name": "Alex Rivera", "avatarUrl": "https://..." }`,
    responseExample: `{ "ok": true, "user": { ... } }`,
  },
  {
    id: "auth-send-otp-post",
    method: "POST",
    path: "/api/auth/send-otp",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "8 req / 1m + 3/10m ip+email + 5/10m email",
    summary: "Sends a 6-digit verification or sign-in OTP code via Resend with enumeration protection.",
    requestExample: `{ "email": "alex@example.com", "purpose": "login" }`,
    responseExample: `{ "ok": true, "email": "alex@example.com" }`,
  },
  {
    id: "auth-verify-otp-post",
    method: "POST",
    path: "/api/auth/verify-otp",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "15 req / 1m + 5/15m acct",
    summary: "Verifies a 6-digit email OTP, marks the email verified, and issues a session (or 2FA challenge).",
    requestExample: `{ "email": "alex@example.com", "code": "123456" }`,
    responseExample: `{ "ok": true, "user": { ... } }`,
  },
  {
    id: "auth-forgot-post",
    method: "POST",
    path: "/api/auth/forgot-password",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "8 req / 1m + 3/10m ip+email + 5/10m email",
    summary: "Issues a 30-minute password reset code and emails a link via Resend.",
    requestExample: `{ "email": "alex@example.com" }`,
    responseExample: `{ "ok": true, "email": "alex@example.com" }`,
  },
  {
    id: "auth-reset-post",
    method: "POST",
    path: "/api/auth/reset-password",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "12 req / 1m + 5/15m acct",
    summary: "Consumes a valid reset code, updates the password, and revokes all existing sessions.",
    requestExample: `{ "email": "alex@example.com", "code": "123456", "password": "••••••••" }`,
    responseExample: `{ "ok": true }`,
  },
  {
    id: "auth-2fa-setup-post",
    method: "POST",
    path: "/api/auth/2fa/setup",
    category: "Auth & 2FA",
    auth: "Session",
    rateLimit: "10 req / 1m",
    summary: "Generates a new RFC 6238 TOTP secret and otpauth:// URI when 2FA is not yet enabled.",
    responseExample: `{ "secret": "BASE32...", "otpauthUri": "otpauth://totp/MeetAt:..." }`,
  },
  {
    id: "auth-2fa-enable-post",
    method: "POST",
    path: "/api/auth/2fa/enable",
    category: "Auth & 2FA",
    auth: "Session",
    rateLimit: "10 req / 1m",
    summary: "Verifies a 6-digit authenticator code, activates 2FA, and returns 8 single-use recovery codes.",
    requestExample: `{ "code": "123456" }`,
    responseExample: `{ "ok": true, "recoveryCodes": ["ABCDE-12345", "..."] }`,
  },
  {
    id: "auth-2fa-disable-post",
    method: "POST",
    path: "/api/auth/2fa/disable",
    category: "Auth & 2FA",
    auth: "Session",
    rateLimit: "10 req / 1m",
    summary: "Disables TOTP 2FA after validating a current 6-digit authenticator code.",
    requestExample: `{ "code": "123456" }`,
    responseExample: `{ "ok": true }`,
  },
  {
    id: "auth-2fa-verify-post",
    method: "POST",
    path: "/api/auth/2fa/verify",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "10 req / 1m + 5/15m acct",
    summary: "Completes login by atomically verifying a TOTP step (anti-replay) or single-use recovery code.",
    requestExample: `{ "email": "alex@example.com", "challengeToken": "...", "code": "123456" }`,
    responseExample: `{ "ok": true, "user": { ... } }`,
  },
  {
    id: "oauth-start-get",
    method: "GET",
    path: "/api/auth/oauth/[provider]",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "20 req / 1m",
    summary: "Starts Google or GitHub OAuth sign-in with a per-provider CSRF state cookie.",
  },
  {
    id: "oauth-callback-get",
    method: "GET",
    path: "/api/auth/oauth/[provider]/callback",
    category: "Auth & 2FA",
    auth: "Public",
    rateLimit: "20 req / 1m",
    summary: "Validates CSRF state, requires verified provider email, refreshes HTTPS avatar, and signs in (or prompts 2FA).",
  },

  // Passkeys
  {
    id: "passkey-list-get",
    method: "GET",
    path: "/api/auth/passkey",
    category: "Passkeys",
    auth: "Session",
    rateLimit: "40 req / 1m",
    summary: "Lists registered WebAuthn passkeys for the signed-in account.",
    responseExample: `{ "passkeys": [{ "id": "...", "label": "Laptop", "algorithm": -7 }] }`,
  },
  {
    id: "passkey-delete",
    method: "DELETE",
    path: "/api/auth/passkey?id=[id]",
    category: "Passkeys",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Revokes a registered passkey owned by the signed-in user.",
    responseExample: `{ "ok": true }`,
  },
  {
    id: "passkey-reg-opts",
    method: "POST",
    path: "/api/auth/passkey/register/options",
    category: "Passkeys",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Creates a WebAuthn registration challenge scoped to the configured RP ID.",
    responseExample: `{ "challenge": "...", "rp": { "name": "MeetAt", "id": "..." } }`,
  },
  {
    id: "passkey-reg-verify",
    method: "POST",
    path: "/api/auth/passkey/register/verify",
    category: "Passkeys",
    auth: "Session",
    rateLimit: "15 req / 1m",
    summary: "Verifies origin, RP ID hash, user verification flag, and ES256/RS256 SPKI key before saving.",
    responseExample: `{ "ok": true, "passkey": { "id": "...", "label": "Device Passkey" } }`,
  },
  {
    id: "passkey-login-opts",
    method: "POST",
    path: "/api/auth/passkey/login/options",
    category: "Passkeys",
    auth: "Public",
    rateLimit: "20 req / 1m",
    summary: "Creates a WebAuthn assertion challenge for passwordless or discoverable sign-in.",
    requestExample: `{ "email": "alex@example.com" }`,
    responseExample: `{ "challenge": "...", "rpId": "...", "userVerification": "required" }`,
  },
  {
    id: "passkey-login-verify",
    method: "POST",
    path: "/api/auth/passkey/login/verify",
    category: "Passkeys",
    auth: "Public",
    rateLimit: "15 req / 1m",
    summary: "Verifies assertion signature, UV flag, and monotonic anti-replay counter before issuing a session.",
    responseExample: `{ "ok": true, "user": { ... } }`,
  },

  // Meetings
  {
    id: "meetings-list-get",
    method: "GET",
    path: "/api/meetings",
    category: "Meetings",
    auth: "Session",
    rateLimit: "60 req / 1m",
    summary: "Lists meetings where the user is host or co-host (never exposes passcodeHash).",
    responseExample: `{ "meetings": [{ "roomCode": "...", "hasPasscode": true, "bannedCount": 0 }] }`,
  },
  {
    id: "meetings-create-post",
    method: "POST",
    path: "/api/meetings",
    category: "Meetings",
    auth: "Session",
    rateLimit: "30 req / 1m",
    summary: "Creates and schedules a meeting or webinar room, hashes passcode, and emails invites via Resend.",
    requestExample: `{ "title": "Weekly Sync", "mode": "meeting", "passcode": "4829", "waitingRoom": false }`,
    responseExample: `{ "meeting": { "roomCode": "slate-hall-420", "hasPasscode": true } }`,
  },
  {
    id: "meeting-get",
    method: "GET",
    path: "/api/meetings/[roomCode]",
    category: "Meetings",
    auth: "Public",
    rateLimit: "60 req / 1m",
    summary: "Fetches public lobby metadata for a room (passcode requirement, lock, ended status). Includes bannedEntries only for the host.",
    responseExample: `{ "meeting": { "roomCode": "...", "title": "...", "hasPasscode": true, "endedAt": null } }`,
  },
  {
    id: "meeting-patch",
    method: "PATCH",
    path: "/api/meetings/[roomCode]",
    category: "Meetings",
    auth: "Host / Co-Host",
    rateLimit: "40 req / 1m",
    summary: "Updates room settings, schedule, lock, waiting room, passcode (host), co-hosts (host), or endedAt state (host).",
    requestExample: `{ "locked": true, "waitingRoom": true }`,
    responseExample: `{ "meeting": { ... } }`,
  },
  {
    id: "meeting-delete",
    method: "DELETE",
    path: "/api/meetings/[roomCode]",
    category: "Meetings",
    auth: "Host Only",
    rateLimit: "20 req / 1m",
    summary: "Deletes the meeting, clears waiting room entries, and closes the LiveKit room.",
    responseExample: `{ "ok": true }`,
  },
  {
    id: "meeting-host-post",
    method: "POST",
    path: "/api/meetings/[roomCode]/host",
    category: "Meetings",
    auth: "Host / Co-Host",
    rateLimit: "60 req / 1m",
    summary:
      "Moderation actions: mute_one, mute_all, kick, promote, demote, toggle_lock, toggle_lobby, toggle_screen_lock. Host-only: ban, unban, add_cohost, remove_cohost, transfer_host, end_meeting.",
    requestExample: `{ "action": "kick", "identity": "participant-a1b2c3" }`,
    responseExample: `{ "ok": true }`,
  },
  {
    id: "waiting-get",
    method: "GET",
    path: "/api/meetings/[roomCode]/waiting",
    category: "Meetings",
    auth: "Host / Co-Host",
    rateLimit: "90 req / 1m",
    summary: "Hosts/co-hosts list waiting guests; guests poll their own admission with ?entryId=...",
    responseExample: `{ "entries": [{ "id": "...", "name": "Guest", "status": "waiting" }] }`,
  },
  {
    id: "waiting-post",
    method: "POST",
    path: "/api/meetings/[roomCode]/waiting",
    category: "Meetings",
    auth: "Public",
    rateLimit: "25 req / 1m",
    summary: "Submits a waiting-room admission request for a locked or lobby-enabled room.",
    requestExample: `{ "name": "Jamie" }`,
    responseExample: `{ "entry": { "id": "...", "status": "waiting" } }`,
  },
  {
    id: "waiting-patch",
    method: "PATCH",
    path: "/api/meetings/[roomCode]/waiting",
    category: "Meetings",
    auth: "Host / Co-Host",
    rateLimit: "120 req / 1m",
    summary: "Admits or denies a waiting-room entry.",
    requestExample: `{ "entryId": "...", "status": "admitted" }`,
    responseExample: `{ "entry": { "id": "...", "status": "admitted" } }`,
  },

  // LiveKit
  {
    id: "livekit-token-post",
    method: "POST",
    path: "/api/livekit/token",
    category: "LiveKit",
    auth: "Public",
    rateLimit: "40 req / 1m",
    summary:
      "Mints a scoped 4-hour LiveKit JWT after enforcing room existence, ended status, room bans, passcode hash, waiting-room admission, and server-verified role. Auto-provisions Personal Meeting Rooms for their owner.",
    requestExample: `{ "room": "slate-hall-420", "name": "Alex", "passcode": "4829" }`,
    responseExample: `{ "token": "eyJ...", "url": "wss://...", "role": "participant", "mode": "meeting" }`,
  },
  {
    id: "livekit-webhook-post",
    method: "POST",
    path: "/api/livekit/webhook",
    category: "LiveKit",
    auth: "Webhook Sig",
    rateLimit: "120 req / 1m",
    summary:
      "Signature-verified LiveKit webhook handler finalizing Backblaze B2 cloud recordings (egress_started/updated/ended) and cleaning waiting rooms on room_finished.",
    responseExample: `{ "ok": true }`,
  },

  // Recordings & AI
  {
    id: "meeting-recording-post",
    method: "POST",
    path: "/api/meetings/[roomCode]/recording",
    category: "Recordings & AI",
    auth: "Host / Co-Host",
    rateLimit: "20 req / 1m",
    summary: "Starts or stops LiveKit Room Composite Egress MP4 recording to Backblaze B2.",
    requestExample: `{ "action": "start" }`,
    responseExample: `{ "ok": true, "recording": true, "egressId": "EG_..." }`,
  },
  {
    id: "recordings-list-get",
    method: "GET",
    path: "/api/recordings",
    category: "Recordings & AI",
    auth: "Session",
    rateLimit: "40 req / 1m",
    summary: "Reconciles active egress jobs and returns recording metadata with short-lived AWS SigV4 presigned B2 download URLs.",
    responseExample: `{ "recordings": [{ "id": "...", "status": "ready", "downloadUrl": "https://..." }] }`,
  },
  {
    id: "recordings-delete",
    method: "DELETE",
    path: "/api/recordings?id=[id]",
    category: "Recordings & AI",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Deletes a recording entry owned by the signed-in host.",
    responseExample: `{ "ok": true }`,
  },
  {
    id: "meeting-summary-post",
    method: "POST",
    path: "/api/meetings/[roomCode]/summary",
    category: "Recordings & AI",
    auth: "Host / Co-Host",
    rateLimit: "15 req / 1m",
    summary: "Summarizes meeting transcripts using Gemini 3.5 Flash (with local extractive fallback) and saves notes to the dashboard.",
    requestExample: `{ "transcript": [{ "speaker": "Alex", "text": "Let's ship Friday." }] }`,
    responseExample: `{ "summary": { "overview": "...", "highlights": [...], "actionItems": [...] }, "savedId": "..." }`,
  },
  {
    id: "summaries-list-get",
    method: "GET",
    path: "/api/summaries",
    category: "Recordings & AI",
    auth: "Session",
    rateLimit: "40 req / 1m",
    summary: "Lists saved AI meeting summaries and transcripts for the signed-in user.",
    responseExample: `{ "summaries": [{ "id": "...", "title": "...", "provider": "gemini-3.5-flash" }] }`,
  },
  {
    id: "summaries-delete",
    method: "DELETE",
    path: "/api/summaries?id=[id]",
    category: "Recordings & AI",
    auth: "Session",
    rateLimit: "20 req / 1m",
    summary: "Deletes a saved summary record owned by the user.",
    responseExample: `{ "ok": true }`,
  },

  // Workspace
  {
    id: "notifications-get",
    method: "GET",
    path: "/api/notifications",
    category: "Workspace",
    auth: "Session",
    rateLimit: "60 req / 1m",
    summary: "Returns the latest 60 in-app notifications and unread count.",
    responseExample: `{ "notifications": [...], "unreadCount": 2 }`,
  },
  {
    id: "notifications-post",
    method: "POST",
    path: "/api/notifications",
    category: "Workspace",
    auth: "Session",
    rateLimit: "40 req / 1m",
    summary: "Marks one/all notifications read, clears them, or sends a test notification.",
    requestExample: `{ "action": "read_all" }`,
    responseExample: `{ "ok": true }`,
  },
  {
    id: "activity-get",
    method: "GET",
    path: "/api/activity",
    category: "Workspace",
    auth: "Session",
    rateLimit: "40 req / 1m",
    summary: "Returns the latest 120 account activity and moderation audit log records.",
    responseExample: `{ "logs": [{ "category": "meeting", "action": "Meeting created", "detail": "..." }] }`,
  },
  {
    id: "activity-delete",
    method: "DELETE",
    path: "/api/activity",
    category: "Workspace",
    auth: "Session",
    rateLimit: "15 req / 1m",
    summary: "Clears the signed-in user's activity history.",
    responseExample: `{ "ok": true }`,
  },

  // Security
  {
    id: "security-events-get",
    method: "GET",
    path: "/api/security/events",
    category: "Security",
    auth: "Admin",
    rateLimit: "30 req / 1m",
    summary: "Returns the latest 100 logged rate-limit, SQLi, XSS, and brute-force probe events (admin accounts only).",
    responseExample: `{ "events": [...], "totalEventCount": 14 }`,
  },

  // Public
  {
    id: "newsletter-post",
    method: "POST",
    path: "/api/newsletter",
    category: "Public",
    auth: "Public",
    rateLimit: "10 req / 1m + 2/10m email",
    summary: "Subscribes an email to MeetAt updates after reCAPTCHA v3 verification and sends confirmation via Resend.",
    requestExample: `{ "email": "you@company.com", "recaptchaToken": "..." }`,
    responseExample: `{ "ok": true, "subscribed": true }`,
  },
];

export const API_CATEGORIES: Array<ApiCategory | "All"> = [
  "All",
  "System",
  "Auth & 2FA",
  "Passkeys",
  "Meetings",
  "LiveKit",
  "Recordings & AI",
  "Workspace",
  "Security",
  "Public",
];
