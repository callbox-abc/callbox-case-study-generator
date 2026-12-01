// "Case Study of the Week": one client from the weekly snapshot (lib/topClients.ts) put in the
// spotlight. Rules (James, 2026-12-01):
//   - the most active of the 5 (the snapshot's order: appointments in the last 30 days),
//   - never a client that was Case Study of the Week before (any week, any campaign of it),
//   - never a client that already has a CMS draft made from its import.
// When none of the 5 qualifies there is no Case Study of the Week that week.
// Pure functions only: storage is in lib/topClients.ts.

import { pendingFields } from "@/lib/narrative";
import type { RevampCaseStudy } from "@/lib/revamp";
import type { TopClient } from "@/lib/topClients";

// The Monday auto-draft of the week's pick (lib/autoDraft.ts), as the import panel shows it.
export type AutoDraftPhase = "sheet" | "image" | "cms" | "pdf" | "done";
export type AutoDraftView = {
  cycle: string;
  clientAccountId: number;
  status: "running" | "done" | "failed";
  phase: AutoDraftPhase;
  key: string; // the client's saved entry (Recently imported clients)
  cmsDraft: { id: number; editLink: string } | null;
  image: { id: number; url: string } | null;
  pdf: { id: number; url: string } | null;
  leftEmpty: string[]; // fields the data can't back, for the team to fill
  notes: string[];
  error: string | null;
  updatedAt: string;
  emailedAt: string | null; // when the "draft is ready" email went to the team
};

// Fields the auto-draft leaves for the team: what no data backs (no guessing), plus anything the
// AI could not ground or that the checks removed.
const FIELD_LABELS: Record<string, string> = {
  headline: "Headline",
  dek: "Dek",
  subDek: "Sub-dek",
  "situation.heading": "Situation heading",
  "situation.body": "Situation text",
  "situation.pullStat": "Pull stat",
  "channels.heading": "Channels heading",
  "channels.intro": "Channels intro",
  "channels.takeaways": "Channel takeaways",
  "primaryContact.heading": "Contact heading",
  "primaryContact.intro": "Contact intro",
  "primaryContact.context": "Contact context",
  "primaryContact.pressures": "Role pressures",
  "primaryContact.partnerReasons": "Partner reasons",
  "howItRan.heading": "How it ran heading",
  "howItRan.steps": "How it ran steps",
  "howItRan.rolesHeading": "Roles heading",
  "howItRan.rolesIntro": "Roles intro",
  "progression.heading": "Progression heading",
  "progression.body": "Progression text",
  "progression.quarterNotes": "Quarter notes",
  "funnel.heading": "Funnel heading",
  "funnel.intro": "Funnel intro",
  "whatChanged.heading": "What changed heading",
  "whatChanged.outcomes": "Outcomes",
  "whereNext.heading": "Where next heading",
  "whereNext.intro": "Where next intro",
  "whereNext.recommendations": "Recommendations",
  "seo.title": "SEO title",
  "seo.metaDescription": "Meta description",
  "seo.focusKeyword": "Focus keyword",
  "seo.slug": "URL slug",
};
const CLIENT_FACTS = ["Industry", "Headquarters", "Company size", "Client since"];

export function leftEmpty(r: RevampCaseStudy): string[] {
  const out: string[] = [];
  if (!r.clientName.trim()) out.push("Client name");
  const facts = new Set(r.facts.map((f) => f.label.trim().toLowerCase()));
  for (const f of CLIENT_FACTS) if (!facts.has(f.toLowerCase())) out.push(f);
  if (!r.primaryContact.role.trim()) out.push("Primary contact (no role in HubSpot)");
  if (!r.whatChanged.quote.text.trim()) out.push("Client quote");
  for (const k of pendingFields(r)) out.push(FIELD_LABELS[k] ?? k);
  return out;
}

// One past Case Study of the Week. Several ids are kept so a client is recognized again whichever
// campaign of it ranks next time.
export type FeaturedEntry = {
  cycle: string; // the Monday it was picked for
  name: string;
  clientId: number; // CallboxOne client
  clientAccountId: number; // CallboxOne campaign
  companyId: string | null; // HubSpot company
};

export type FeaturedSkip = { name: string; why: "featured before" | "has a CMS draft" };

// Stored on the snapshot. `clientAccountId` null = none of the 5 qualified.
export type Featured = {
  clientAccountId: number | null;
  skipped: FeaturedSkip[];
};

export function featuredBefore(c: TopClient, history: FeaturedEntry[]): FeaturedEntry | null {
  const companyId = c.company?.companyId ?? null;
  return (
    history.find(
      (h) =>
        h.clientAccountId === c.campaign.clientAccountId ||
        (h.clientId > 0 && h.clientId === c.campaign.clientId) ||
        (companyId !== null && h.companyId === companyId)
    ) ?? null
  );
}

// `history` = earlier weeks only. `drafted` = campaign ids (clientAccountId) whose import already
// has a CMS draft. `current` = this week's pick from an earlier run of the same week: it is kept
// while it is still among the 5, even once the team has made its CMS draft (that's the point).
export function chooseFeatured(
  clients: TopClient[],
  history: FeaturedEntry[],
  drafted: Set<number>,
  current: FeaturedEntry | null = null
): Featured {
  const skipped: FeaturedSkip[] = [];
  const kept = current ? clients.find((c) => featuredBefore(c, [current]) && !featuredBefore(c, history)) : undefined;
  if (kept) return { clientAccountId: kept.campaign.clientAccountId, skipped };
  for (const c of clients) {
    if (featuredBefore(c, history)) {
      skipped.push({ name: c.name, why: "featured before" });
      continue;
    }
    if (drafted.has(c.campaign.clientAccountId)) {
      skipped.push({ name: c.name, why: "has a CMS draft" });
      continue;
    }
    return { clientAccountId: c.campaign.clientAccountId, skipped };
  }
  return { clientAccountId: null, skipped };
}

export const featuredEntry = (cycle: string, c: TopClient): FeaturedEntry => ({
  cycle,
  name: c.name,
  clientId: c.campaign.clientId,
  clientAccountId: c.campaign.clientAccountId,
  companyId: c.company?.companyId ?? null,
});

// Adds or replaces the week's entry (a re-run of the same week never adds a second one), and
// removes it when that week ends up with no pick.
export function withWeek(history: FeaturedEntry[], cycle: string, entry: FeaturedEntry | null): FeaturedEntry[] {
  const others = history.filter((h) => h.cycle !== cycle);
  return entry ? [...others, entry].sort((a, b) => a.cycle.localeCompare(b.cycle)) : others;
}
