// Shared by the weekly job's cron routes (app/api/cron/top-clients, .../resume, app/api/cron/featured).
import { NextRequest, NextResponse } from "next/server";
import { runStep } from "@/lib/topClients";
import { claimAutoDraft, cronOrigin, runAutoDraftStep } from "@/lib/autoDraft";

// Only Vercel Schedules (and the job itself) carry the secret: "Authorization: Bearer <CRON_SECRET>".
export const cronAuthorized = (req: NextRequest) => {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.get("authorization") === `Bearer ${secret}`;
};

// Starts the next step in its own function run. The request is sent and then let go: the next
// step keeps running on its own, and the resume cron catches a chain that broke.
async function startNext(req: NextRequest, path: string, cycle: string) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = host ? `https://${host}` : req.nextUrl.origin;
  await fetch(`${base}${path}?cycle=${encodeURIComponent(cycle)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}

export async function stepAndContinue(req: NextRequest, cycle: string) {
  const result = await runStep(cycle);
  if (!result.done) await startNext(req, "/api/cron/top-clients", cycle);
  // The week's snapshot is out: draft its Case Study of the Week (lib/autoDraft.ts). A week with no
  // pick, or WordPress not configured, just doesn't start one.
  else if (result.phase === "done") {
    const started = await claimAutoDraft(cycle).catch((e) => {
      console.error("auto-draft not started:", e instanceof Error ? e.message : e);
      return false;
    });
    if (started) await startNext(req, "/api/cron/featured", cycle);
  }
  return NextResponse.json({ cycle, ...result });
}

// One step of the week's auto-draft, then the next one in its own run.
export async function autoDraftAndContinue(req: NextRequest, cycle: string) {
  const result = await runAutoDraftStep(cycle, cronOrigin(req.nextUrl.origin));
  if (!result.done) await startNext(req, "/api/cron/featured", cycle);
  return NextResponse.json({ cycle, autoDraft: result });
}
