"use client";

// SEO fields of the WordPress page (Yoast: SEO title, meta description, focus keyword; plus the page URL slug). Drafted by
// the AI with the rest of the case study (lib/narrative.ts), editable here, sent with Send to CMS.
// Screen only: never part of the PDF.

import { SEO_META_MAX, SEO_META_MIN, SEO_TITLE_MAX } from "@/lib/narrative";
import { cleanSlug, pageSlug, SLUG_MAX, SLUG_MAX_WORDS, type RevampCaseStudy } from "@/lib/revamp";
import { MUTED, TEXT } from "@/components/editor/theme";

type Up = (fn: (d: RevampCaseStudy) => void) => void;

const field: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "8px 10px",
  borderRadius: 6,
  border: "1px solid rgba(255,255,255,0.16)",
  background: "#17181c",
  color: TEXT,
  font: "inherit",
  fontSize: 13,
  lineHeight: 1.45,
};

function Count({ n, min = 0, max }: { n: number; min?: number; max: number }) {
  const bad = n > max || (n > 0 && n < min);
  return (
    <span style={{ fontSize: 11, color: bad ? "#fca5a5" : MUTED }}>
      {n}
      {min ? ` (${min} to ${max})` : ` / ${max}`}
    </span>
  );
}

export function SeoPanel({ r, up, pending }: { r: RevampCaseStudy; up: Up; pending: Set<string> }) {
  if (r.unbranded) return null;
  const drafting = (k: string) => pending.has(`seo.${k}`);
  const label = (text: string, extra?: React.ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
      <b style={{ fontSize: 12.5 }}>{text}</b>
      {extra}
    </div>
  );
  return (
    <section
      className="no-print"
      aria-label="SEO"
      style={{ marginTop: 18, padding: 16, borderRadius: 8, border: "1px solid rgba(255,255,255,0.14)", background: "#1d1e23", color: TEXT, display: "grid", gap: 12 }}
    >
      <div>
        <b>SEO (Yoast)</b>
        <span style={{ fontSize: 12, color: MUTED }}> · not in the PDF · sent to WordPress with Send to CMS</span>
      </div>
      <div>
        {label("SEO title", <Count n={r.seo.title.length} max={SEO_TITLE_MAX} />)}
        <input
          style={field}
          value={r.seo.title}
          placeholder={drafting("title") ? "The AI is drafting…" : "Search result title, client by type, never by name"}
          onChange={(e) => up((d) => void (d.seo.title = e.target.value))}
        />
      </div>
      <div>
        {label("Meta description", <Count n={r.seo.metaDescription.length} min={SEO_META_MIN} max={SEO_META_MAX} />)}
        <textarea
          style={{ ...field, minHeight: 64, resize: "vertical" }}
          value={r.seo.metaDescription}
          placeholder={drafting("metaDescription") ? "The AI is drafting…" : "One or two sentences for the search result"}
          onChange={(e) => up((d) => void (d.seo.metaDescription = e.target.value))}
        />
      </div>
      <div>
        {label("Focus keyword")}
        <input
          style={field}
          value={r.seo.focusKeyword}
          placeholder={drafting("focusKeyword") ? "The AI is drafting…" : "e.g. it lead generation"}
          onChange={(e) => up((d) => void (d.seo.focusKeyword = e.target.value))}
        />
      </div>
      <div>
        {label("URL slug", <Count n={cleanSlug(r.seo.slug).length} max={SLUG_MAX} />)}
        <input
          style={field}
          value={r.seo.slug}
          placeholder={drafting("slug") ? "The AI is drafting…" : `Empty: ${pageSlug(r) || "made from the headline"}`}
          onChange={(e) => up((d) => void (d.seo.slug = e.target.value))}
          onBlur={() => up((d) => void (d.seo.slug = cleanSlug(d.seo.slug)))}
        />
        <div style={{ fontSize: 11, color: MUTED, marginTop: 4 }}>
          Sent as: /{pageSlug(r) || "…"}/ · lowercase, no small words or numbers, at most {SLUG_MAX_WORDS} words
        </div>
      </div>
    </section>
  );
}
