import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";

export const runtime = "nodejs";

const MAX_TRANSCRIPT_LINES = 200;
const MAX_SPEAKER_CHARS = 80;
const MAX_LINE_CHARS = 1200;
const MAX_TRANSCRIPT_CHARS = 24_000;

type TranscriptLine = {
  speaker: string;
  text: string;
};

type SummaryResult = {
  overview: string;
  highlights: string[];
  actionItems: string[];
  provider: string;
};

function buildExtractiveSummary(lines: TranscriptLine[]): SummaryResult {
  const speakers = Array.from(new Set(lines.map((l) => l.speaker)));
  const highlights = lines
    .filter((l) => l.text.trim().length > 20)
    .slice(0, 6)
    .map((l) => `${l.speaker}: ${l.text.trim()}`);
  const actionItems = lines
    .filter((l) =>
      /\b(will|should|need to|todo|follow up|send|review|ship|assign|next step)\b/i.test(
        l.text
      )
    )
    .slice(0, 6)
    .map((l) => `${l.speaker}: ${l.text.trim()}`);

  return {
    overview: `Captured ${lines.length} transcript lines from ${speakers.length} participant${
      speakers.length === 1 ? "" : "s"
    }.`,
    highlights:
      highlights.length > 0
        ? highlights
        : ["No extended discussion captured yet."],
    actionItems:
      actionItems.length > 0
        ? actionItems
        : ["No explicit action items detected."],
    provider: "local-extractive",
  };
}

function sanitizeTranscript(input: unknown): TranscriptLine[] {
  if (!Array.isArray(input)) return [];
  const lines: TranscriptLine[] = [];
  let totalChars = 0;

  for (const raw of input.slice(-MAX_TRANSCRIPT_LINES)) {
    if (!raw || typeof raw !== "object") continue;
    const entry = raw as { speaker?: unknown; text?: unknown };
    const speaker =
      typeof entry.speaker === "string"
        ? entry.speaker.trim().slice(0, MAX_SPEAKER_CHARS)
        : "";
    const text =
      typeof entry.text === "string"
        ? entry.text.trim().slice(0, MAX_LINE_CHARS)
        : "";
    if (!text) continue;
    const lineChars = speaker.length + text.length;
    if (totalChars + lineChars > MAX_TRANSCRIPT_CHARS) break;
    totalChars += lineChars;
    lines.push({ speaker: speaker || "Participant", text });
  }
  return lines;
}

function cleanStringList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string | number => typeof item === "string" || typeof item === "number")
    .map((item) => String(item).trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, maxItems);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const rawText = await request.text();
  const blocked = await guardApiRequest(request, {
    bucket: "ai-summary",
    maxRequests: 15,
    windowMs: 60_000,
    rawBody: rawText,
  });
  if (blocked) return blocked;

  try {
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
      (e) => e.toLowerCase() === user.email.toLowerCase()
    );
    if (!isHost && !isCoHost) {
      return NextResponse.json(
        { error: "Only the host or co-host can generate meeting summaries." },
        { status: 403 }
      );
    }

    let body: { transcript?: unknown; room?: unknown };
    try {
      body = JSON.parse(rawText) as { transcript?: unknown; room?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    const lines = sanitizeTranscript(body.transcript);
    if (lines.length === 0) {
      return NextResponse.json(
        {
          error:
            "Turn on live captions first so there is transcript text to summarize.",
        },
        { status: 400 }
      );
    }

    const transcriptText = lines.map((l) => `${l.speaker}: ${l.text}`).join("\n");
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    let result: SummaryResult;

    if (!geminiKey) {
      result = buildExtractiveSummary(lines);
    } else {
      const model =
        process.env.GEMINI_SUMMARY_MODEL?.trim() || "gemini-3.5-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: 'You are MeetAt, an executive meeting note-taker. Summarize the transcript clearly and respond ONLY with valid JSON containing these exact keys: "overview" (string), "highlights" (string[]), "actionItems" (string[]).',
              },
            ],
          },
          contents: [{ role: "user", parts: [{ text: transcriptText }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      });

      if (!res.ok) {
        console.error(
          "[MeetAt summary:gemini] API error:",
          res.status,
          await res.text()
        );
        result = buildExtractiveSummary(lines);
      } else {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const rawJson =
          data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        try {
          const parsed = JSON.parse(rawJson) as {
            overview?: unknown;
            highlights?: unknown;
            actionItems?: unknown;
          };
          result = {
            overview:
              typeof parsed.overview === "string" && parsed.overview.trim()
                ? parsed.overview.trim().slice(0, 2000)
                : "Meeting summary ready.",
            highlights: cleanStringList(parsed.highlights, 10),
            actionItems: cleanStringList(parsed.actionItems, 10),
            provider: model,
          };
        } catch {
          result = buildExtractiveSummary(lines);
        }
      }
    }

    const saved = await db.createSummary({
      hostId: user.id,
      roomCode: clean,
      title: `Summary · ${meeting.title}`,
      overview: result.overview,
      highlights: result.highlights,
      actionItems: result.actionItems,
      transcriptText: transcriptText.slice(0, 12000),
      transcriptCount: lines.length,
      provider: result.provider,
    });
    const savedId = saved.id;
    await db.logActivity({
      userId: user.id,
      category: "summary",
      action: "AI summary generated",
      detail: `Summarized ${lines.length} transcript lines using ${result.provider}`,
      roomCode: clean,
    });
    await db.createNotification({
      userId: user.id,
      type: "summary",
      title: `AI notes ready: ${meeting.title}`,
      message: `${result.highlights.length} highlight(s) and ${result.actionItems.length} action item(s) saved to your dashboard.`,
      href: "/dashboard",
    });

    return NextResponse.json({ summary: result, savedId });
  } catch (err) {
    console.error("AI summary error:", err);
    return NextResponse.json(
      { error: "Could not generate summary." },
      { status: 500 }
    );
  }
}
