import { NextRequest, NextResponse } from "next/server";
import { autoDraftAndContinue, cronAuthorized } from "@/lib/cronJob";
import { jobCycle } from "@/lib/topClients";

// The Case Study of the Week auto-draft chain (lib/autoDraft.ts), started by the weekly job when
// its snapshot is published. Each POST runs one step (AI draft, image, WordPress page, PDF) and
// starts the next. The resume schedule picks up a chain that broke.
// Access: only with "Authorization: Bearer <CRON_SECRET>"; see proxy.ts.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const cycle = req.nextUrl.searchParams.get("cycle") || "";
  if (cycle !== jobCycle()) return NextResponse.json({ cycle, skipped: "Not this week's draft." });
  try {
    return await autoDraftAndContinue(req, cycle);
  } catch (err: any) {
    return NextResponse.json({ cycle, error: err?.message || "Auto-draft step failed." }, { status: 500 });
  }
}
