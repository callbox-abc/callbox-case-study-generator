// Case Study of the Week auto-draft: the pure pieces (sheet from a saved import, SEO drafting rules,
// fields left for the team, Yoast meta) and the WordPress calls with a mocked fetch. Made-up clients.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leftEmpty } from "@/lib/caseStudyOfWeek";
import { fitTitle, illustrationPrompt, imageText, titleIssue } from "@/lib/featuredImage";
import { mergeNarrative, pendingFields } from "@/lib/narrative";
import { normalizeRevamp, toYoastMeta } from "@/lib/revamp";
import { sheetFromStored } from "@/lib/sheetFromImport";
import { deleteMedia, pageDeleted, pdfFieldValue, saveDraftPage, setFeaturedImage, uploadMedia } from "@/lib/wordpress";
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
    expect(next.seo).toEqual({ title: "", metaDescription: "", focusKeyword: "" });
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
    expect([...pendingFields(kestrel())]).toEqual(expect.arrayContaining(["seo.title", "seo.metaDescription", "seo.focusKeyword"]));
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

describe("featured image text and prompt", () => {
  const r = () =>
    normalizeRevamp({
      clientName: "Kestrel Dynamics",
      heroStats: [{ value: "41,200", label: "Calls placed" }, { value: "355", label: "Sales-qualified appointments" }],
      facts: [
        { label: "Industry", value: "Telecommunications" },
        { label: "Period measured", value: "Aug 2025 to present (ongoing), 16 months so far" },
        { label: "Market", value: "United States" },
      ],
      channels: { rows: [{ name: "LinkedIn", activity: "x", appointments: 55 }, { name: "Voice", activity: "y", appointments: 300 }] },
    });

  it("leads with the appointments stat, then the industry, market and length, all verbatim", () => {
    expect(imageText(r())).toEqual({ value: "355", label: "Sales-qualified appointments", type: "Telecommunications", place: "United States · 16 months so far" });
  });

  it("an unbranded case study never shows the industry", () => {
    const u = r();
    u.unbranded = true;
    expect(imageText(u).type).toBe("B2B company");
    expect(illustrationPrompt(u)).not.toMatch(/telecommunications/i);
  });

  it("never names the client or a channel brand in the image prompt", () => {
    const p = illustrationPrompt(r());
    expect(p).not.toMatch(/kestrel|linkedin|voice|email/i);
    expect(p).toMatch(/no text, letters, numbers/i);
    expect(p).toMatch(/logos/i);
  });
});

describe("featured image title", () => {
  const r = () =>
    normalizeRevamp({
      clientName: "Kestrel Dynamics",
      headline: "China-Based Telecommunications Provider Generates 355 Qualified Appointments Across United States in 16 Months",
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
  });

  // Every character 0.5em wide: easy to reason about.
  const measure = (t: string, size: number) => t.length * size * 0.5;

  it("fits a title in at most three lines at the largest size that works", () => {
    const fit = fitTitle("Telecom Provider Generates 355 Qualified Appointments", measure, { maxWidth: 680 });
    expect(fit!.lines.length).toBeLessThanOrEqual(3);
    expect(fit!.lines.every((l) => measure(l, fit!.size) <= 680)).toBe(true);
    expect(fit!.lines.join(" ")).toBe("Telecom Provider Generates 355 Qualified Appointments");
    // One size up would need a fourth line (or a line too wide).
    const sizes = [84, 76, 68, 60, 54, 48, 44];
    const bigger = sizes[sizes.indexOf(fit!.size) - 1];
    if (bigger) expect(fitTitle("Telecom Provider Generates 355 Qualified Appointments", measure, { maxWidth: 680, sizes: [bigger] })).toBeNull();
  });

  it("gives up (null) when even the smallest size needs a fourth line", () => {
    expect(fitTitle("word ".repeat(40).trim(), measure, { maxWidth: 300 })).toBeNull();
  });
});

describe("toYoastMeta", () => {
  it("sends only filled SEO fields", () => {
    const r = normalizeRevamp({ seo: { title: "T", metaDescription: "", focusKeyword: "k w" } });
    expect(toYoastMeta(r)).toEqual({ _yoast_wpseo_title: "T", _yoast_wpseo_focuskw: "k w" });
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
    r.seo = { title: "SEO T", metaDescription: "SEO D", focusKeyword: "it lead generation" };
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
    expect(calls.at(-1)!.body.acf.cb_asset).toBe("https://cms.example/CS_X.pdf");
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
