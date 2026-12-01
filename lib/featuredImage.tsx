// Featured image for an auto-drafted case study, 1600x900 WebP (James, 2026-12-01: stat-led):
//   left   the Callbox logo, a CASE STUDY label, the hero number and its label, the client type
//          and market line, a yellow rule. Drawn by the app in the brand fonts (Archivo, IBM Plex
//          Mono) from the sheet's own data, verbatim: nothing is invented, and the headline is
//          never on the image (the page's H1 already shows it).
//   right  a Gemini illustration: one clean object, no text, letters, icons or logos (the model
//          garbles text and draws brand marks when channels are named, so none are named).

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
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

/* --------------------------------- illustration --------------------------------- */

export function illustrationPrompt(r: RevampCaseStudy): string {
  const industry = r.unbranded ? "" : fact(r, "industry");
  const field = industry ? `the ${industry.toLowerCase()} industry` : "B2B technology";
  return [
    `Premium editorial 3D illustration about B2B sales growth in ${field}.`,
    "One single sculptural hero object that suggests many scattered prospects being refined into a few glowing, qualified opportunities (for example a sleek glass prism or lens focusing scattered particles into a few bright spheres).",
    "Minimalist and clean: matte charcoal materials, warm yellow (#FFCA09) and amber light, soft studio lighting, shallow depth of field, plain very dark background (#0E0E0E).",
    "Place the object in the right half of the frame; keep the left half completely empty and dark, with no objects, for text that is added later.",
    "Strictly no text, letters, numbers, words, icons, symbols, pictograms, logos, brand marks, app or social media icons, screens, user interfaces, charts, people or faces.",
    "Wide 16:9 landscape.",
  ].join(" ");
}

export function altText(r: RevampCaseStudy): string {
  const t = imageText(r);
  const what = [t.value && `${t.value} ${t.label.toLowerCase()}`, t.type && `for a ${t.type.toLowerCase()} client`].filter(Boolean).join(" ");
  return `Callbox case study${what ? `: ${what}` : ""}`;
}

async function generateIllustration(prompt: string): Promise<Buffer> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set on the server.");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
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

export async function composeFeaturedImage(illustration: Buffer, text: ImageText): Promise<Buffer> {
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
            {text.value && (
              <div style={{ display: "flex", color: YELLOW, fontSize: valueSize(text.value), fontWeight: 800, lineHeight: 0.95, letterSpacing: -4 }}>
                {text.value}
              </div>
            )}
            {/* Long labels ("Prospect records worked across 12 lists") step down so they stay on one line. */}
            {text.label && (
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

export async function makeFeaturedImage(r: RevampCaseStudy): Promise<{ bytes: Buffer; alt: string; prompt: string }> {
  const prompt = illustrationPrompt(r);
  const bytes = await composeFeaturedImage(await generateIllustration(prompt), imageText(r));
  return { bytes, alt: altText(r), prompt };
}
