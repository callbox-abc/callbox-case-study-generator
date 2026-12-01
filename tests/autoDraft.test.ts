// Case Study of the Week auto-draft: the pure pieces (sheet from a saved import, SEO drafting rules,
// fields left for the team, Yoast meta) and the WordPress calls with a mocked fetch. Made-up clients.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leftEmpty } from "@/lib/caseStudyOfWeek";
import { buildImageHtml, chartLabel, imageData, pickHighlight, titleHtml, titleIssue } from "@/lib/featuredImage";
import { mergeNarrative, pendingFields } from "@/lib/narrative";
import { cleanSlug, normalizeRevamp, pageSlug, toYoastMeta } from "@/lib/revamp";
import { sheetFromStored } from "@/lib/sheetFromImport";
import { deleteMedia, pageDeleted, pdfFieldValue, publicAssetUrl, saveDraftPage, setFeaturedImage, uploadMedia } from "@/lib/wordpress";
import { sheet } from "./fixtures";

const kestrel = () => sheet({ clientName: "Kestrel Dynamics" });

describe("sheetFromStored", () => {
  it("fills HubSpot facts and CallboxOne numbers like the import panel", () => {
    const d = sheetFromStored({
      hubspot: {
        company: { name: "Kestrel Dynamics", country: "United States", solutionLines: "cloud security", crm: "Salesforce" },
        facts: [{ label: "Industry", value: "Cybersecurity" }],
        primaryContact: { role: "VP of Marketing", leadSource: "found Callbox through search" },
      } as any,
      callboxone: {
        patch: {
          heroStats: [{ value: "48", label: "Sales-qualified appointments" }],
          facts: [{ label: "Market", value: "North America" }],
          channels: { rows: [{ name: "LinkedIn", activity: "1,200 messages", appointments: 30 }] },
          progression: { quarters: [{ label: "Q1 2026", count: 20, note: "", isPeak: false, isPartial: false }], chartTitle: "Appointments by quarter", chartMeta: "" },
          funnel: { stages: [] },
          howItRan: { roles: [], rolesFootnote: "" },
          methodologyNote: "From CallboxOne.",
        },
      } as any,
    });
    expect(d.clientName).toBe("Kestrel Dynamics");
    expect(d.primaryContact.role).toBe("VP of Marketing");
    expect(d.primaryContact.eyebrow).toBe("Callbox works with");
    expect(d.internal.extraFacts).toEqual([{ label: "CRM in use", value: "Salesforce" }]);
    expect(d.heroStats[0].value).toBe("48");
    expect(d.channels.rows).toHaveLength(1);
    expect(d.facts.map((f) => f.label)).toEqual(expect.arrayContaining(["Industry", "Market"]));
  });

  it("works with CallboxOne numbers only (no HubSpot match)", () => {
    const d = sheetFromStored({ hubspot: null, callboxone: { patch: { heroStats: [], facts: [], channels: { rows: [] }, progression: { quarters: [], chartTitle: "", chartMeta: "" }, funnel: { stages: [] }, howItRan: { roles: [], rolesFootnote: "" }, methodologyNote: "" } } as any });
    expect(d.clientName).toBe("");
    expect(d.primaryContact.role).toBe("");
  });
});

describe("SEO drafting", () => {
  it("drafts the SEO fields when empty and lists them for review", () => {
    const { next, drafted } = mergeNarrative(kestrel(), {
      seo: {
        title: "How an IT Services Provider Built a Qualified Pipeline",
        metaDescription: "See how an IT services provider reached senior IT buyers across North America with LinkedIn and calling, and what the pipeline looked like.",
        focusKeyword: "IT Lead Generation",
      },
    });
    expect(next.seo.title).toBe("How an IT Services Provider Built a Qualified Pipeline");
    expect(next.seo.focusKeyword).toBe("it lead generation");
    expect(drafted).toEqual(expect.arrayContaining(["SEO title", "Meta description", "Focus keyword"]));
  });

  it("drops SEO text that names the client, runs too long or too short", () => {
    const { next, droppedDetails } = mergeNarrative(kestrel(), {
      seo: {
        title: "Kestrel Dynamics Case Study: Pipeline Growth",
        metaDescription: "Too short.",
        focusKeyword: "kestrel lead generation",
      },
    });
    expect(next.seo).toEqual({ title: "", metaDescription: "", focusKeyword: "", slug: "" });
    expect(droppedDetails.map((d) => d.reason)).toEqual(
      expect.arrayContaining(["SEO: names the client", "SEO: shorter than 110 characters"])
    );
    const long = mergeNarrative(kestrel(), { seo: { title: "A".repeat(10) + " " + "word ".repeat(12) } });
    expect(long.next.seo.title).toBe("");
  });

  it("never replaces SEO text a person wrote", () => {
    const r = kestrel();
    r.seo.title = "Written by hand";
    expect(mergeNarrative(r, { seo: { title: "AI title for an IT provider" } }).next.seo.title).toBe("Written by hand");
  });

  it("counts empty SEO fields as pending", () => {
    expect([...pendingFields(kestrel())]).toEqual(expect.arrayContaining(["seo.title", "seo.metaDescription", "seo.focusKeyword", "seo.slug"]));
  });

  it("drafts a short URL slug, cleaned, and drops one that names the client", () => {
    const ok = mergeNarrative(kestrel(), { seo: { slug: "The IT-Provider Builds 111 Qualified Appointments in the US Through Multichannel Outreach" } });
    expect(ok.next.seo.slug).toBe("it-provider-builds-qualified-appointments-us");
    expect(ok.drafted).toContain("URL slug");
    const bad = mergeNarrative(kestrel(), { seo: { slug: "kestrel-dynamics-lead-generation" } });
    expect(bad.next.seo.slug).toBe("");
  });

  it("drops a headline over 110 characters and tries the backup", () => {
    const long = "China-Based Telecommunications Provider Generates 355 Sales-Qualified Appointments Across the United States in 16 Months";
    expect(long.length).toBeGreaterThan(110);
    const { next } = mergeNarrative(kestrel(), { headline: long, headlineBackup: "IT Provider Builds Qualified Pipeline Across North America" });
    expect(next.headline).toBe("IT Provider Builds Qualified Pipeline Across North America");
  });
});

describe("page URL slug", () => {
  it("is short: no small words or numbers, at most 6 words and 60 characters", () => {
    expect(cleanSlug("China-Based Telecommunications Provider Generates 355 Qualified Appointments Across the United States in 16 Months")).toBe(
      "china-based-telecommunications-provider-generates-qualified"
    );
    expect(cleanSlug("Telecom Provider: Qualified Appointments (US)")).toBe("telecom-provider-qualified-appointments-us");
    expect(cleanSlug("Énergie Solaire Leads")).toBe("energie-solaire-leads");
    for (const t of ["a".repeat(30) + " " + "b".repeat(30) + " c", "x"]) expect(cleanSlug(t).length).toBeLessThanOrEqual(60);
  });

  it("uses the sheet's slug, else one made from the headline", () => {
    const r = normalizeRevamp({ headline: "IT Provider Builds Qualified Pipeline Across North America" });
    expect(pageSlug(r)).toBe("it-provider-builds-qualified-pipeline-across");
    r.seo.slug = "it-provider-pipeline-north-america";
    expect(pageSlug(r)).toBe("it-provider-pipeline-north-america");
  });
});

describe("leftEmpty", () => {
  it("lists what no data backs: quote, missing client facts, contact without a role", () => {
    const r = normalizeRevamp({ clientName: "Kestrel Dynamics", facts: [{ label: "Industry", value: "Cybersecurity" }] });
    const out = leftEmpty(r);
    expect(out).toEqual(expect.arrayContaining(["Headquarters", "Company size", "Client since", "Client quote", "Primary contact (no role in HubSpot)", "SEO title"]));
    expect(out).not.toContain("Client name");
    expect(out).not.toContain("Industry");
  });
});

describe("featured image data (every number from the sheet)", () => {
  const r = () =>
    normalizeRevamp({
      clientName: "Kestrel Dynamics",
      headline: "China-Based Telecommunications Provider Generates 355 Qualified Appointments Across United States in 16 Months",
      headlineHighlight: "355 Qualified Appointments",
      heroStats: [{ value: "41,200", label: "Calls placed" }, { value: "355", label: "Sales-qualified appointments" }],
      facts: [
        { label: "Industry", value: "Telecommunications" },
        { label: "Period measured", value: "Aug 2025 to present (ongoing), 16 months so far" },
        { label: "Market", value: "United States" },
      ],
      channels: { rows: [{ name: "LinkedIn", activity: "x", appointments: 55 }, { name: "Voice", activity: "y", appointments: 300 }] },
      progression: {
        quarters: [
          { label: "Q3 2025", count: 60, note: "", isPeak: false, isPartial: false },
          { label: "Q4 2025", count: 110, note: "", isPeak: true, isPartial: false },
          { label: "Q1 2026", count: 95, note: "", isPeak: false, isPartial: false },
          { label: "Q2 2026", count: 90, note: "", isPeak: false, isPartial: true },
        ],
      },
    });

  it("bars are the quarters, verbatim, with the peak in gold and the running quarter marked", () => {
    const d = imageData(r(), "T", "");
    expect(d.bars).toEqual([
      { label: "Q3 '25", count: 60, gold: false, partial: false },
      { label: "Q4 '25", count: 110, gold: true, partial: false },
      { label: "Q1 '26", count: 95, gold: false, partial: false },
      { label: "Q2 '26", count: 90, gold: false, partial: true },
    ]);
  });

  it("a running period labelled by its months shows as its quarter; a launch period keeps its months", () => {
    expect(chartLabel("Oct–Nov 2026", true)).toBe("Q4 '26");
    expect(chartLabel("December 2026", true)).toBe("Q4 '26");
    expect(chartLabel("Q2 2026", true)).toBe("Q2 '26");
    expect(chartLabel("Aug–Sep 2025", false)).toBe("Aug–Sep '25");
  });

  it("a quarter still running is never gold, even when it has the most so far", () => {
    const s = r();
    s.progression.quarters[3] = { label: "Q2 2026", count: 130, note: "", isPeak: true, isPartial: true };
    expect(imageData(s, "T", "").bars.map((b) => b.gold)).toEqual([false, true, false, false]);
  });

  it("the gold badge is the appointments stat and the outline badge the top channel's share", () => {
    const d = imageData(r(), "T", "");
    expect(d.metric).toEqual({ value: "355", label: "Sales-qualified appointments" });
    // One total on the image: channel-tracked appointments can add up to less than the gold badge.
    expect(d.stat).toBe("Top channel: Voice · 300 appointments");
  });

  it("with one tracked channel, the outline badge is the market and length instead", () => {
    const one = r();
    one.channels.rows = [{ name: "Voice", activity: "y", appointments: 300 }];
    expect(imageData(one, "T", "").stat).toBe("United States · 16 months");
  });

  it("the page has the title with its yellow phrase, no orphan word, and every bar value", () => {
    const d = imageData(r(), "Telecom Provider Generates 355 Qualified Appointments", "355 Qualified Appointments");
    const html = buildImageHtml(d, { archivo: "", mono: "", logo: "<svg></svg>" });
    expect(html).toContain('Telecom Provider Generates <span class="yellow">355 Qualified\u00a0Appointments</span>');
    for (const v of ["60", "110", "95", "90", "Q4 &#39;25".replace("&#39;", "'"), "Top channel: Voice · 300 appointments", "Sales-qualified appointments"]) expect(html).toContain(v);
    // No blur effects on the chart (they rendered as bands on Vercel's Chrome).
    expect(html).not.toMatch(/feGaussianBlur|filter="url\(#glow\)"/);
    expect(html).not.toMatch(/kestrel/i);
  });

  it("the trend line stops at the last full quarter, never dropping into the running one", () => {
    // The fixture's last quarter (Q2 2026) is still running.
    const full = r();
    full.progression.quarters[3] = { ...full.progression.quarters[3], isPartial: false };
    const pointCount = (h: string) => /<polyline points="([^"]+)"/.exec(h)![1].split(" ").length;
    const assets = { archivo: "", mono: "", logo: "<svg></svg>" };
    expect(pointCount(buildImageHtml(imageData(r(), "T", ""), assets))).toBe(3);
    expect(pointCount(buildImageHtml(imageData(full, "T", ""), assets))).toBe(4);
  });

  it("escapes text so a title can't break the page", () => {
    expect(titleHtml("A <b> & Co Books 5 Meetings", "")).toBe("A &lt;b&gt; &amp; Co Books 5\u00a0Meetings");
  });
});

describe("featured image title", () => {
  const r = () =>
    normalizeRevamp({
      clientName: "Kestrel Dynamics",
      headline: "China-Based Telecommunications Provider Generates 355 Qualified Appointments Across United States in 16 Months",
      headlineHighlight: "355 Qualified Appointments",
      facts: [{ label: "Industry", value: "Telecommunications" }],
    });

  it("accepts a short title that keeps the type, the verb and the headline's number", () => {
    expect(titleIssue("Telecom Provider Generates 355 Qualified Appointments", r())).toBe("");
  });

  it("rejects a title that names the client, adds a number, drops the verb or runs long", () => {
    expect(titleIssue("Kestrel Generates 355 Qualified Appointments", r())).toBe("names the client");
    expect(titleIssue("Telecom Provider Generates 400 Qualified Appointments", r())).toBe("a number the headline doesn't have");
    expect(titleIssue("China-Based Telecom Provider 355 Qualified Appointments", r())).toBe("no verb");
    expect(titleIssue("A Very Long Title That Keeps Going Well Past The Word Limit Here", r())).toBe("too long");
    expect(titleIssue("Chinese Telecom Generates 355 Qualified Appointments", r())).toBe("drops the client noun");
    expect(titleIssue("China-Based Telecom Provider Generates 355 Appointments", r())).toBe("drops Qualified");
  });

  it("the yellow phrase: the AI's pick if it's in the title, else the sheet's highlight, else from the number on", () => {
    const t = "Telecom Provider Generates 355 Qualified Appointments";
    expect(pickHighlight(t, "355 qualified appointments", "")).toBe("355 Qualified Appointments");
    expect(pickHighlight(t, "made up phrase", "355 Qualified Appointments")).toBe("355 Qualified Appointments");
    expect(pickHighlight(t, "", "Across United States")).toBe("355 Qualified Appointments");
    expect(pickHighlight("IT Provider Builds Qualified Pipeline", "", "")).toBe("");
  });
});

describe("toYoastMeta", () => {
  it("sends only filled SEO fields", () => {
    const r = normalizeRevamp({ seo: { title: "T", metaDescription: "", focusKeyword: "k w" } });
    expect(toYoastMeta(r)).toEqual({ _yoast_wpseo_title: "T", _yoast_wpseo_focuskw: "k w" });
  });
});

describe("publicAssetUrl", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("swaps the CMS host for www, keeping the path", () => {
    vi.stubEnv("MAINSITE_URL", "https://cms.callboxinc.com/");
    expect(publicAssetUrl("https://cms.callboxinc.com/wp-content/uploads/2026/12/CS_X.pdf")).toBe(
      "https://www.callboxinc.com/wp-content/uploads/2026/12/CS_X.pdf"
    );
  });
  it("follows PUBLIC_SITE_URL and leaves other hosts alone", () => {
    vi.stubEnv("MAINSITE_URL", "https://cms.callboxinc.com");
    vi.stubEnv("PUBLIC_SITE_URL", "https://site.example/");
    expect(publicAssetUrl("https://cms.callboxinc.com/u/a.pdf")).toBe("https://site.example/u/a.pdf");
    expect(publicAssetUrl("https://other.example/u/a.pdf")).toBe("https://other.example/u/a.pdf");
  });
});

describe("pdfFieldValue (General asset field)", () => {
  const pdf = { id: 42, url: "https://cms.example/wp-content/uploads/CS_X.pdf" };
  it("a text or URL field gets the URL", () => expect(pdfFieldValue("", pdf)).toEqual({ as: "url", value: pdf.url }));
  it("an empty field of unknown kind tries the URL first", () => expect(pdfFieldValue(null, pdf)).toEqual({ as: "url", value: pdf.url }));
  it("a File field gets the attachment id", () => {
    expect(pdfFieldValue(false, pdf)).toEqual({ as: "attachment", value: 42 });
    expect(pdfFieldValue({ ID: 7 }, pdf)).toEqual({ as: "attachment", value: 42 });
  });
  it("a field the API doesn't show is still sent the URL (cb_asset is a URL field)", () =>
    expect(pdfFieldValue(undefined, pdf)).toEqual({ as: "url", value: pdf.url }));
});

/* ------------------------------- WordPress (mocked) ------------------------------- */

type Call = { url: string; method: string; body: any; headers: Record<string, string> };
function mockFetch(handler: (c: Call) => { status?: number; json: any }) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: any = {}) => {
      const body = typeof init.body === "string" ? JSON.parse(init.body) : init.body;
      const c: Call = { url, method: init.method || "GET", body, headers: init.headers || {} };
      calls.push(c);
      const { status = 200, json } = handler(c);
      return new Response(JSON.stringify(json), { status, headers: { "Content-Type": "application/json" } });
    })
  );
  return calls;
}

describe("saveDraftPage", () => {
  beforeEach(() => {
    process.env.MAINSITE_URL = "https://cms.example";
    process.env.MAIN_CLIENT_USERNAME = "bot";
    process.env.MAIN_CLIENT_PASSWORD = "pw";
    process.env.WP_CASE_STUDY_PARENT_ID = "9";
    delete process.env.WP_PDF_ACF_FIELD;
  });
  afterEach(() => vi.unstubAllGlobals());

  const drafted = () => {
    const r = kestrel();
    r.headline = "IT Provider Builds Qualified Pipeline";
    r.seo = { title: "SEO T", metaDescription: "SEO D", focusKeyword: "it lead generation", slug: "" };
    return r;
  };

  it("sends ACF, Yoast meta, featured image and parent, as a draft", async () => {
    const calls = mockFetch((c) => ({ json: { id: 101, status: "draft", template: "t", acf: { ...c.body?.acf }, meta: c.body?.meta } }));
    const res = await saveDraftPage(drafted(), { featuredMedia: 55 });
    const post = calls.at(-1)!;
    expect(post.body.status).toBe("draft");
    expect(post.body.featured_media).toBe(55);
    expect(post.body.parent).toBe(9);
    expect(post.body.meta).toEqual({ _yoast_wpseo_title: "SEO T", _yoast_wpseo_metadesc: "SEO D", _yoast_wpseo_focuskw: "it lead generation" });
    expect(res.missingSeoKeys).toEqual([]);
    // No slug on the sheet: a short one made from the headline, never WordPress's full-title slug.
    expect(post.body.slug).toBe("it-provider-builds-qualified-pipeline");
    const r = drafted();
    r.seo.slug = "it-provider-qualified-pipeline";
    await saveDraftPage(r);
    expect(calls.at(-1)!.body.slug).toBe("it-provider-qualified-pipeline");
  });

  it("still saves the draft when WordPress rejects the SEO meta (snippet not installed)", async () => {
    const calls = mockFetch((c) =>
      c.body?.meta ? { status: 400, json: { code: "rest_invalid_param", message: "Invalid parameter(s): meta" } } : { json: { id: 101, status: "draft", acf: c.body?.acf } }
    );
    const res = await saveDraftPage(drafted());
    expect(calls).toHaveLength(2);
    expect(res.id).toBe(101);
    expect(res.missingSeoKeys).toHaveLength(3);
  });

  it("puts the PDF URL in the General asset field when it is a text field", async () => {
    const calls = mockFetch((c) =>
      c.method === "GET" ? { json: { id: 101, status: "draft", parent: 9, acf: { cb_asset: "" } } } : { json: { id: 101, status: "draft", acf: c.body.acf } }
    );
    const res = await saveDraftPage(drafted(), { pageId: 101, pdf: { id: 42, url: "https://cms.example/CS_X.pdf" } });
    // The Asset URL is the public www link, not the CMS host (James, 2026-12-02).
    expect(calls.at(-1)!.body.acf.cb_asset).toBe("https://www.callboxinc.com/CS_X.pdf");
    expect(res.pdfField).toMatchObject({ field: "cb_asset", stored: true, as: "url" });
  });

  it("falls back to the attachment id when the field rejects a URL (File field)", async () => {
    const calls = mockFetch((c) => {
      if (c.method === "GET") return { json: { id: 101, status: "draft", parent: 9, acf: { cb_asset: null } } };
      if (typeof c.body.acf.cb_asset === "string") return { status: 400, json: { code: "rest_invalid_param", message: "acf[cb_asset] is not valid" } };
      return { json: { id: 101, status: "draft", acf: c.body.acf } };
    });
    const res = await saveDraftPage(drafted(), { pageId: 101, pdf: { id: 42, url: "https://cms.example/CS_X.pdf" } });
    expect(calls.at(-1)!.body.acf.cb_asset).toBe(42);
    expect(res.pdfField).toMatchObject({ stored: true, as: "attachment" });
  });

  it("reports asset-like keys when the page has no such field", async () => {
    mockFetch((c) => {
      if (c.method === "GET") return { json: { id: 101, status: "draft", parent: 9, acf: { cbasset_pdf: "" } } };
      const { cb_asset: _ignored, ...kept } = c.body.acf; // WordPress drops a field it doesn't expose
      return { json: { id: 101, status: "draft", acf: kept } };
    });
    const res = await saveDraftPage(drafted(), { pageId: 101, pdf: { id: 42, url: "u" } });
    // Sent anyway; WordPress ignores it, so it's reported as not stored with the look-alike keys.
    expect(res.pdfField).toMatchObject({ stored: false, as: "url", assetLikeKeys: ["cbasset_pdf"] });
  });

  it("creates a new draft when the old one was deleted in wp-admin (gone)", async () => {
    const calls = mockFetch((c) =>
      c.method === "GET" && /pages\/101/.test(c.url) ? { status: 404, json: { code: "rest_post_invalid_id" } } : { json: { id: 202, status: "draft", acf: c.body?.acf } }
    );
    const res = await saveDraftPage(drafted(), { pageId: 101 });
    expect(calls.at(-1)!.url).toBe("https://cms.example/wp-json/wp/v2/pages");
    expect(res).toMatchObject({ id: 202, replacedPageId: 101 });
  });

  it("creates a new draft when the old one is in the Trash (and leaves the trashed one alone)", async () => {
    const calls = mockFetch((c) =>
      c.method === "GET" ? { json: { id: 101, status: "trash", parent: 9, acf: {} } } : { json: { id: 203, status: "draft", acf: c.body?.acf } }
    );
    const res = await saveDraftPage(drafted(), { pageId: 101 });
    expect(calls.filter((c) => c.method === "POST").map((c) => c.url)).toEqual(["https://cms.example/wp-json/wp/v2/pages"]);
    expect(res).toMatchObject({ id: 203, replacedPageId: 101 });
  });

  it("Remake image on a deleted draft says how to recreate it", async () => {
    mockFetch(() => ({ status: 404, json: {} }));
    await expect(setFeaturedImage(101, 88)).rejects.toThrow(/was deleted/);
  });

  it("pageDeleted: Trash or gone is deleted, a draft is not, an unreachable CMS is unknown", async () => {
    mockFetch(() => ({ json: { id: 101, status: "trash" } }));
    expect(await pageDeleted(101)).toBe(true);
    mockFetch(() => ({ status: 404, json: {} }));
    expect(await pageDeleted(101)).toBe(true);
    mockFetch(() => ({ json: { id: 101, status: "draft" } }));
    expect(await pageDeleted(101)).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    expect(await pageDeleted(101)).toBeNull();
  });

  it("never touches a page that is no longer a draft", async () => {
    mockFetch(() => ({ json: { id: 101, status: "publish", parent: 9, acf: {} } }));
    await expect(saveDraftPage(drafted(), { pageId: 101 })).rejects.toThrow(/not a draft/);
  });

  it("Remake image sends only the featured image, never the case study fields", async () => {
    const calls = mockFetch((c) => ({ json: c.method === "GET" ? { id: 101, status: "draft" } : { id: 101 } }));
    await setFeaturedImage(101, 88);
    expect(calls.at(-1)!.body).toEqual({ featured_media: 88 });
  });

  it("Remake image refuses a page that is no longer a draft", async () => {
    mockFetch(() => ({ json: { id: 101, status: "publish" } }));
    await expect(setFeaturedImage(101, 88)).rejects.toThrow(/not a draft/);
  });

  it("deletes a replaced image for good", async () => {
    const calls = mockFetch(() => ({ json: { deleted: true } }));
    expect(await deleteMedia(61)).toBe(true);
    expect(calls[0]).toMatchObject({ method: "DELETE", url: "https://cms.example/wp-json/wp/v2/media/61?force=true" });
  });

  it("uploads media with the file name, then sets title, alt text and the page", async () => {
    const calls = mockFetch((c) => ({ status: c.url.endsWith("/media") ? 201 : 200, json: { id: 77, source_url: "https://cms.example/u/CS_X.pdf" } }));
    const res = await uploadMedia(new Uint8Array([1, 2, 3]), 'CS_X".pdf', "application/pdf", { title: "T", postId: 101 });
    expect(res).toEqual({ id: 77, url: "https://cms.example/u/CS_X.pdf" });
    expect(calls[0].headers["Content-Disposition"]).toBe('attachment; filename="CS_X.pdf"');
    expect(calls[1].body).toEqual({ title: "T", post: 101 });
  });
});
