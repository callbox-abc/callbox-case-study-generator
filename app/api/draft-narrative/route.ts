import { NextRequest, NextResponse } from "next/server";
import { normalizeRevamp } from "@/lib/revamp";
import { draftNarrative, hasDraftData } from "@/lib/draftNarrative";

// Drafts the EMPTY narrative fields of a case study from the sheet's own data (CallboxOne
// numbers, seniority mix, channel mix, quarters, funnel, plus any writer text already there).
// The prompt and model calls live in lib/draftNarrative.ts; the guards in lib/narrative.ts.

// Gemini 3.1 Pro thinks before answering (up to ~3 minutes), plus time for the Flash fallback.
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "GEMINI_API_KEY is not set on the server." }, { status: 500 });

  let body: { sheet?: unknown; sourceText?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const sheet = normalizeRevamp(body.sheet);
  const sourceText = String(body.sourceText || "");
  if (!hasDraftData(sheet, sourceText)) {
    return NextResponse.json(
      { error: "There's no data to draft from yet. Import from CallboxOne or upload a draft first." },
      { status: 400 }
    );
  }

  try {
    const { next, drafted, droppedSentences, droppedDetails, model, fallbackReason } = await draftNarrative(sheet, sourceText);
    return NextResponse.json({ sheet: next, drafted, droppedSentences, droppedDetails, model, fallbackReason });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Drafting failed." }, { status: 502 });
  }
}
