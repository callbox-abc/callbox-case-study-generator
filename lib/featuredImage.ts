// Featured image for an auto-drafted case study: a Gemini illustration (no text, no client name)
// placed in the Callbox frame (#0E0E0E ink, yellow accent, logo), 1600x900 WebP.
// The title is never baked in: the page's H1 already shows it.

import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { RevampCaseStudy } from "@/lib/revamp";

export const IMAGE_W = 1600;
export const IMAGE_H = 900;
const MODEL = () => process.env.FEATURED_IMAGE_MODEL || "gemini-3-pro-image";
const INK = "#0E0E0E";
const YELLOW = "#FFCA09";

const fact = (r: RevampCaseStudy, label: string) => r.facts.find((f) => f.label.trim().toLowerCase() === label)?.value.trim() ?? "";

// What the illustration shows: the client's field and the program's channels, never the client.
export function illustrationPrompt(r: RevampCaseStudy): string {
  const industry = r.unbranded ? "" : fact(r, "industry");
  const solution = r.unbranded ? "" : r.solutionLines.trim();
  const channels = r.channels.rows.map((c) => c.name).filter(Boolean);
  const subject = [industry && `a ${industry.toLowerCase()} company`, solution && `offering ${solution.toLowerCase()}`].filter(Boolean).join(" ") || "a B2B company";
  return [
    `Editorial concept illustration for a B2B lead generation case study about ${subject}.`,
    `Visual metaphor: a precise outreach pipeline turning a wide field of prospects into a few qualified sales appointments${channels.length ? `, reached through ${channels.join(", ")}` : ""}.`,
    "Minimalist 3D rendering, dark charcoal background (#0E0E0E), warm yellow (#FFCA09) and amber light accents, clean studio lighting, depth of field, premium corporate feel.",
    "Keep the left third of the frame dark and calm (negative space). Main subject on the right.",
    "Absolutely no text, letters, numbers, logos, brand names, user interfaces with writing, or human faces.",
    "Wide 16:9 landscape.",
  ].join(" ");
}

export function altText(r: RevampCaseStudy): string {
  const industry = r.unbranded ? "" : fact(r, "industry");
  return `Callbox case study illustration: B2B lead generation${industry ? ` for ${industry.toLowerCase()}` : ""}`;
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

// The Callbox frame over the illustration: a dark fade on the left, the logo, a yellow rule.
async function frame(): Promise<Buffer> {
  const logo = await readFile(path.join(process.cwd(), "public", "callbox-logo.svg"));
  const logoPng = await sharp(logo).resize({ width: 300 }).png().toBuffer();
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_W}" height="${IMAGE_H}">
      <defs>
        <linearGradient id="fade" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="${INK}" stop-opacity="0.92"/>
          <stop offset="0.38" stop-color="${INK}" stop-opacity="0.55"/>
          <stop offset="0.62" stop-color="${INK}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="${IMAGE_W}" height="${IMAGE_H}" fill="url(#fade)"/>
      <rect x="80" y="${IMAGE_H - 96}" width="120" height="8" rx="4" fill="${YELLOW}"/>
    </svg>`
  );
  return sharp({ create: { width: IMAGE_W, height: IMAGE_H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: overlay, top: 0, left: 0 },
      { input: logoPng, top: 40, left: 48 },
    ])
    .png()
    .toBuffer();
}

export async function composeFeaturedImage(illustration: Buffer): Promise<Buffer> {
  const base = await sharp(illustration).resize(IMAGE_W, IMAGE_H, { fit: "cover", position: "right" }).toBuffer();
  return sharp(base)
    .composite([{ input: await frame(), top: 0, left: 0 }])
    .webp({ quality: 88 })
    .toBuffer();
}

export async function makeFeaturedImage(r: RevampCaseStudy): Promise<{ bytes: Buffer; alt: string; prompt: string }> {
  const prompt = illustrationPrompt(r);
  const bytes = await composeFeaturedImage(await generateIllustration(prompt));
  return { bytes, alt: altText(r), prompt };
}
