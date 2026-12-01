// Case Study of the Week auto-draft (James, 2026-12-01): after the Monday job picks the week's
// client (lib/caseStudyOfWeek.ts), the case study is drafted and sent to WordPress with no one
// clicking anything:
//   sheet  the saved import -> sheet (lib/sheetFromImport.ts) -> AI draft of every empty field,
//          SEO included (lib/draftNarrative.ts) -> sentences with numbers CallboxOne doesn't back
//          are removed (lib/truthCheck.ts) -> saved as the client's unreviewed sheet
//   image  Gemini illustration in the Callbox frame -> Media Library (lib/featuredImage.ts)
//   cms    WordPress draft page: ACF fields, Yoast SEO, featured image (lib/wordpress.ts)
//   pdf    the sheet printed by headless Chrome (lib/pdf.ts) -> Media Library -> the page's General
//          asset field (general.cbAsset, the field the live Download button reads)
// Fields no data backs stay empty and are listed for the team (no guessing). A failed image or PDF
// is noted and the rest still runs; a failed sheet or page stops the draft.
//
// One step per function run, state in Supabase (app_cache), like the weekly job: the cron chain
// (app/api/cron/featured) or the "Draft it now" button (app/api/featured/draft) runs the steps.

import { sendDraftEmail } from "@/lib/notifyEmail";
import { leftEmpty, type AutoDraftPhase, type AutoDraftView } from "@/lib/caseStudyOfWeek";
import { draftNarrative } from "@/lib/draftNarrative";
import { makeFeaturedImage } from "@/lib/featuredImage";
import { renderSheetPdf } from "@/lib/pdf";
import { attachDraft, detachDraft, getRecent, saveSheet } from "@/lib/recentClients";
import { recentKey } from "@/lib/recentKey";
import { normalizeRevamp, pdfFileName, type RevampCaseStudy } from "@/lib/revamp";
import { sheetFromStored } from "@/lib/sheetFromImport";
import { createServiceClient } from "@/lib/supabase/server";
import { readSnapshot, type TopClient } from "@/lib/topClients";
import { findUnbackedNumbers, removeFindings } from "@/lib/truthCheck";
import { deleteMedia, mediaExists, pageDeleted, publicAssetUrl, saveDraftPage, setFeaturedImage, uploadMedia, wpConfig } from "@/lib/wordpress";

const TABLE = "app_cache";
const stateKey = (cycle: string) => `case-study-of-the-week:draft:${cycle}`;
const MAX_TRIES = 2; // per phase
// A new name for every image upload (short time code at the end). WordPress reuses a file name once
// its file is deleted, and the CMS cache keeps serving the deleted file at that URL: a fixed name
// made a new image show up as the old one.
const imageFileName = (sheet: RevampCaseStudy) => `${pdfFileName(sheet)}-featured-${Date.now().toString(36)}.webp`;
const SEO_LABELS = ["SEO title", "Meta description", "Focus keyword", "URL slug"]; // as lib/narrative.ts names them
const LEASE_MS = 320_000; // longer than one function run (300s)

type State = {
  clientAccountId: number;
  name: string;
  key: string;
  phase: AutoDraftPhase;
  tries: number;
  sheet: RevampCaseStudy | null;
  drafted: string[];
  leftEmpty: string[];
  image: { id: number; url: string } | null;
  cmsDraft: { id: number; editLink: string } | null;
  pdf: { id: number; url: string } | null;
  notes: string[];
  error: string | null;
  leaseUntil: number;
  // When the "draft is ready" email went out (lib/notifyEmail.ts). Sent once per week: a run
  // again or a remade image doesn't send it again.
  emailedAt?: string | null;
};

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 400);

function db() {
  const c = createServiceClient();
  if (!c) throw new Error("Supabase is not configured: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel.");
  return c;
}

async function load(cycle: string): Promise<{ status: string; state: State; updatedAt: string } | null> {
  const { data, error } = await db().from(TABLE).select("status, payload, updated_at").eq("key", stateKey(cycle)).maybeSingle();
  if (error) throw new Error(`Supabase: ${error.message}`);
  return data ? { status: data.status, state: data.payload as State, updatedAt: data.updated_at } : null;
}

async function save(cycle: string, state: State, status: string) {
  const { error } = await db()
    .from(TABLE)
    .update({ status, payload: state, updated_at: new Date().toISOString() })
    .eq("key", stateKey(cycle));
  if (error) throw new Error(`Supabase: ${error.message}`);
}

const view = (cycle: string, row: { status: string; state: State; updatedAt: string }): AutoDraftView => ({
  cycle,
  clientAccountId: row.state.clientAccountId,
  status: row.status === "done" || row.status === "failed" ? row.status : "running",
  phase: row.state.phase,
  key: row.state.key,
  cmsDraft: row.state.cmsDraft,
  image: row.state.image,
  // The card links the PDF on www, like the Asset URL field (stored state keeps the upload's URL).
  pdf: row.state.pdf ? { ...row.state.pdf, url: publicAssetUrl(row.state.pdf.url) } : null,
  leftEmpty: row.state.leftEmpty,
  notes: row.state.notes,
  error: row.state.error,
  updatedAt: row.updatedAt,
  emailedAt: row.state.emailedAt ?? null,
});

// The card's view. A finished draft's WordPress page is checked each time: if someone deleted it in
// wp-admin (gone or in the Trash), its link is dropped here and from Recently imported clients, and
// the card says so; the next run creates a new draft. If WordPress can't be asked, nothing changes.
export async function readAutoDraft(cycle: string): Promise<AutoDraftView | null> {
  const row = await load(cycle).catch(() => null);
  if (!row) return null;
  const st = row.state;
  if (row.status === "done" && st.cmsDraft && st.leaseUntil < Date.now() && (await pageDeleted(st.cmsDraft.id)) === true) {
    const gone = st.cmsDraft.id;
    st.cmsDraft = null;
    st.notes = [...st.notes.filter((n) => !/had been deleted|was deleted in WordPress/.test(n)), `WordPress draft #${gone} was deleted in WordPress. Use "Create a new draft" to make it again.`];
    await save(cycle, st, "done").catch(() => {});
    await detachDraft(st.key, gone).catch(() => {});
  }
  return view(cycle, { ...row, state: st });
}

// The week's pick, from the published snapshot.
async function weekPick(cycle: string): Promise<TopClient> {
  const { snapshot } = await readSnapshot();
  if (!snapshot || snapshot.cycle !== cycle) throw new Error(`No published snapshot for the week of ${cycle}.`);
  const id = snapshot.featured?.clientAccountId ?? null;
  const pick = id === null ? undefined : snapshot.clients.find((c) => c.campaign.clientAccountId === id);
  if (!pick) throw new Error("This week has no Case Study of the Week.");
  return pick;
}

// Starts this week's auto-draft. False when it already started (the row is the lock).
export async function claimAutoDraft(cycle: string): Promise<boolean> {
  if (!wpConfig()) throw new Error("WordPress is not configured (MAINSITE_URL, MAIN_CLIENT_USERNAME, MAIN_CLIENT_PASSWORD).");
  const pick = await weekPick(cycle);
  const state: State = {
    clientAccountId: pick.campaign.clientAccountId,
    name: pick.name,
    key: recentKey(pick.campaign.clientAccountId, pick.company?.companyId),
    phase: "sheet",
    tries: 0,
    sheet: null,
    drafted: [],
    leftEmpty: [],
    image: null,
    cmsDraft: null,
    pdf: null,
    notes: [],
    error: null,
    leaseUntil: 0,
  };
  const { error } = await db().from(TABLE).insert({ key: stateKey(cycle), cycle, status: "running", payload: state });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(`Supabase: ${error.message}`);
}

// Starts again after a failure: keeps what was done (sheet, image, page) and retries from the
// phase that failed.
export async function retryAutoDraft(cycle: string): Promise<boolean> {
  const row = await load(cycle);
  if (!row || row.status !== "failed") return false;
  await save(cycle, { ...row.state, tries: 0, error: null, leaseUntil: 0 }, "running");
  return true;
}

// "Fill SEO and PDF" on a finished draft that is missing either: runs the steps again on the same
// WordPress draft, keeping its image. The saved sheet's empty fields are filled (on a reviewed
// sheet, only SEO), the page is updated from the sheet, and a new PDF replaces any earlier one.
export async function rerunAutoDraft(cycle: string): Promise<boolean> {
  const row = await load(cycle);
  if (!row || row.status !== "done") return false;
  await save(cycle, { ...row.state, phase: "sheet", tries: 0, error: null, notes: [], leaseUntil: 0 }, "running");
  return true;
}

// "Send email" on a finished draft: sends the "draft is ready" email now, also when it already went
// out (e.g. to check it, or after the recipients changed).
export async function emailNow(cycle: string): Promise<void> {
  const row = await load(cycle);
  if (!row || row.status !== "done" || !row.state.cmsDraft) throw new Error("There is no finished auto-draft this week to email about.");
  const st = row.state;
  st.emailedAt = null;
  await emailTeam(st, cycle);
  await save(cycle, st, "done");
  if (!st.emailedAt) throw new Error(st.notes.find((n) => n.startsWith("No email sent"))?.replace(/^No email sent: /, "") || "The email was not sent.");
}

// "Remake image" on a finished draft: a new featured image from the saved sheet, set on the same
// WordPress draft (only the image changes there), and the old image removed from the Media Library.
export async function remakeImage(cycle: string): Promise<void> {
  const row = await load(cycle);
  if (!row || row.status !== "done" || !row.state.cmsDraft) throw new Error("There is no finished auto-draft this week to change the image of.");
  const st = row.state;
  if (st.leaseUntil > Date.now()) throw new Error("Another step is running.");
  await save(cycle, { ...st, leaseUntil: Date.now() + LEASE_MS }, "done");
  try {
    const sheet = normalizeRevamp(st.sheet);
    const img = await makeFeaturedImage(sheet);
    const uploaded = await uploadMedia(img.bytes, imageFileName(sheet), "image/webp", { title: sheet.headline, altText: img.alt });
    await setFeaturedImage(st.cmsDraft!.id, uploaded.id);
    const old = st.image;
    st.image = uploaded;
    st.notes = st.notes.filter((n) => !n.startsWith("No featured image"));
    // The old image was this app's own upload; once replaced, it's removed.
    if (old && old.id !== uploaded.id && !(await deleteMedia(old.id).catch(() => false))) {
      st.notes.push(`The old featured image (#${old.id}) could not be deleted from the Media Library; remove it by hand.`);
    }
  } finally {
    st.leaseUntil = 0;
    await save(cycle, st, "done");
  }
}

/* ---------------------------------- phases ---------------------------------- */

async function phaseSheet(st: State, cycle: string) {
  const pick = await weekPick(cycle);
  if (pick.campaign.clientAccountId !== st.clientAccountId) throw new Error("The week's pick changed since the draft started.");
  if (!pick.stored?.callboxone) throw new Error(`No CallboxOne numbers for ${pick.campaign.campaignName} in this week's snapshot.`);
  // A sheet already saved for this client (the team's, or this draft's own from an attempt that ran
  // out of time) is built on, never replaced: the AI only fills its empty fields, as in the editor.
  // A reviewed sheet keeps every reviewed field as it is; the AI only fills its empty SEO fields
  // (a sheet reviewed before SEO existed has none), which then need a review.
  const saved = (await getRecent(st.key))?.sheet ?? null;
  if (saved?.reviewed) {
    let sheet = normalizeRevamp(saved.data);
    let seoDrafted: string[] = [];
    if (!sheet.seo.title || !sheet.seo.metaDescription || !sheet.seo.focusKeyword || !sheet.seo.slug) {
      const res = await draftNarrative(sheet);
      seoDrafted = res.drafted.filter((l) => SEO_LABELS.includes(l));
      sheet = { ...sheet, seo: res.next.seo };
    }
    st.sheet = sheet;
    st.drafted = seoDrafted;
    st.leftEmpty = leftEmpty(sheet);
    st.notes.push(
      `Used the reviewed sheet saved ${saved.savedAt.slice(0, 10)} as it is` +
        (seoDrafted.length ? `; the AI only filled its empty SEO fields (${seoDrafted.join(", ")}): review them.` : " (no AI changes).")
    );
    if (seoDrafted.length) {
      await saveSheet({
        key: st.key,
        sheet,
        reviewed: false, // new AI text needs a review, as in the editor
        aiDrafted: seoDrafted,
        campaign: pick.campaign,
        client: pick.company,
        stored: pick.stored,
      });
    }
    st.phase = "image";
    return;
  }
  const base = saved ? normalizeRevamp(saved.data) : sheetFromStored(pick.stored);
  if (saved) st.notes.push(`Started from the sheet saved ${saved.savedAt.slice(0, 10)}: only its empty fields were drafted.`);
  const res = await draftNarrative(base);
  // CallboxOne is the source of truth: any sentence with a number it doesn't back is removed.
  const unbacked = findUnbackedNumbers(res.next);
  const sheet = unbacked.length ? removeFindings(res.next, unbacked) : res.next;
  st.sheet = sheet;
  st.drafted = res.drafted;
  st.leftEmpty = leftEmpty(sheet);
  st.notes.push(
    `AI drafted ${res.drafted.length} field${res.drafted.length === 1 ? "" : "s"} with ${res.model}${res.fallbackReason ? " (fallback model)" : ""}.` +
      (res.droppedSentences ? ` The checks removed ${res.droppedSentences} sentence${res.droppedSentences === 1 ? "" : "s"}.` : "") +
      (unbacked.length ? ` ${unbacked.length} sentence${unbacked.length === 1 ? "" : "s"} with numbers CallboxOne doesn't back removed.` : "")
  );
  await saveSheet({
    key: st.key,
    sheet,
    reviewed: false,
    // Fields the AI wrote earlier and nobody reviewed yet stay on the review list.
    aiDrafted: Array.from(new Set([...(saved?.aiDrafted ?? []), ...res.drafted])),
    campaign: pick.campaign,
    client: pick.company,
    stored: pick.stored,
  });
  st.phase = "image";
}

async function phaseImage(st: State) {
  const sheet = normalizeRevamp(st.sheet);
  // A run again keeps the image it already has (Remake image replaces it), unless someone deleted
  // it from the Media Library: then a new one is made.
  if (st.image && (await mediaExists(st.image.id))) {
    st.phase = "cms";
    return;
  }
  st.image = null;
  try {
    const img = await makeFeaturedImage(sheet);
    const name = imageFileName(sheet);
    st.image = await uploadMedia(img.bytes, name, "image/webp", { title: sheet.headline, altText: img.alt });
  } catch (e) {
    if (st.tries + 1 < MAX_TRIES) throw e; // try once more
    st.notes.push(`No featured image: ${msg(e)} Add one in WordPress.`);
  }
  st.phase = "cms";
}

async function phaseCms(st: State) {
  const sheet = normalizeRevamp(st.sheet);
  const page = await saveDraftPage(sheet, { pageId: st.cmsDraft?.id ?? null, featuredMedia: st.image?.id ?? null });
  st.cmsDraft = { id: page.id, editLink: page.editLink };
  await attachDraft(st.key, page.id, page.editLink);
  if (page.replacedPageId) st.notes.push(`WordPress draft #${page.replacedPageId} had been deleted, so a new draft (#${page.id}) was created.`);
  if (page.missingSeoKeys.length) st.notes.push("WordPress did not store the SEO fields: install the REST meta snippet on the CMS (see the README).");
  if (page.missingAcfKeys.length) st.notes.push(`WordPress did not store these ACF fields: ${page.missingAcfKeys.join(", ")}.`);
  st.phase = "pdf";
}

async function phasePdf(st: State, origin: string) {
  const sheet = normalizeRevamp(st.sheet);
  try {
    const bytes = await renderSheetPdf(origin, st.key);
    const old = st.pdf;
    st.pdf = await uploadMedia(bytes, `${pdfFileName(sheet)}.pdf`, "application/pdf", { title: sheet.headline, postId: st.cmsDraft?.id ?? null });
    // A run again replaces this app's earlier PDF.
    if (old && old.id !== st.pdf.id) await deleteMedia(old.id).catch(() => false);
    const page = await saveDraftPage(sheet, { pageId: st.cmsDraft?.id ?? null, pdf: st.pdf });
    const f = page.pdfField;
    if (f && !f.stored) {
      st.notes.push(
        `The PDF is in the Media Library (${publicAssetUrl(st.pdf.url)}) but the page's General asset field (${f.field}) didn't take it: ` +
          (f.assetLikeKeys.length
            ? `set WP_PDF_ACF_FIELD to one of ${f.assetLikeKeys.join(", ")}.`
            : "in ACF, open the General field group and turn on Settings > Show in REST API, and make sure its location rules include the revamp template. Or paste the link into Asset URL by hand.")
      );
    }
  } catch (e) {
    if (st.tries + 1 < MAX_TRIES) throw e;
    st.notes.push(`No PDF: ${msg(e)} Download it from the editor and upload it by hand.`);
  }
  st.phase = "done";
}

// The "draft is ready" email. A failure is noted on the card; the draft itself is done either way.
async function emailTeam(st: State, cycle: string) {
  const sheet = normalizeRevamp(st.sheet);
  try {
    const to = await sendDraftEmail({
      title: sheet.headline,
      description: sheet.dek || sheet.seo.metaDescription,
      editUrl: st.cmsDraft!.editLink,
      imageUrl: st.image?.url ?? null,
      cycle,
      leftEmpty: st.leftEmpty.length,
    });
    st.emailedAt = new Date().toISOString();
    st.notes = st.notes.filter((n) => !n.startsWith("No email"));
    st.notes.push(`Emailed ${to.join(", ")}.`);
  } catch (e) {
    st.notes = st.notes.filter((n) => !n.startsWith("No email"));
    st.notes.push(`No email sent: ${msg(e)}`);
  }
}

/* ----------------------------------- steps ----------------------------------- */

// Runs one phase. Returns whether the draft is finished (or can't continue).
export async function runAutoDraftStep(cycle: string, origin: string): Promise<{ done: boolean; phase: string; error?: string }> {
  const row = await load(cycle);
  if (!row) return { done: true, phase: "none", error: "No auto-draft for this week." };
  if (row.status !== "running") return { done: true, phase: row.status };
  const st = row.state;
  if (st.leaseUntil > Date.now()) return { done: true, phase: st.phase, error: "Another step is running." };
  st.leaseUntil = Date.now() + LEASE_MS;
  await save(cycle, st, "running");

  const before = st.phase;
  try {
    if (st.phase === "sheet") await phaseSheet(st, cycle);
    else if (st.phase === "image") await phaseImage(st);
    else if (st.phase === "cms") await phaseCms(st);
    else if (st.phase === "pdf") await phasePdf(st, origin);
    st.tries = 0;
  } catch (e) {
    st.tries += 1;
    st.error = msg(e);
  }
  st.leaseUntil = 0;

  if (st.phase === "done") {
    st.error = null;
    if (!st.emailedAt && st.cmsDraft) await emailTeam(st, cycle);
    await save(cycle, st, "done");
    return { done: true, phase: "done" };
  }
  if (st.phase === before && st.tries >= MAX_TRIES) {
    await save(cycle, st, "failed");
    return { done: true, phase: st.phase, error: st.error ?? undefined };
  }
  await save(cycle, st, "running");
  return { done: false, phase: st.phase };
}

// A draft whose chain broke (no step for 10 minutes) can be picked up again by the resume cron.
export async function autoDraftStalled(cycle: string): Promise<boolean> {
  const row = await load(cycle).catch(() => null);
  if (!row || row.status !== "running") return false;
  return row.state.leaseUntil < Date.now() && Date.now() - Date.parse(row.updatedAt) > 10 * 60_000;
}

// Where the cron's PDF step opens the print page: the production domain (the schedules run there).
export const cronOrigin = (fallback: string) =>
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : fallback;
