// Featured image for an auto-drafted case study, 1600x900 WebP, in the callbox-featured-image skill's
// look (James, 2026-12-01: "like the blog featured images"):
//   left   the Callbox logo top-left, then a vertically centred block: a CASE STUDY label and a short
//          version of the case study title (Archivo 800, wdth 86), its outcome phrase in yellow, at
//          most three lines (the browser shrinks the type until it fits).
//   right  the skill's results ("dashboard") layout drawn from the campaign's own numbers: a glass
//          chart card with one bar per quarter (peak in gold, trend line), a gold badge with the
//          appointment total, and an outline badge with the top channel and its appointments.
// Every number on the image comes from the sheet (CallboxOne data), verbatim. No AI art: the image
// says something, and every week looks like the same set. Rendered by headless Chrome (lib/pdf.ts).

import { readFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenerativeAI } from "@google/generative-ai";
import sharp from "sharp";
import { FALLBACK_MODEL } from "@/lib/aiModels";
import { namesClient, titleCase } from "@/lib/narrative";
import { launchChrome } from "@/lib/pdf";
import type { RevampCaseStudy } from "@/lib/revamp";

export const IMAGE_W = 1600;
export const IMAGE_H = 900;
const INK = "#0E0E0E";
const PAPER = "#F4F2EC";
const YELLOW = "#FFCA09";

const fact = (r: RevampCaseStudy, label: string) => r.facts.find((f) => f.label.trim().toLowerCase() === label)?.value.trim() ?? "";
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ------------------------------------ title ------------------------------------ */

export const TITLE_MAX_WORDS = 10;
export const TITLE_MAX_CHARS = 70;
const NUM = /\d[\d,]*(?:\.\d+)?/g;
// Verbs Callbox headlines use. A headline with one needs a short title with one, so the title
// still reads as a sentence ("…Provider Books 355 Qualified Appointments", not "…Provider 355…").
const VERB = /\b(generates?|builds?|books?|drives?|secures?|lands?|fills?|grows?|creates?|wins?|expands?|reaches?|sets?|delivers?|opens?|turns?|boosts?|achieves?|gains?|adds?|scales?|doubles?|triples?|accelerates?|converts?|engages?|connects?|breaks?)\b/i;

const CLIENT_NOUN = /\b(provider|company|firm|agency|vendor|developer|manufacturer|distributor|reseller|platform|startup|consultancy|brand|business|msp|integrator|carrier|operator|supplier|publisher|retailer)\b/i;

// Is this short title safe to print? Short, never names the client, every number in it is one the
// headline already has (no new facts), and it keeps a verb.
export function titleIssue(title: string, r: RevampCaseStudy): string {
  const t = title.trim();
  if (!t) return "empty";
  if (t.split(/\s+/).length > TITLE_MAX_WORDS || t.length > TITLE_MAX_CHARS) return "too long";
  if (!r.unbranded && namesClient(t, r.clientName, fact(r, "industry"))) return "names the client";
  const allowed = new Set((r.headline.match(NUM) || []).map((n) => n.replace(/,/g, "")));
  if ((t.match(NUM) || []).some((n) => !allowed.has(n.replace(/,/g, "")))) return "a number the headline doesn't have";
  if (VERB.test(r.headline) && !VERB.test(t)) return "no verb";
  // The client type keeps its noun ("Provider"), so "China-Based … Provider" can't become "Chinese Telecom".
  const noun = CLIENT_NOUN.exec(r.headline)?.[0];
  if (noun && !new RegExp(`\\b${noun}\\b`, "i").test(t)) return "drops the client noun";
  // "Qualified" is the strength of the claim: "355 Appointments" undersells "355 Qualified Appointments".
  if (/\bqualified\b/i.test(r.headline) && !/\bqualified\b/i.test(t)) return "drops Qualified";
  return "";
}

// The yellow phrase: the AI's pick when it is part of the title, else the sheet's headline
// highlight when the title contains it, else the outcome from the first number on.
export function pickHighlight(title: string, aiPick: string, sheetHighlight: string): string {
  const has = (p: string) => Boolean(p.trim()) && title.toLowerCase().includes(p.trim().toLowerCase());
  const take = (p: string) => {
    const at = title.toLowerCase().indexOf(p.trim().toLowerCase());
    return title.slice(at, at + p.trim().length);
  };
  if (has(aiPick)) return take(aiPick);
  if (has(sheetHighlight)) return take(sheetHighlight);
  const n = /\d/.exec(title);
  return n ? title.slice(n.index).trim() : "";
}

// A shorter version of the headline for the image, with its outcome phrase (Gemini Flash), checked
// by titleIssue. Falls back to the headline itself.
export async function shortTitle(r: RevampCaseStudy): Promise<{ title: string; highlight: string }> {
  const headline = r.headline.trim();
  const key = process.env.GEMINI_API_KEY;
  const fallback = { title: headline, highlight: pickHighlight(headline, "", r.headlineHighlight) };
  if (!headline || !key) return fallback;
  const prompt = [
    "Rewrite this B2B case study headline as a short title for its featured image.",
    "Rules: at most 9 words and 60 characters. Title Case. It must read as a sentence: keep the client type, the headline's verb and the outcome (shape: [client type] [verb] [outcome]).",
    "Describe the client by type as the headline does, keeping its noun (Provider, Company, Firm, Agency…), keeping the word \"Qualified\" if the headline has it, and where it is based if the headline says so; a short form of the industry is fine (\"China-Based Telecom Provider\"), but never turn it into a nationality (not \"Chinese Telecom\") and never use a company name. Keep at most one number, and only a number that is in the headline. Drop the market, region or duration first if it is too long. Add no facts or claims the headline doesn't make. No em dashes, no quotes, no ending punctuation.",
    'Also give "highlight": the outcome phrase of your title, copied exactly from it (usually the number and what it counts, e.g. "355 Qualified Appointments").',
    'Return JSON only: {"title": string, "highlight": string}',
    `Headline: ${headline}`,
  ].join("\n");
  try {
    const model = new GoogleGenerativeAI(key).getGenerativeModel(
      { model: FALLBACK_MODEL, generationConfig: { temperature: 0.4, responseMimeType: "application/json" } },
      { timeout: 30_000 }
    );
    for (let i = 0; i < 2; i++) {
      const raw = JSON.parse((await model.generateContent(prompt)).response.text());
      const t = String(raw?.title ?? "").replace(/[\s"'“”.]+$/g, "").replace(/^["'“”\s]+/, "").replace(/\s*[—–]\s*/g, ": ").trim();
      if (titleIssue(t, r)) continue;
      // Same Title Case as the headlines ("in", "of", "across" stay lowercase).
      const title = titleCase(t);
      return { title, highlight: pickHighlight(title, String(raw?.highlight ?? ""), r.headlineHighlight) };
    }
  } catch {
    // the headline is used instead
  }
  return fallback;
}

/* ------------------------------------ data ------------------------------------ */

// "Q3 2025" -> "Q3 '25"; "Aug–Sep 2025" -> "Aug–Sep '25".
export const shortPeriod = (label: string) => label.replace(/\b(19|20)(\d{2})\b/, "'$2");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// The chart's label for a period. The period still running is often labelled by its months
// ("Oct–Nov 2026"), which is wider than the others and crowds its neighbour: it shows as its quarter
// ("Q4 '26"; its bar is dashed). A launch period keeps its months (it is shorter than a quarter).
export function chartLabel(label: string, running: boolean): string {
  const m = /^([A-Za-z]{3})[A-Za-z]*\b.*?\b((?:19|20)\d{2})\b/.exec(label.trim());
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  if (running && month >= 0) return `Q${Math.floor(month / 3) + 1} '${m![2].slice(2)}`;
  return shortPeriod(label);
}

export type ImageData = {
  title: string;
  highlight: string;
  bars: { label: string; count: number; gold: boolean; partial: boolean }[];
  metric: { value: string; label: string } | null;
  stat: string;
};

// Everything on the image besides the title, from the sheet's data.
export function imageData(r: RevampCaseStudy, title: string, highlight: string): ImageData {
  const periods = r.progression.quarters.filter((q) => q.count !== null).slice(-6);
  const full = periods.filter((q) => !q.isPartial);
  const peak = Math.max(0, ...full.map((q) => q.count ?? 0));
  const bars = periods.map((q) => ({
    label: chartLabel(q.label, q.isPartial),
    count: q.count ?? 0,
    // The peak among full quarters; a quarter still running is never the highlight.
    gold: !q.isPartial && (q.isPeak || ((q.count ?? 0) === peak && peak > 0)),
    partial: q.isPartial,
  }));
  const stat = r.heroStats.find((s) => /appointment/i.test(s.label)) ?? r.heroStats[0] ?? null;
  const tracked = r.channels.rows.filter((c) => c.appointments !== null && c.appointments > 0);
  const top = [...tracked].sort((a, b) => (b.appointments ?? 0) - (a.appointments ?? 0))[0];
  const period = fact(r, "period measured");
  const months = /(\d+)\s+months?/i.exec(period);
  const place = [fact(r, "market"), months ? `${months[1]} month${months[1] === "1" ? "" : "s"}` : ""].filter(Boolean).join(" · ");
  return {
    title,
    highlight,
    bars,
    metric: stat ? { value: stat.value, label: stat.label } : null,
    // Only one total on the image (the gold badge). Channel-tracked appointments can add up to less
    // than it (338 of 355), so the share isn't shown as "x of y".
    stat: top && tracked.length > 1 ? `Top channel: ${top.name} · ${top.appointments} appointments` : place,
  };
}

/* ------------------------------------ html ------------------------------------ */

type Assets = { archivo: string; mono: string; logo: string }; // fonts as base64, logo as SVG markup

// The title with its yellow phrase; the last two words are kept together (no orphan word).
export function titleHtml(title: string, highlight: string): string {
  const at = highlight ? title.indexOf(highlight) : -1;
  const parts = at < 0 ? [title, "", ""] : [title.slice(0, at), highlight, title.slice(at + highlight.length)];
  const glue = (s: string) => s.replace(/ (\S+)$/, " $1");
  // The last space of the whole title joins its last two words, in whichever part it falls.
  const lastPart = parts[2].trim() ? 2 : parts[1].trim() ? 1 : 0;
  parts[lastPart] = glue(parts[lastPart]);
  const [a, b, c] = parts.map(esc);
  return b ? `${a}<span class="yellow">${b}</span>${c}` : a;
}

function chartSvg(bars: ImageData["bars"], cw: number, ch: number): string {
  const n = bars.length;
  const base = 330;
  const top = 150; // the tallest bar's top: room above for its value and the trend line, under the card header
  const bw = n > 4 ? 50 : 64;
  const gap = n > 1 ? (cw - 80 - n * bw) / (n - 1) : 0;
  const max = Math.max(1, ...bars.map((b) => b.count));
  const tops: [number, number][] = [];
  const shapes = bars
    .map((b, i) => {
      const x = n > 1 ? 40 + i * (bw + gap) : cw / 2 - bw / 2;
      const y = base - Math.max(0.06, b.count / max) * (base - top);
      // The trend line runs above the value labels (which sit 24px over the bar).
      tops.push([x + bw / 2, y - 58]);
      const fill = b.gold
        ? 'fill="url(#barGold)"'
        : `fill="${PAPER}" fill-opacity=".05" stroke="${PAPER}" stroke-opacity=".5" stroke-width="1.5"${b.partial ? ' stroke-dasharray="5 5"' : ""}`;
      return [
        `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${bw}" height="${(base - y).toFixed(0)}" rx="10" ${fill}/>`,
        b.gold ? `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${bw}" height="10" rx="5" fill="#FFE27A"/>` : "",
        `<text x="${(x + bw / 2).toFixed(0)}" y="${(y - 24).toFixed(0)}" text-anchor="middle" class="bv${b.gold ? " gold" : ""}">${esc(String(b.count))}</text>`,
        `<text x="${(x + bw / 2).toFixed(0)}" y="${base + 34}" text-anchor="middle" class="bl">${esc(b.label)}</text>`,
      ].join("");
    })
    .join("");
  const grid = [170, 230, 290].map((y) => `<line x1="40" x2="${cw - 40}" y1="${y}" y2="${y}" stroke="${PAPER}" stroke-opacity=".07" stroke-dasharray="3 6"/>`).join("");
  // The trend line stops at the last full quarter: a quarter still running has fewer appointments
  // so far, and a line dropping into it reads as performance falling off. Its dashed bar shows it.
  const line = tops.filter((_, i) => !bars[i].partial);
  const peak = tops[bars.findIndex((b) => b.gold)] ?? line[line.length - 1];
  return `<svg viewBox="0 0 ${cw} ${ch}" width="${cw}" height="${ch}" style="position:absolute; inset:0;">
      <defs>
        <linearGradient id="barGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE27A"/><stop offset=".4" stop-color="${YELLOW}"/><stop offset="1" stop-color="${YELLOW}" stop-opacity=".25"/></linearGradient>
              </defs>
      ${grid}
      <line x1="40" x2="${cw - 40}" y1="${base}" y2="${base}" stroke="${PAPER}" stroke-opacity=".25"/>
      ${shapes}
      ${line.length > 1 ? (() => {
        const pts = line.map(([x, y]) => `${x.toFixed(0)},${y.toFixed(0)}`).join(" ");
        // A wide faint stroke under the line stands in for a blur glow.
        return `<polyline points="${pts}" fill="none" stroke="${YELLOW}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".12"/><polyline points="${pts}" fill="none" stroke="${YELLOW}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".95"/>`;
      })() : ""}
      ${peak ? `<circle cx="${peak[0].toFixed(0)}" cy="${peak[1].toFixed(0)}" r="15" fill="${YELLOW}" fill-opacity=".25"/><circle cx="${peak[0].toFixed(0)}" cy="${peak[1].toFixed(0)}" r="7" fill="${YELLOW}"/>` : ""}
    </svg>`;
}

export function buildImageHtml(d: ImageData, a: Assets): string {
  const cw = 560;
  const ch = 440;
  const chart = d.bars.length
    ? `<div class="card" style="left:110px; top:230px; width:${cw}px; height:${ch}px;">
    <div class="card-hd"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="lbl2">Appointments per quarter</span></div>
    ${chartSvg(d.bars, cw, ch)}
  </div>`
    : "";
  const metric = d.metric
    ? // Right edge 90px from the image edge, like the logo on the left.
      `<div class="metric" style="right:${d.bars.length ? 90 : 280}px; top:${d.bars.length ? 120 : 330}px;"><b>${esc(d.metric.value)}</b><span>${esc(d.metric.label)}</span></div>`
    : "";
  const stat = d.stat ? `<div class="statb" style="left:${d.bars.length ? 40 : 200}px; top:${d.bars.length ? 640 : 520}px;">${esc(d.stat)}</div>` : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)}</title>
<style>
  @font-face { font-family:'Archivo'; src:url(data:font/woff2;base64,${a.archivo}) format('woff2'); font-weight:100 900; font-stretch:62% 125%; }
  @font-face { font-family:'IBM Plex Mono'; src:url(data:font/woff2;base64,${a.mono}) format('woff2'); font-weight:600; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:${IMAGE_W}px; height:${IMAGE_H}px; overflow:hidden; background:${INK}; color:${PAPER}; position:relative; }
  .bg { position:absolute; inset:0; z-index:0;
    background-image:
      radial-gradient(circle at 62% 50%, rgba(255,202,9,.17) 0%, transparent 42%),
      radial-gradient(circle at 15% 25%, rgba(255,255,255,.035) 0%, transparent 40%),
      linear-gradient(to right, rgba(255,255,255,.032) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255,255,255,.032) 1px, transparent 1px);
    background-size:100% 100%,100% 100%,48px 48px,48px 48px; }
  .left { position:absolute; left:0; top:0; width:50%; height:100%; padding:64px 0 64px 90px; display:flex; flex-direction:column; z-index:5; }
  .logo svg { height:44px; width:auto; display:block; }
  .block { margin:auto 0; display:flex; flex-direction:column; align-items:flex-start; gap:28px; }
  .eyebrow { padding:9px 18px; border-radius:999px; border:1.5px solid rgba(255,202,9,.7); color:${YELLOW};
    font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:15px; letter-spacing:.16em; text-transform:uppercase; }
  h1 { font-family:'Archivo',sans-serif; font-weight:800; font-variation-settings:'wdth' 86; font-stretch:86%;
       letter-spacing:-.025em; font-size:90px; line-height:1.02; max-width:680px; }
  h1 .yellow { color:${YELLOW}; }
  .right { position:absolute; left:50%; top:0; width:50%; height:100%; z-index:3; }
  /* Flat fill and border, no big blurred shadow: on Vercel's software-rendered Chrome the shadow and
     a blur filter came out as hard horizontal bands across the card. */
  .card { position:absolute; border-radius:32px; background:rgba(255,255,255,.045); border:1px solid rgba(255,255,255,.16); }
  .card-hd { position:absolute; left:28px; top:24px; display:flex; align-items:center; gap:7px; z-index:2; }
  .card-hd .dot { width:9px; height:9px; border-radius:50%; background:rgba(244,242,236,.25); }
  .lbl2 { margin-left:12px; font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:13px; letter-spacing:.14em; text-transform:uppercase; color:${PAPER}; opacity:.7; }
  .bv { font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:15px; fill:${PAPER}; opacity:.75; }
  .bv.gold { fill:${YELLOW}; opacity:1; }
  .bl { font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:13px; letter-spacing:.06em; fill:${PAPER}; opacity:.6; }  .metric { position:absolute; z-index:4; display:flex; flex-direction:column; gap:6px; padding:20px 28px; border-radius:24px;
    background:linear-gradient(140deg, #FFE27A, ${YELLOW} 55%, #D9A800); box-shadow:0 24px 50px rgba(0,0,0,.55), 0 0 50px rgba(255,202,9,.35); color:${INK}; }
  .metric b { font-family:'Archivo',sans-serif; font-weight:800; font-variation-settings:'wdth' 86; font-size:56px; line-height:.95; letter-spacing:-.02em; }
  .metric span { font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:13px; letter-spacing:.12em; text-transform:uppercase; }
  .statb { position:absolute; z-index:4; padding:16px 24px; border-radius:20px; border:1.5px solid rgba(244,242,236,.55); background:rgba(20,20,20,.75);
    box-shadow:0 20px 40px rgba(0,0,0,.5); font-family:'IBM Plex Mono',monospace; font-weight:600; font-size:15px;
    letter-spacing:.12em; text-transform:uppercase; color:${PAPER}; white-space:nowrap; }
</style></head>
<body>
<div class="bg"></div>
<div class="left">
  <div class="logo">${a.logo}</div>
  <div class="block">
    <div class="eyebrow">Case study</div>
    <h1 id="t">${titleHtml(d.title, d.highlight)}</h1>
  </div>
</div>
<div class="right">${chart}${metric}${stat}</div>
</body></html>`;
}

/* ----------------------------------- render ----------------------------------- */

const asset = (...p: string[]) => readFile(path.join(process.cwd(), "assets", "featured-image", ...p));

export async function renderImage(d: ImageData): Promise<Buffer> {
  const [archivo, mono, logo] = await Promise.all([asset("Archivo-Variable-latin.woff2"), asset("IBMPlexMono-SemiBold-latin.woff2"), asset("callbox-logo.svg")]);
  const html = buildImageHtml(d, { archivo: archivo.toString("base64"), mono: mono.toString("base64"), logo: logo.toString("utf8") });
  const browser = await launchChrome({ width: IMAGE_W, height: IMAGE_H });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 30_000 });
    // At most three lines: shrink from 90px until the title fits.
    await page.evaluate(async () => {
      await document.fonts.ready;
      const h = document.getElementById("t")!;
      for (let size = 90; size >= 52; size -= 2) {
        h.style.fontSize = `${size}px`;
        // Three lines at most, and no line wider than the title column (the last two words are
        // glued together, so they can't wrap on their own).
        if (h.getBoundingClientRect().height <= size * 1.02 * 3 + 2 && h.scrollWidth <= h.clientWidth + 1) break;
      }
    });
    const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: IMAGE_W, height: IMAGE_H } });
    return sharp(Buffer.from(png)).webp({ quality: 88 }).toBuffer();
  } finally {
    await browser.close().catch(() => {});
  }
}

export async function makeFeaturedImage(r: RevampCaseStudy): Promise<{ bytes: Buffer; alt: string; title: string }> {
  const { title, highlight } = await shortTitle(r);
  const bytes = await renderImage(imageData(r, title, highlight));
  return { bytes, alt: `Callbox case study: ${title}`, title };
}
