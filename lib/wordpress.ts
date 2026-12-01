// WordPress (cms.callboxinc.com) over the REST API: case study DRAFT pages and Media Library
// uploads ("Callbox Media"). Used by Send to CMS (app/api/cms/draft) and the weekly Case Study of
// the Week auto-draft (lib/autoDraft.ts). Never publishes: pages are always "draft", and an
// existing page is only updated while it is still a draft.
//
// Env (Vercel, server-only):
//   MAINSITE_URL          WordPress backend base URL (https://cms.callboxinc.com)
//   MAIN_CLIENT_USERNAME  WordPress user that owns the Application Password (needs edit_pages
//                         and upload_files: an Editor or Administrator)
//   MAIN_CLIENT_PASSWORD  Application Password for that user
//   PUBLIC_SITE_URL (optional) public site base for asset links, default https://www.callboxinc.com
//   WP_REVAMP_TEMPLATE (optional) template file, default "template-case-study-revamp.php"
//   WP_CASE_STUDY_PARENT_ID (optional) parent page id for case studies. Without it, the parent is
//     looked up: the page titled PARENT_TITLE, else the page with slug "case-studies".

import { pageSlug, toAcfPayload, toYoastMeta, type RevampCaseStudy } from "@/lib/revamp";

const PARENT_TITLE = "Callbox Lead Generation Success Stories";
// The case study PDF goes in the "General" field group's asset field (GraphQL general.cbAsset), the
// field the live case study pages' Download button reads. Over REST, ACF lists fields by their
// field name; override with WP_PDF_ACF_FIELD if it isn't cb_asset.
export const pdfAcfField = () => process.env.WP_PDF_ACF_FIELD || "cb_asset";

export class WpError extends Error {
  constructor(message: string, readonly status = 502, readonly code?: string) {
    super(message);
  }
}

type Wp = { base: string; auth: string };

export function wpConfig(): Wp | null {
  const base = (process.env.MAINSITE_URL || "").replace(/\/+$/, "");
  const user = process.env.MAIN_CLIENT_USERNAME || "";
  const pass = process.env.MAIN_CLIENT_PASSWORD || "";
  if (!base || !user || !pass) return null;
  return { base, auth: "Basic " + Buffer.from(`${user}:${pass}`).toString("base64") };
}

function requireWp(): Wp {
  const wp = wpConfig();
  if (!wp) throw new WpError("WordPress is not configured. Set MAINSITE_URL, MAIN_CLIENT_USERNAME and MAIN_CLIENT_PASSWORD in Vercel and redeploy.", 500);
  return wp;
}

const decode = (t: string) =>
  t.replace(/&#8211;/g, "–").replace(/&#8217;/g, "’").replace(/&amp;/g, "&").replace(/&#038;/g, "&").trim();

let parentCache: { id: number; title: string } | null = null;

// Every case study draft goes under the success stories hub page.
async function findParent(wp: Wp): Promise<{ id: number; title: string } | null> {
  const fromEnv = Number(process.env.WP_CASE_STUDY_PARENT_ID);
  if (Number.isInteger(fromEnv) && fromEnv > 0) return { id: fromEnv, title: `page ${fromEnv}` };
  if (parentCache) return parentCache;
  const pick = async (query: string, match: (p: any) => boolean) => {
    const res = await fetch(`${wp.base}/wp-json/wp/v2/pages?${query}&_fields=id,title,slug&per_page=20`, { headers: { Authorization: wp.auth } });
    if (!res.ok) return null;
    const list = await res.json().catch(() => []);
    const hit = Array.isArray(list) ? list.find(match) : null;
    return hit ? { id: Number(hit.id), title: decode(String(hit.title?.rendered || "")) } : null;
  };
  parentCache =
    (await pick(`search=${encodeURIComponent(PARENT_TITLE)}`, (p) => decode(String(p?.title?.rendered || "")).toLowerCase() === PARENT_TITLE.toLowerCase())) ??
    (await pick("slug=case-studies", (p) => p?.slug === "case-studies"));
  return parentCache;
}

export type DraftPageResult = {
  id: number;
  status: string;
  template: string;
  editLink: string;
  missingAcfKeys: string[];
  // Yoast keys WordPress did not store: the REST meta snippet is not installed on the CMS yet.
  missingSeoKeys: string[];
  // Only when a PDF was sent: whether the General asset field took it, and how.
  pdfField?: { field: string; stored: boolean; as: "url" | "attachment" | null; assetLikeKeys: string[] };
  // The draft that was asked for had been deleted in wp-admin (gone or in the Trash): this is its id,
  // and `id` is the new draft created instead.
  replacedPageId: number | null;
  // "set": placed under the hub page now; "kept": the draft already had a parent; "notFound":
  // no hub page was found, so the draft has no parent.
  parent: { status: "set"; id: number; title: string } | { status: "kept"; id: number } | { status: "notFound" };
};

// A Media Library URL as the public site serves it: the CMS host (MAINSITE_URL) swapped for the
// public site (James, 2026-12-02: the Asset URL in the CMS must be www, not cms). The live site
// serves /wp-content/uploads/ from www (checked 2026-12-02). Other URLs are left as they are.
export function publicAssetUrl(url: string): string {
  const cms = (process.env.MAINSITE_URL || "").replace(/\/+$/, "");
  const site = (process.env.PUBLIC_SITE_URL || "https://www.callboxinc.com").replace(/\/+$/, "");
  try {
    const u = new URL(url);
    if (!cms || u.host !== new URL(cms).host) return url;
    const s = new URL(site);
    u.protocol = s.protocol;
    u.host = s.host;
    return u.toString();
  } catch {
    return url;
  }
}

// How the PDF goes into the asset field, from what the field holds now: a text or URL field reads
// as a string (send the Media Library URL); a File field reads as false, an id or an object (send
// the attachment id).
export function pdfFieldValue(current: unknown, pdf: { id: number; url: string }): { as: "url" | "attachment"; value: string | number } {
  // cb_asset is a URL field (confirmed in wp-admin, 2026-12-01). A field the page doesn't show over
  // REST (undefined) or an empty one (null) is sent the URL; saveDraftPage reports whether it stuck,
  // and retries with the attachment id if WordPress rejects a URL (a File field).
  return typeof current === "string" || current === null || current === undefined
    ? { as: "url", value: publicAssetUrl(pdf.url) }
    : { as: "attachment", value: pdf.id };
}

// Creates (or updates, while still a draft) the case study page with its ACF fields, Yoast SEO
// fields, and optionally its featured image (attachment id) and PDF (Media Library upload).
export async function saveDraftPage(
  revamp: RevampCaseStudy,
  opts: { pageId?: number | null; featuredMedia?: number | null; pdf?: { id: number; url: string } | null } = {}
): Promise<DraftPageResult> {
  const wp = requireWp();
  if (!revamp.headline) throw new WpError("A headline is required before sending to the CMS.", 400);
  const headers = { "Content-Type": "application/json", Authorization: wp.auth };
  let pageId = opts.pageId && opts.pageId > 0 ? opts.pageId : null;
  let replacedPageId: number | null = null;

  // Only ever touch a page that is still a draft. A draft someone deleted in wp-admin (gone, or in
  // the Trash) is not brought back: a new draft is created instead and the caller gets its id.
  let existingParent = 0;
  let existingAcf: Record<string, unknown> = {};
  if (pageId) {
    const check = await fetch(`${wp.base}/wp-json/wp/v2/pages/${pageId}?context=edit&_fields=id,status,parent,acf`, { headers });
    if (check.status === 404 || check.status === 410) {
      replacedPageId = pageId;
      pageId = null;
    } else {
      if (!check.ok) throw new WpError(`Could not load page ${pageId} (HTTP ${check.status}).`);
      const existing = await check.json();
      if (existing.status === "trash") {
        replacedPageId = pageId;
        pageId = null;
      } else {
        if (existing.status !== "draft") throw new WpError(`Page ${pageId} is "${existing.status}", not a draft. Edit it in wp-admin instead.`, 409);
        existingParent = Number(existing.parent) || 0;
        if (existing.acf && typeof existing.acf === "object" && !Array.isArray(existing.acf)) existingAcf = existing.acf;
      }
    }
  }

  const acf: Record<string, unknown> = toAcfPayload(revamp);
  const pdfKey = pdfAcfField();
  let pdfValue = opts.pdf ? pdfFieldValue(existingAcf[pdfKey], opts.pdf) : null;
  if (pdfValue) acf[pdfKey] = pdfValue.value;
  const meta = revamp.unbranded ? {} : toYoastMeta(revamp);
  const payload: Record<string, unknown> = {
    title: revamp.headline,
    // Short slug, never the whole headline (WordPress makes one from the title when none is sent).
    ...(pageSlug(revamp) ? { slug: pageSlug(revamp) } : {}),
    status: "draft",
    template: process.env.WP_REVAMP_TEMPLATE || "template-case-study-revamp.php",
    acf,
    ...(Object.keys(meta).length ? { meta } : {}),
    ...(opts.featuredMedia ? { featured_media: opts.featuredMedia } : {}),
  };
  // New drafts, and drafts that still have no parent, go under the success stories page. A parent
  // an editor picked by hand in wp-admin is left alone.
  const parent = existingParent ? null : await findParent(wp).catch(() => null);
  if (parent) payload.parent = parent.id;

  const url = pageId ? `${wp.base}/wp-json/wp/v2/pages/${pageId}` : `${wp.base}/wp-json/wp/v2/pages`;
  let res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
  let json: any = await res.json().catch(() => ({}));
  let seoRejected = false;
  // Without the REST meta snippet, WordPress rejects unknown meta keys: save without them and
  // report the SEO fields as not stored, rather than failing the whole draft.
  if (!res.ok && payload.meta && /meta/i.test(`${json?.code} ${json?.message}`)) {
    delete payload.meta;
    seoRejected = true;
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
    json = await res.json().catch(() => ({}));
  }
  // A File field rejects a URL: send the attachment id instead.
  if (!res.ok && opts.pdf && pdfValue?.as === "url" && json?.code === "rest_invalid_param") {
    pdfValue = { as: "attachment", value: opts.pdf.id };
    (payload.acf as Record<string, unknown>)[pdfKey] = opts.pdf.id;
    res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
    json = await res.json().catch(() => ({}));
  }
  if (!res.ok) throw new WpError(json?.message || `WordPress returned HTTP ${res.status}.`, 502, json?.code);

  // Report fields WordPress did not store, so a mapping mismatch is visible immediately.
  const storedAcf = json?.acf && typeof json.acf === "object" ? Object.keys(json.acf) : [];
  const storedMeta = json?.meta && typeof json.meta === "object" && !Array.isArray(json.meta) ? json.meta : {};
  return {
    id: json.id,
    status: json.status,
    template: json.template,
    editLink: `${wp.base}/wp-admin/post.php?post=${json.id}&action=edit`,
    replacedPageId,
    missingAcfKeys: Object.keys(acf).filter((k) => !storedAcf.includes(k)),
    missingSeoKeys: seoRejected ? Object.keys(meta) : Object.keys(meta).filter((k) => storedMeta[k] !== meta[k]),
    ...(opts.pdf
      ? {
          pdfField: {
            field: pdfKey,
            stored: Boolean(pdfValue) && storedAcf.includes(pdfKey),
            as: pdfValue?.as ?? null,
            // When the field isn't found, the page's ACF keys that look like it, to set WP_PDF_ACF_FIELD.
            assetLikeKeys: Object.keys(existingAcf).filter((k) => /asset|pdf|download/i.test(k)),
          },
        }
      : {}),
    parent: existingParent
      ? { status: "kept", id: existingParent }
      : parent
        ? { status: "set", id: parent.id, title: parent.title }
        : { status: "notFound" },
  };
}

// Sets only the featured image of a draft page: no other field is sent, so edits made in wp-admin
// since the draft was created are kept.
export async function setFeaturedImage(pageId: number, mediaId: number): Promise<void> {
  const wp = requireWp();
  const headers = { "Content-Type": "application/json", Authorization: wp.auth };
  const check = await fetch(`${wp.base}/wp-json/wp/v2/pages/${pageId}?context=edit&_fields=id,status`, { headers });
  const deleted = new WpError(`WordPress draft #${pageId} was deleted. Use "Run again" (or "Fill SEO and PDF") on the card to create a new draft.`, 410);
  if (check.status === 404 || check.status === 410) throw deleted;
  if (!check.ok) throw new WpError(`Could not load page ${pageId} (HTTP ${check.status}).`);
  const existing = await check.json();
  if (existing.status === "trash") throw deleted;
  if (existing.status !== "draft") throw new WpError(`Page ${pageId} is "${existing.status}", not a draft. Change the image in wp-admin instead.`, 409);
  const res = await fetch(`${wp.base}/wp-json/wp/v2/pages/${pageId}`, { method: "POST", headers, body: JSON.stringify({ featured_media: mediaId }) });
  if (!res.ok) {
    const json: any = await res.json().catch(() => ({}));
    throw new WpError(json?.message || `WordPress returned HTTP ${res.status}.`, 502, json?.code);
  }
}

// Whether a page was deleted in wp-admin: true when it's gone or in the Trash, false when it's
// there, null when WordPress couldn't be asked (not configured, slow, or an error): unknown.
export async function pageDeleted(id: number, timeoutMs = 4000): Promise<boolean | null> {
  const wp = wpConfig();
  if (!wp) return null;
  try {
    const res = await fetch(`${wp.base}/wp-json/wp/v2/pages/${id}?context=edit&_fields=id,status`, {
      headers: { Authorization: wp.auth },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status === 404 || res.status === 410) return true;
    if (!res.ok) return null;
    const page = await res.json();
    return page?.status === "trash";
  } catch {
    return null;
  }
}

// Whether a Media Library file still exists (someone may have deleted it in wp-admin).
export async function mediaExists(id: number): Promise<boolean> {
  const wp = requireWp();
  const res = await fetch(`${wp.base}/wp-json/wp/v2/media/${id}?context=edit&_fields=id`, { headers: { Authorization: wp.auth } });
  if (res.status === 404 || res.status === 410) return false;
  if (!res.ok) throw new WpError(`Could not check media ${id} (HTTP ${res.status}).`);
  return true;
}

// Deletes a Media Library file for good (used for an image this app uploaded and then replaced).
export async function deleteMedia(id: number): Promise<boolean> {
  const wp = requireWp();
  const res = await fetch(`${wp.base}/wp-json/wp/v2/media/${id}?force=true`, { method: "DELETE", headers: { Authorization: wp.auth } });
  return res.ok;
}

export type MediaResult = { id: number; url: string };

// Uploads a file to the Media Library. Files there are public at their URL, even while the page
// they belong to is a draft.
export async function uploadMedia(
  bytes: Uint8Array,
  filename: string,
  mime: string,
  info: { title?: string; altText?: string; postId?: number | null } = {}
): Promise<MediaResult> {
  const wp = requireWp();
  const res = await fetch(`${wp.base}/wp-json/wp/v2/media`, {
    method: "POST",
    headers: {
      Authorization: wp.auth,
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename="${filename.replace(/["\\\r\n]/g, "")}"`,
    },
    body: new Blob([new Uint8Array(bytes)], { type: mime }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 ? " The WordPress user needs the upload_files capability (Editor or Administrator)." : "";
    throw new WpError((json?.message || `Media upload returned HTTP ${res.status}.`) + hint, 502, json?.code);
  }
  // Title, alt text and the page it belongs to are set in a second call (the upload only takes the file).
  const fields: Record<string, unknown> = {};
  if (info.title) fields.title = info.title;
  if (info.altText) fields.alt_text = info.altText;
  if (info.postId) fields.post = info.postId;
  if (Object.keys(fields).length) {
    await fetch(`${wp.base}/wp-json/wp/v2/media/${json.id}`, {
      method: "POST",
      headers: { Authorization: wp.auth, "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }).catch(() => {});
  }
  return { id: Number(json.id), url: String(json.source_url || "") };
}
