import { NextRequest, NextResponse } from "next/server";
import { guardApiRequest } from "@/lib/security/guard";
import { getCurrentUserRecord } from "@/lib/auth/session";
import { db } from "@/lib/store";

export const runtime = "nodejs";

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
    const { roomCode } = await context.params;
    const body = JSON.parse(rawText) as {
      transcript?: TranscriptLine[];
      room?: string;
    };
    const lines = (body.transcript ?? []).slice(-400);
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
        const parsed = JSON.parse(rawJson) as {
          overview?: string;
          highlights?: unknown;
          actionItems?: unknown;
        };
        result = {
          overview: parsed.overview || "Meeting summary ready.",
          highlights: Array.isArray(parsed.highlights)
            ? parsed.highlights.map(String)
            : [],
          actionItems: Array.isArray(parsed.actionItems)
            ? parsed.actionItems.map(String)
            : [],
          provider: model,
        };
      }
    }

    // Save summary to the signed-in user's archive automatically
    const user = await getCurrentUserRecord();
    let savedId: string | undefined;
    if (user) {
      const saved = await db.createSummary({
        hostId: user.id,
        roomCode: body.room || roomCode,
        title: `Summary · ${body.room || roomCode}`,
        overview: result.overview,
        highlights: result.highlights,
        actionItems: result.actionItems,
        transcriptText: transcriptText.slice(0, 12000),
        transcriptCount: lines.length,
        provider: result.provider,
      });
      savedId = saved.id;
      await db.logActivity({
        userId: user.id,
        category: "summary",
        action: "AI summary generated",
        detail: `Summarized ${lines.length} transcript lines using ${result.provider}`,
        roomCode: body.room || roomCode,
      });
      await db.createNotification({
        userId: user.id,
        type: "summary",
        title: `AI notes ready: ${body.room || roomCode}`,
        message: `${result.highlights.length} highlight(s) and ${result.actionItems.length} action item(s) saved to your dashboard.`,
        href: "/dashboard",
      });
    }

    return NextResponse.json({ summary: result, savedId });
  } catch (err) {
    console.error("AI summary error:", err);
    return NextResponse.json(
      { error: "Could not generate summary." },
      { status: 500 }
    );
  }
}
