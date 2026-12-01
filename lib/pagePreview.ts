// Page preview (James, 2026-12-01): the sheet as the revamp case study page on callboxinc.com, inside
// the generator, standalone (no WordPress, no website code). This file is the pure part: what each
// view (Locked / Unlocked) shows, in the site's order and wording. The look is in
// components/preview/CaseStudyPage.tsx.
//
// Copied from the live sandbox /case-studies/preview/it-services-provider/ on 2026-12-01 (its
// markup, tokens and gate rules, case-study-revamp/gating-map.md). When v0 changes the site, this
// preview does not follow by itself.

import { exportable } from "@/lib/unbranded";
import type { RevampCaseStudy, TitledItem } from "@/lib/revamp";

export type SectionId = "situation" | "channels" | "primaryContact" | "howItRan" | "progression" | "funnel" | "whatChanged" | "whereNext";
export type PreviewView = "locked" | "unlocked";

export const SECTION_LABEL: Record<SectionId, string> = {
  situation: "The situation",
  channels: "Where the pipeline came from",
  primaryContact: "The primary contact",
  howItRan: "How it ran",
  progression: "The progression",
  funnel: "Pre-close progression",
  whatChanged: "What changed",
  whereNext: "Where it goes next",
};
const ORDER: SectionId[] = ["situation", "channels", "primaryContact", "howItRan", "progression", "funnel", "whatChanged", "whereNext"];

const t = (s: string | undefined | null) => (s ?? "").trim();
const has = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);
const items = (xs: TitledItem[]) => xs.filter((x) => t(x.title) || t(x.body));
const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A section renders when it has something to show beyond its heading.
export function sectionHasContent(r: RevampCaseStudy, id: SectionId): boolean {
  switch (id) {
    case "situation":
      return Boolean(t(r.situation.heading) || r.situation.body.some(t) || t(r.situation.pullStat));
    case "channels":
      return r.channels.rows.some((x) => t(x.name));
    case "primaryContact":
      return Boolean(t(r.primaryContact.role) || items(r.primaryContact.pressures).length);
    case "howItRan":
      return items(r.howItRan.steps).length > 0 || r.howItRan.roles.some((x) => has(x.count));
    case "progression":
      return r.progression.quarters.some((q) => has(q.count));
    case "funnel":
      return r.funnel.stages.some((s) => has(s.value));
    case "whatChanged":
      return r.whatChanged.outcomes.some(t) || Boolean(t(r.whatChanged.quote.text));
    case "whereNext":
      return items(r.whereNext.recommendations).length > 0;
  }
}

// "US-Based IT Services Provider Generates 111 ..." -> "US-Based IT Services Provider": the client
// type the headline opens with (headlines name the client by type, never by name).
const VERB = /\s(?:Generates|Generated|Builds|Built|Books|Booked|Drives|Drove|Secures|Secured|Lands|Landed|Achieves|Achieved|Reaches|Reached|Creates|Created|Gains|Gained|Expands|Expanded|Wins|Won|Sets|Set|Works|Worked|Fills|Filled|Opens|Opened|Grows|Grew|Delivers|Delivered|Captures|Captured|Earns|Earned|Doubles|Doubled|Turns|Turned)\s/;
export function clientType(headline: string): string {
  const h = t(headline).replace(/^How\s+(?:an?\s+)?/i, "");
  const m = VERB.exec(h);
  return m && m.index > 0 ? h.slice(0, m.index) : "";
}

export type PreviewFact = { label: string; value: string; locked?: string };
export type Teaser = {
  id: SectionId;
  num: string;
  label: string;
  heading: string;
  hook: string;
  buyerRole?: string;
  silhouette?: { heights: number[]; peak: number; partial: number };
};
export type PreviewSection = { id: SectionId; num: string; label: string; mode: "full" | "teaser" };

export type PreviewModel = {
  sheet: RevampCaseStudy; // what the page shows (an unbranded case study: client details stripped)
  view: PreviewView;
  gated: boolean; // the gate is on and the view is locked
  eyebrow: string; // under the CASE STUDY pill
  nameLocked: boolean; // "Name in the full case study" chip
  facts: PreviewFact[];
  sections: PreviewSection[]; // what renders in the body, in order
  teasers: Teaser[]; // the "Inside the full case study" list (locked only)
  unlockPromise: string;
  alsoInside: string;
  missing: string[]; // what the page would show empty (for the toolbar note)
};

const factValue = (r: RevampCaseStudy, label: string) => t(r.facts.find((f) => f.label.trim().toLowerCase() === label)?.value);

export function previewModel(input: RevampCaseStudy, view: PreviewView): PreviewModel {
  const r = exportable(input);
  const gated = view === "locked" && r.gate.enabled;
  const present = ORDER.filter((id) => sectionHasContent(r, id));
  const num = (id: SectionId) => String(present.indexOf(id) + 1).padStart(2, "0");

  // Locked: every section up to the teaser one renders; the teaser one renders as a teaser (heading,
  // intro, masked table, fade); the rest only appear in the "Inside" list.
  // (A teaser section the sheet doesn't have: the sections before where it would be stay open.)
  const until = present.indexOf(r.gate.teaserUntil);
  const after = present.findIndex((id) => ORDER.indexOf(id) > ORDER.indexOf(r.gate.teaserUntil));
  const firstHidden = until >= 0 ? until + 1 : after >= 0 ? after : present.length;
  const sections: PreviewSection[] = (gated ? present.slice(0, firstHidden) : present).map((id, i) => ({
    id,
    num: num(id),
    label: SECTION_LABEL[id],
    mode: gated && i === until ? "teaser" : "full",
  }));
  const hidden = gated ? present.slice(until >= 0 ? until : firstHidden) : [];
  const teasers = hidden.map((id) => {
    const x = teaser(r, id, num(id));
    return { ...x, hook: x.hook.charAt(0).toUpperCase() + x.hook.slice(1) };
  });

  const type = clientType(r.headline);
  const name = r.unbranded ? "" : t(r.clientName);
  const nameLocked = gated || r.unbranded;
  const eyebrow = [nameLocked ? type : name || type, t(r.solutionLines), t(r.country)].filter(Boolean).join(" · ");

  const since = factValue(r, "client since");
  const facts: PreviewFact[] = r.facts
    .filter((f) => t(f.label))
    .map((f) => {
      const label = t(f.label);
      const key = label.toLowerCase();
      const value = t(f.value);
      if (!gated) return { label, value };
      if (key === "headquarters" && value.includes(",")) return { label, value: value.split(",").pop()!.trim(), locked: "City in the full case study" };
      if (key === "program growth") return { label, value: "", locked: since ? `How the program grew since ${since}` : "How the program grew" };
      return { label, value };
    });

  const promise = teasers.map((x) => promiseOf(r, x.id)).filter(Boolean);
  const unlockPromise = `Unlock the full case study: ${[r.unbranded ? "" : "the client's name", ...promise].filter(Boolean).join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
  const lockedFacts = facts.filter((f) => f.locked).map((f) => (f.label.toLowerCase() === "headquarters" ? "headquarters" : f.locked!.replace(/^How/, "how")));
  const also = [r.unbranded ? "" : "the client's name", ...lockedFacts].filter(Boolean);
  const alsoInside = also.length ? `Also inside: ${also.join(", ").replace(/, ([^,]*)$/, ", and $1")}.` : "";

  const missing: string[] = [];
  if (!t(r.headline)) missing.push("headline");
  if (!r.heroStats.some((s) => t(s.value))) missing.push("hero stats");
  for (const id of ORDER) if (!present.includes(id) && id !== "funnel") missing.push(SECTION_LABEL[id].toLowerCase());

  return { sheet: r, view, gated, eyebrow, nameLocked, facts, sections, teasers, unlockPromise, alsoInside, missing };
}

function totalAppointments(r: RevampCaseStudy): number {
  const stat = r.heroStats.find((s) => /appointment/i.test(s.label));
  const n = Number(String(stat?.value ?? "").replace(/[^\d.]/g, ""));
  if (Number.isFinite(n) && n > 0) return n;
  return r.channels.rows.reduce((s, x) => s + (x.appointments ?? 0), 0);
}

function teaser(r: RevampCaseStudy, id: SectionId, n: string): Teaser {
  const base = { id, num: n, label: SECTION_LABEL[id] };
  switch (id) {
    case "channels": {
      const rows = r.channels.rows.filter((x) => has(x.appointments) && x.appointments! > 0);
      const top = [...rows].sort((a, b) => b.appointments! - a.appointments!)[0];
      const total = totalAppointments(r);
      const others = r.channels.rows.filter((x) => t(x.name)).length - 1;
      const hook =
        top && total
          ? `The channel behind ${Math.round((top.appointments! / total) * 100)}% of the ${fmt(total)} appointments${others > 0 ? `, and how the other ${others === 1 ? "one" : others === 2 ? "two" : others} compared` : ""}.`
          : "Which channel produced the appointments.";
      return { ...base, heading: t(r.channels.heading), hook };
    }
    case "primaryContact": {
      const p = items(r.primaryContact.pressures).length;
      const q = items(r.primaryContact.partnerReasons).length;
      const parts = [p && `The ${plural(p, "pressure")} on that role`, q && `the ${plural(q, "reason")} for a partner rather than a hire`].filter(Boolean) as string[];
      const hook = parts.length ? `${parts.join(", and ")}.`.replace(/^the/, "The") : "Who the buyer was, and what they were carrying.";
      return { ...base, heading: t(r.primaryContact.heading), hook, buyerRole: t(r.primaryContact.role) || undefined };
    }
    case "howItRan": {
      const s = items(r.howItRan.steps).length;
      const roles = r.howItRan.roles.some((x) => has(x.count));
      const hook = [s && `The ${s}-step playbook`, roles && "which seniority levels said yes"].filter(Boolean).join(", and ");
      return { ...base, heading: t(r.howItRan.heading), hook: hook ? `${hook}.` : "How the program ran." };
    }
    case "progression": {
      const qs = r.progression.quarters.filter((q) => has(q.count) || q.isPartial);
      const max = Math.max(1, ...qs.map((q) => q.count ?? 0));
      const peakAt = qs.findIndex((q) => q.isPeak);
      const peak = peakAt >= 0 ? qs[peakAt] : null;
      return {
        ...base,
        heading: t(r.progression.heading),
        hook: peak && has(peak.count) ? `Which quarter peaked at ${fmt(peak.count)} appointments, quarter by quarter.` : "The program quarter by quarter.",
        silhouette: {
          heights: qs.map((q) => Math.max(10, Math.round(((q.count ?? 0) / max) * 100))),
          peak: peakAt,
          partial: qs.findIndex((q) => q.isPartial),
        },
      };
    }
    case "funnel":
      return { ...base, heading: t(r.funnel.heading), hook: "What happened after the appointments were set." };
    case "whatChanged": {
      const o = r.whatChanged.outcomes.filter(t).length;
      return { ...base, heading: t(r.whatChanged.heading), hook: o ? `${o === 1 ? "The outcome" : `${o} outcomes`} of the program.` : "What changed for the client." };
    }
    case "whereNext": {
      const m = items(r.whereNext.recommendations).length;
      return { ...base, heading: t(r.whereNext.heading), hook: m ? `The ${m === 1 ? "move" : `${m} moves`} Callbox recommends next.` : "What Callbox recommends next." };
    }
    case "situation":
      return { ...base, heading: t(r.situation.heading), hook: "The client's situation." };
  }
}

function promiseOf(r: RevampCaseStudy, id: SectionId): string {
  switch (id) {
    case "channels":
      return "appointments by channel";
    case "primaryContact":
      return t(r.primaryContact.role) ? "the buyer's role" : "the buyer";
    case "howItRan": {
      const s = items(r.howItRan.steps).length;
      return s ? `the ${s}-step playbook` : "how it ran";
    }
    case "progression":
      return "the quarter-by-quarter progression";
    case "funnel":
      return "what happened after the appointments";
    case "whatChanged": {
      const o = r.whatChanged.outcomes.filter(t).length;
      return o ? plural(o, "outcome") : "what changed";
    }
    case "whereNext": {
      const m = items(r.whereNext.recommendations).length;
      return m ? `${m} next ${m === 1 ? "move" : "moves"}` : "the next moves";
    }
    default:
      return "";
  }
}

// The headline with its highlight phrase marked (the site's yellow underline).
export function headlineParts(headline: string, highlight: string): { before: string; mark: string; after: string } {
  const h = t(headline);
  const hl = t(highlight);
  const at = hl ? h.toLowerCase().indexOf(hl.toLowerCase()) : -1;
  if (at < 0) return { before: h, mark: "", after: "" };
  return { before: h.slice(0, at), mark: h.slice(at, at + hl.length), after: h.slice(at + hl.length) };
}

// Share of a role in all role-counted appointments, rounded like the site ("40 · 36%").
export function rolesWithShare(r: RevampCaseStudy): { role: string; count: number; pct: number; top: boolean }[] {
  const rows = r.howItRan.roles.filter((x) => t(x.role) && has(x.count)) as { role: string; count: number }[];
  const sum = rows.reduce((s, x) => s + x.count, 0) || 1;
  const max = Math.max(...rows.map((x) => x.count), 0);
  return rows.map((x) => ({ role: x.role, count: x.count, pct: Math.round((x.count / sum) * 100), top: x.count === max }));
}
