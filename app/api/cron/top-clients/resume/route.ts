import { NextRequest, NextResponse } from "next/server";
import { isStalled, jobCycle } from "@/lib/topClients";
import { autoDraftStalled } from "@/lib/autoDraft";
import { autoDraftAndContinue, cronAuthorized, stepAndContinue } from "@/lib/cronJob";

// Mondays every 10 minutes, 08:00-10:59 PH (vercel.json): continues this week's job only if its
// chain stalled (no step for 10 minutes). Never starts a new job, so CallboxOne is still only
// asked once a week. Also continues the Case Study of the Week auto-draft if its chain stalled.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const cycle = jobCycle();
  try {
    if (await isStalled(cycle)) return await stepAndContinue(req, cycle);
    if (await autoDraftStalled(cycle)) return await autoDraftAndContinue(req, cycle);
    return NextResponse.json({ cycle, skipped: "Nothing to resume." });
  } catch (err: any) {
    return NextResponse.json({ cycle, error: err?.message || "Resume failed." }, { status: 500 });
  }
}
