// Featured image for an auto-drafted case study, 1600x900 WebP (James, 2026-12-01):
//   left   the Callbox logo, a CASE STUDY label, a short version of the case study title (at most
//          three lines, sized to fit), a yellow rule, the industry and the market line. Drawn by
//          the app in the brand fonts (Archivo, IBM Plex Mono). The short title is written by the
//          AI from the headline and checked: no client name, no number the headline doesn't have.
//          If no title can be fitted, the hero number and its label are shown instead.
//   right  a Gemini flat 2D vector illustration in the house style (a fixed reference image is
//          sent with every request): no text, letters, icons or logos (the model garbles text and
//          draws brand marks when channels are named, so none are named).

import { readFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { ImageResponse } from "next/og";
import { parse as parseFont, type Glyph } from "opentype.js";
import sharp from "sharp";
import { FALLBACK_MODEL } from "@/lib/aiModels";
import { namesClient, titleCase } from "@/lib/narrative";
import type { RevampCaseStudy } from "@/lib/revamp";

export const IMAGE_W = 1600;
export const IMAGE_H = 900;
const MODEL = () => process.env.FEATURED_IMAGE_MODEL || "gemini-3-pro-image";
const INK = "#0E0E0E";
const YELLOW = "#FFCA09";
const MUTED = "#A4A4AE";

const fact = (r: RevampCaseStudy, label: string) => r.facts.find((f) => f.label.trim().toLowerCase() === label)?.value.trim() ?? "";

/* ------------------------------------ text ------------------------------------ */

export type ImageText = { value: string; label: string; type: string; place: string };

// What the image says, all taken from the sheet: the appointments stat (else the first hero stat),
// the client's industry (never on an unbranded case study), the market and the program's length.
export function imageText(r: RevampCaseStudy): ImageText {
  const stat = r.heroStats.find((s) => /appointment/i.test(s.label)) ?? r.heroStats[0] ?? null;
  const industry = r.unbranded ? "" : fact(r, "industry");
  const period = fact(r, "period measured");
  const m = /(\d+)\s+months?(\s+so far)?/i.exec(period);
  const length = m ? `${m[1]} month${m[1] === "1" ? "" : "s"}${m[2] ? " so far" : ""}` : "";
  return {
    value: stat?.value ?? "",
    label: stat?.label ?? "",
    type: industry || (r.unbranded ? "B2B company" : ""),
    place: [fact(r, "market"), length].filter(Boolean).join(" · "),
  };
}

/* ------------------------------------ title ------------------------------------ */

export const TITLE_MAX_WORDS = 10;
export const TITLE_MAX_CHARS = 70;
const NUM = /\d[\d,]*(?:\.\d+)?/g;
// Verbs Callbox headlines use. A headline with one needs a short title with one, so the title
// still reads as a sentence ("…Provider Books 355 Qualified Appointments", not "…Provider 355…").
const VERB = /\b(generates?|builds?|books?|drives?|secures?|lands?|fills?|grows?|creates?|wins?|expands?|reaches?|sets?|delivers?|opens?|turns?|boosts?|achieves?|gains?|adds?|scales?|doubles?|triples?|accelerates?|converts?|engages?|connects?|breaks?)\b/i;

// Is this short title safe to print? Short, never names the client, and every number in it is one
// the headline already has (no new facts).
export function titleIssue(title: string, r: RevampCaseStudy): string {
  const t = title.trim();
  if (!t) return "empty";
  if (t.split(/\s+/).length > TITLE_MAX_WORDS || t.length > TITLE_MAX_CHARS) return "too long";
  if (!r.unbranded && namesClient(t, r.clientName, fact(r, "industry"))) return "names the client";
  const allowed = new Set((r.headline.match(NUM) || []).map((n) => n.replace(/,/g, "")));
  if ((t.match(NUM) || []).some((n) => !allowed.has(n.replace(/,/g, "")))) return "a number the headline doesn't have";
  if (VERB.test(r.headline) && !VERB.test(t)) return "no verb";
  return "";
}

// A shorter version of the headline for the image (Gemini Flash), checked by titleIssue. Falls back
// to the headline itself; the layout then decides whether it fits in three lines.
export async function shortTitle(r: RevampCaseStudy): Promise<string> {
  const headline = r.headline.trim();
  const key = process.env.GEMINI_API_KEY;
  if (!headline || !key) return headline;
  const prompt = [
    "Rewrite this B2B case study headline as a short title for its featured image.",
    "Rules: at most 9 words and 60 characters. Title Case. It must read as a sentence: keep the client type, the headline's verb and the outcome (shape: [client type] [verb] [outcome]).",
    "Describe the client by type as the headline does (a common short form is fine), never by a company name. Keep at most one number, and only a number that is in the headline. Drop the market, region or duration first if it is too long. Add no facts or claims the headline doesn't make. No em dashes, no quotes, no ending punctuation.",
    "Return only the title.",
    `Headline: ${headline}`,
  ].join("\n");
  try {
    const model = new GoogleGenerativeAI(key).getGenerativeModel({ model: FALLBACK_MODEL, generationConfig: { temperature: 0.4 } }, { timeout: 30_000 });
    for (let i = 0; i < 2; i++) {
      const t = (await model.generateContent(prompt)).response.text().replace(/[\s"'“”.]+$/g, "").replace(/^["'“”\s]+/, "").replace(/\s*[—–]\s*/g, ": ").trim();
      // Same Title Case as the headlines ("in", "of", "across" stay lowercase).
      if (!titleIssue(t, r)) return titleCase(t);
    }
  } catch {
    // the headline is used instead
  }
  return headline;
}

// Breaks the title into at most `maxLines` lines no wider than `maxWidth`, at the largest size
// that fits. `measure(text, size)` gives a line's width in px. Null when even the smallest size
// needs more lines.
export function fitTitle(
  title: string,
  measure: (text: string, size: number) => number,
  { maxWidth = 760, sizes = [84, 76, 68, 60, 54, 48, 44], maxLines = 3 } = {}
): { size: number; lines: string[] } | null {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  for (const size of sizes) {
    const lines: string[] = [];
    let line = "";
    let ok = true;
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (measure(next, size) <= maxWidth) line = next;
      else if (!line) {
        ok = false; // one word wider than the column
        break;
      } else {
        lines.push(line);
        line = w;
      }
    }
    if (line) lines.push(line);
    if (ok && lines.length <= maxLines) return { size, lines };
  }
  return null;
}

/* --------------------------------- illustration --------------------------------- */

// The house illustration style (James, 2026-12-01: "consistent"). Every request sends the same
// reference image (public/featured-style-reference.png) and these same rules, so each week's picture
// is new but always looks like part of one set.
export const STYLE_RULES = [
  "Match the attached reference image's style exactly: same flat 2D vector look, same thin uniform yellow (#FFCA09) outline strokes, same small flat grey and white geometric shapes (triangles, squares, hexagons, dots), same flat yellow and white circles with thin rings, same plain very dark charcoal background (#0E0E0E), same density and spacing.",
  "Flat fills only: no 3D, no shading, no gradients, no glow, no shadows, no textures, no glossy, glass or metal materials, not photorealistic.",
  "Palette only: #0E0E0E background, #FFCA09 yellow, white and two or three soft greys.",
  "One uniform background colour from edge to edge: no panels, frames, borders, split areas or vignette.",
  "Strictly no text, letters, numbers, words, icons, symbols, pictograms, logos, brand marks, app or social media icons, screens, user interfaces, charts, people or faces.",
].join(" ");

export function illustrationPrompt(r: RevampCaseStudy): string {
  const industry = r.unbranded ? "" : fact(r, "industry");
  const field = industry ? `the ${industry.toLowerCase()} industry` : "B2B technology";
  return [
    `Create a new illustration for a B2B lead generation case study about sales growth in ${field}.`,
    "Concept, in the same visual language as the reference: many small scattered shapes (prospects) being guided along a simple outlined path, funnel or channel and becoming a few highlighted yellow and white circles (qualified sales appointments). Vary the composition from the reference, keep the style identical.",
    STYLE_RULES,
    "Composition: wide 16:9 landscape. Keep the whole illustration inside the right half of the frame, with a clear margin from the centre line and from every edge: nothing cut off by the frame, nothing reaching into the left half. Leave the left half as plain background with nothing in it, for text that is added later.",
  ].join(" ");
}

export function altText(r: RevampCaseStudy, title = ""): string {
  if (title) return `Callbox case study: ${title}`;
  const t = imageText(r);
  const what = [t.value && `${t.value} ${t.label.toLowerCase()}`, t.type && `for a ${t.type.toLowerCase()} client`].filter(Boolean).join(" ");
  return `Callbox case study${what ? `: ${what}` : ""}`;
}

async function generateIllustration(prompt: string): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server.");
  // The style reference goes first, then the instructions that point to it.
  const reference = await asset("public", "featured-style-reference.png");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ inlineData: { mimeType: "image/png", data: reference.toString("base64") } }, { text: prompt }] }],
    }),
    signal: AbortSignal.timeout(150_000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Image model ${MODEL()}: ${json?.error?.message || `HTTP ${res.status}`}`);
  const parts: any[] = json?.candidates?.[0]?.content?.parts || [];
  const img = parts.find((p) => p?.inlineData?.data);
  if (!img) throw new Error(`Image model ${MODEL()} returned no image.`);
  return Buffer.from(img.inlineData.data, "base64");
}

/* ----------------------------------- compose ----------------------------------- */

const asset = (...p: string[]) => readFile(path.join(process.cwd(), ...p));
const font = (pkg: string, file: string) => asset("node_modules", "@fontsource", pkg, "files", file);
const dataUrl = (bytes: Buffer, mime: string) => `data:${mime};base64,${bytes.toString("base64")}`;

// Big numbers shrink so "117,570" fits as well as "38".
const valueSize = (v: string) => (v.length <= 3 ? 230 : v.length <= 5 ? 190 : 150);

const TITLE_WIDTH = 760;
// Title lines stay inside the left half (the illustration side starts at 800px), with room to spare.
const TITLE_MAX_LINE = 680;
const TITLE_LINE_HEIGHT = 1.08;

// Line widths in the title's own font (Archivo ExtraBold), for fitTitle.
export async function titleMeasure(): Promise<(text: string, size: number) => number> {
  const bytes = await font("archivo", "archivo-latin-800-normal.woff");
  const f = parseFont(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  // Glyph advances plus kerning. (opentype.js's getAdvanceWidth also runs ligature lookups, and one
  // of Archivo's is a kind it can't read; titles have no ligatures, so they're skipped.)
  return (text, size) => {
    const scale = size / f.unitsPerEm;
    let w = 0;
    let prev: Glyph | null = null;
    for (const ch of text) {
      const g = f.charToGlyph(ch);
      if (prev) w += f.getKerningValue(prev, g) * scale;
      w += (g.advanceWidth ?? 0) * scale;
      prev = g;
    }
    return w;
  };
}

// `title` (already broken into lines) replaces the hero number when given.
export async function composeFeaturedImage(illustration: Buffer, text: ImageText, title?: { size: number; lines: string[] } | null): Promise<Buffer> {
  const [art, logo, a600, a800, mono] = await Promise.all([
    sharp(illustration).resize(IMAGE_W, IMAGE_H, { fit: "cover", position: "right" }).png().toBuffer(),
    asset("public", "callbox-logo.svg"),
    font("archivo", "archivo-latin-600-normal.woff"),
    font("archivo", "archivo-latin-800-normal.woff"),
    font("ibm-plex-mono", "ibm-plex-mono-latin-600-normal.woff"),
  ]);
  const res = new ImageResponse(
    (
      <div style={{ width: IMAGE_W, height: IMAGE_H, display: "flex", position: "relative", background: INK, fontFamily: "Archivo" }}>
        <img src={dataUrl(art, "image/png")} width={IMAGE_W} height={IMAGE_H} style={{ position: "absolute", top: 0, left: 0 }} />
        {/* Dark fade so the text side reads cleanly whatever the illustration does. */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: IMAGE_W,
            height: IMAGE_H,
            backgroundImage: `linear-gradient(90deg, ${INK} 0%, ${INK} 34%, rgba(14,14,14,0.75) 50%, rgba(14,14,14,0) 68%)`,
          }}
        />
        <div style={{ position: "absolute", top: 72, left: 96, bottom: 80, width: 760, display: "flex", flexDirection: "column" }}>
          <img src={dataUrl(logo, "image/svg+xml")} width={250} height={140} style={{ marginLeft: -7, marginTop: -40 }} />
          <div style={{ display: "flex", marginTop: 34 }}>
            <div
              style={{
                display: "flex",
                padding: "10px 20px",
                border: `2px solid ${YELLOW}`,
                borderRadius: 999,
                color: YELLOW,
                fontFamily: "IBM Plex Mono",
                fontSize: 24,
                fontWeight: 600,
                letterSpacing: 4,
              }}
            >
              CASE STUDY
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
            {title &&
              title.lines.map((line, i) => (
                <div key={i} style={{ display: "flex", color: "#FFFFFF", fontSize: title.size, fontWeight: 800, lineHeight: TITLE_LINE_HEIGHT, whiteSpace: "nowrap" }}>
                  {line}
                </div>
              ))}
            {!title && text.value && (
              <div style={{ display: "flex", color: YELLOW, fontSize: valueSize(text.value), fontWeight: 800, lineHeight: 0.95, letterSpacing: -4 }}>
                {text.value}
              </div>
            )}
            {/* Long labels ("Prospect records worked across 12 lists") step down so they stay on one line. */}
            {!title && text.label && (
              <div style={{ display: "flex", color: "#FFFFFF", fontSize: text.label.length > 30 ? 36 : 46, fontWeight: 600, marginTop: 14 }}>{text.label}</div>
            )}
            {(text.type || text.place) && <div style={{ display: "flex", width: 120, height: 8, borderRadius: 4, background: YELLOW, marginTop: 44 }} />}
            {text.type && <div style={{ display: "flex", color: "#FFFFFF", fontSize: 36, fontWeight: 600, marginTop: 30 }}>{text.type}</div>}
            {text.place && (
              <div style={{ display: "flex", color: MUTED, fontFamily: "IBM Plex Mono", fontSize: 26, fontWeight: 600, marginTop: 10, letterSpacing: 1 }}>
                {text.place}
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: IMAGE_W,
      height: IMAGE_H,
      fonts: [
        { name: "Archivo", data: a600, weight: 600, style: "normal" },
        { name: "Archivo", data: a800, weight: 800, style: "normal" },
        { name: "IBM Plex Mono", data: mono, weight: 600, style: "normal" },
      ],
    }
  );
  const png = Buffer.from(await res.arrayBuffer());
  return sharp(png).webp({ quality: 88 }).toBuffer();
}

export async function makeFeaturedImage(r: RevampCaseStudy): Promise<{ bytes: Buffer; alt: string; prompt: string; title: string }> {
  const prompt = illustrationPrompt(r);
  const [illustration, short, measure] = await Promise.all([generateIllustration(prompt), shortTitle(r), titleMeasure()]);
  // The short title, else the full headline, in at most three lines; else the hero number.
  const fit = [short, r.headline.trim()].filter(Boolean).map((t) => ({ t, fit: fitTitle(t, measure, { maxWidth: TITLE_MAX_LINE }) })).find((x) => x.fit);
  const bytes = await composeFeaturedImage(illustration, imageText(r), fit?.fit ?? null);
  return { bytes, alt: altText(r, fit?.t ?? ""), prompt, title: fit?.t ?? "" };
}
