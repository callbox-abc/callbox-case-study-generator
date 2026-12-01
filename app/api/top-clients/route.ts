import { NextResponse } from "next/server";
import { readSnapshot } from "@/lib/topClients";
import { readAutoDraft } from "@/lib/autoDraft";

// The import panel's "Most active clients": reads the weekly snapshot only, plus the state of its
// Case Study of the Week auto-draft. It never calls CallboxOne or HubSpot; the snapshot is built
// by the cron job (app/api/cron/top-clients).
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await readSnapshot();
    const autoDraft = data.snapshot ? await readAutoDraft(data.snapshot.cycle) : null;
    return NextResponse.json({ ...data, autoDraft });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Could not read the clients snapshot." }, { status: 500 });
  }
}
