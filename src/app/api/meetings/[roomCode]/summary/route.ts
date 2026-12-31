import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";
import { sanitizeRoomCode } from "@/lib/utils";
import { getLanguageName } from "@/lib/languages";

export const runtime = "nodejs";

const MAX_TRANSCRIPT_LINES = 200;
const MAX_SPEAKER_CHARS = 80;
const MAX_LINE_CHARS = 1200;
const MAX_TRANSCRIPT_CHARS = 24_000;
const PER_MODEL_TIMEOUT_MS = 8_000;

type TranscriptLine = {
  speaker: string;
  text: string;
};

type SummaryResult = {
  overview: string;
  highlights: string[];
  actionItems: string[];
  provider: string;
  latencyMs: number;
  language: string;
};

const ACTION_CUE_RE =
  /(\b(will|should|need to|have to|must|todo|to-do|follow up|send|review|ship|assign|next step|deadline|schedule|share|check|prepare|update|fix|deploy)\b|करें|करेंगे|भेजें|तैयार|अगला कदम|hará|debemos|enviar|próximo paso|faire|devons|envoyer|prochaine étape|müssen|werden|senden|nächster schritt|سوف|يجب|إرسال|الخطوة التالية|将|需要|发送|下一步|します|必要|送付|次のステップ|할 것|필요|보내|다음 단계|nu\b|precisa|enviar|próximo)/i;

function buildExtractiveSummary(
  lines: TranscriptLine[],
  language: string,
  startedAt: number
): SummaryResult {
  const speakers = Array.from(new Set(lines.map((l) => l.speaker)));
  const cleaned = lines
    .map((l) => ({ speaker: l.speaker, text: l.text.trim() }))
    .filter((l) => l.text.length > 0);

  // Pick informative lines across any script (Latin, Devanagari, CJK, Arabic, Cyrillic, etc.)
  const scored = cleaned
    .map((l, idx) => ({
      ...l,
      idx,
      score: Math.min(l.text.length, 160) + (ACTION_CUE_RE.test(l.text) ? 60 : 0),
    }))
    .sort((a, b) => b.score - a.score);

  const highlights = scored
    .slice(0, 5)
    .sort((a, b) => a.idx - b.idx)
    .map((l) => `${l.speaker}: ${l.text}`);

  const actionItems = cleaned
    .filter((l) => ACTION_CUE_RE.test(l.text))
    .slice(0, 5)
    .map((l) => `${l.speaker}: ${l.text}`);

  return {
    overview: `Captured ${cleaned.length} transcript line${
      cleaned.length === 1 ? "" : "s"
    } from ${speakers.length} participant${
      speakers.length === 1 ? "" : "s"
    }. (Instant local fallback — Gemini was unavailable or unconfigured.)`,
    highlights:
      highlights.length > 0
        ? highlights
        : ["No discussion captured yet."],
    actionItems:
      actionItems.length > 0
        ? actionItems
        : ["No explicit action items detected."],
    provider: "local-extractive",
    latencyMs: Date.now() - startedAt,
    language,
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
    .filter(
      (item): item is string | number =>
        typeof item === "string" || typeof item === "number"
    )
    .map((item) => String(item).trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, maxItems);
}

function getCandidateModels(): string[] {
  const configured = process.env.GEMINI_SUMMARY_MODEL?.trim();
  const candidates = [
    configured,
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
  ].filter((m): m is string => Boolean(m));
  return Array.from(new Set(candidates));
}

function parseJsonResponse(raw: string): {
  overview?: unknown;
  highlights?: unknown;
  actionItems?: unknown;
} | null {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
  try {
    return JSON.parse(trimmed) as {
      overview?: unknown;
      highlights?: unknown;
      actionItems?: unknown;
    };
  } catch {
    return null;
  }
}

async function generateWithGemini(
  geminiKey: string,
  transcriptText: string,
  targetLanguage: string,
  startedAt: number
): Promise<SummaryResult | null> {
  const langInstruction =
    targetLanguage === "auto"
      ? "Write ALL output fields in the SAME language(s) used in the transcript (if mixed languages, use the primary language of the conversation)."
      : `Translate and write ALL output fields strictly in ${getLanguageName(
          targetLanguage
        )}.`;

  const systemPrompt = [
    "You are MeetAt, a fast executive meeting note-taker for multilingual meetings.",
    langInstruction,
    'Respond ONLY with valid JSON containing these exact keys: "overview" (concise 1-2 sentence string), "highlights" (string[], max 6 short bullets), "actionItems" (string[], max 6 concrete next steps with owner if mentioned).',
  ].join(" ");

  const models = getCandidateModels();

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

    const generationConfig: Record<string, unknown> = {
      responseMimeType: "application/json",
      temperature: 0.2,
      maxOutputTokens: 900,
    };

    // Disable thinking tokens on Gemini 2.5 Flash so summaries return in ~1-2s.
    if (/^gemini-2\.5-/i.test(model)) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(PER_MODEL_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: transcriptText }] }],
          generationConfig,
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        console.warn(
          `[MeetAt summary:gemini] ${model} failed (${res.status}):`,
          errBody.slice(0, 240)
        );
        // Stop trying alternate models on invalid API key / auth errors.
        if (res.status === 401 || res.status === 403) break;
        continue;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const parsed = parseJsonResponse(rawJson);
      if (!parsed) continue;

      return {
        overview:
          typeof parsed.overview === "string" && parsed.overview.trim()
            ? parsed.overview.trim().slice(0, 2000)
            : "Meeting summary ready.",
        highlights: cleanStringList(parsed.highlights, 6),
        actionItems: cleanStringList(parsed.actionItems, 6),
        provider: model,
        latencyMs: Date.now() - startedAt,
        language: targetLanguage,
      };
    } catch (err) {
      console.warn(
        `[MeetAt summary:gemini] ${model} request error:`,
        err instanceof Error ? err.message : String(err)
      );
      continue;
    }
  }

  return null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ roomCode: string }> }
) {
  const startedAt = Date.now();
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

    let body: { transcript?: unknown; room?: unknown; language?: unknown };
    try {
      body = JSON.parse(rawText) as {
        transcript?: unknown;
        room?: unknown;
        language?: unknown;
      };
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

    const targetLanguage =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().slice(0, 24)
        : "auto";

    const transcriptText = lines.map((l) => `${l.speaker}: ${l.text}`).join("\n");
    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    const aiResult = geminiKey
      ? await generateWithGemini(geminiKey, transcriptText, targetLanguage, startedAt)
      : null;

    const result =
      aiResult ?? buildExtractiveSummary(lines, targetLanguage, startedAt);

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
      detail: `Summarized ${lines.length} transcript lines using ${result.provider} (${result.latencyMs}ms)`,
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
