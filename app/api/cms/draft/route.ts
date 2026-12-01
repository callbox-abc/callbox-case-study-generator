import { NextRequest, NextResponse } from "next/server";
import { normalizeRevamp } from "@/lib/revamp";
import { WpError, saveDraftPage, wpConfig } from "@/lib/wordpress";

// Send to CMS: creates (or updates) a WordPress DRAFT page using the "Case Study: Revamp" template,
// with its ACF fields and Yoast SEO fields. Never publishes. The WordPress calls and the env they
// need are in lib/wordpress.ts.

export async function POST(req: NextRequest) {
  if (!wpConfig()) {
    return NextResponse.json(
      { error: "WordPress is not configured. Set MAINSITE_URL, MAIN_CLIENT_USERNAME and MAIN_CLIENT_PASSWORD in Vercel and redeploy." },
      { status: 500 }
    );
  }

  let body: { revamp?: unknown; pageId?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const revamp = normalizeRevamp(body.revamp);
  if (!revamp.headline) {
    return NextResponse.json({ error: "A headline is required before sending to the CMS." }, { status: 400 });
  }
  const pageId = Number.isInteger(body.pageId) && (body.pageId as number) > 0 ? (body.pageId as number) : null;

  try {
    return NextResponse.json(await saveDraftPage(revamp, { pageId }));
  } catch (e) {
    if (e instanceof WpError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    return NextResponse.json({ error: e instanceof Error ? e.message : "Sending to the CMS failed." }, { status: 502 });
  }
}
