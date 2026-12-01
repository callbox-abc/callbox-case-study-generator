import { NextRequest, NextResponse } from "next/server";
import { claimAutoDraft, emailNow, readAutoDraft, remakeImage, rerunAutoDraft, retryAutoDraft, runAutoDraftStep } from "@/lib/autoDraft";
import { readSnapshot } from "@/lib/topClients";

// "Draft it now" on the Case Study of the Week card: the same auto-draft the Monday job runs
// (lib/autoDraft.ts), started by hand, e.g. for a week whose pick came before the auto-draft
// existed, or to retry after a failure. Behind the app login (proxy.ts).
//   POST {action: "start"}  claims the week's draft (once) and runs its first step
//   POST {action: "step"}   runs the next step; the card calls it until the draft is done
//   POST {action: "retry"}  restarts a failed draft from the step that failed
//   POST {action: "image"}  remakes the featured image of a finished draft (only the image changes)
//   POST {action: "rerun"}  "Fill SEO and PDF": runs a finished draft's steps again, keeping its image
//   POST {action: "email"}  sends the "draft is ready" email now (lib/notifyEmail.ts)
// Each call runs at most one step (up to ~5 minutes for the AI draft).
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  try {
    const { snapshot } = await readSnapshot();
    if (!snapshot) return NextResponse.json({ error: "No weekly snapshot yet." }, { status: 409 });
    const cycle = snapshot.cycle;
    if (body.action === "email") {
      await emailNow(cycle);
      return NextResponse.json({ step: { done: true, phase: "done" }, autoDraft: await readAutoDraft(cycle) });
    }
    if (body.action === "image") {
      await remakeImage(cycle);
      return NextResponse.json({ step: { done: true, phase: "done" }, autoDraft: await readAutoDraft(cycle) });
    }
    if (body.action === "rerun") await rerunAutoDraft(cycle);
    else if (body.action === "start") await claimAutoDraft(cycle);
    else if (body.action === "retry") await retryAutoDraft(cycle);
    else if (body.action !== "step") return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    const step = await runAutoDraftStep(cycle, req.nextUrl.origin);
    return NextResponse.json({ step, autoDraft: await readAutoDraft(cycle) });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Auto-draft failed." }, { status: 500 });
  }
}
