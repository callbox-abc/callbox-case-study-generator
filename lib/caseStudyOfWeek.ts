// "Case Study of the Week": one client from the weekly snapshot (lib/topClients.ts) put in the
// spotlight. Rules (James, 2026-12-01):
//   - never a client that was Case Study of the Week before (any week, any campaign of it),
//   - never a client that already has a CMS draft made from its import,
//   - of the rest: the one in the industry buyers asked about most in the last two weeks' website
//     forms (customer-success meeting links left out; related industries count as one family), then
//     the next most common industry, and so on; with no match (or no form data), the most active
//     (the snapshot's order: appointments in the last 30 days).
// When none of the 5 qualifies there is no Case Study of the Week that week.
// Pure functions only: storage is in lib/topClients.ts.

import { pendingFields } from "@/lib/narrative";
import type { RevampCaseStudy } from "@/lib/revamp";
import type { TopClient } from "@/lib/topClients";
import { groupOf, industryKey, industryName, rankDemand, type FormDemand } from "@/lib/industryDemand";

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

// Why this client: it is in an industry buyers asked about (form submissions, lib/industryDemand.ts),
// or (no top-5 client in any of those industries, or the form data couldn't be read) the most active.
export type FeaturedBasis =
  | {
      kind: "industry";
      industry: string; // the client's industry (HubSpot key, e.g. INFORMATION_TECHNOLOGY_AND_SERVICES)
      group: string; // the demand group it matched ("Technology", or one industry's name)
      topIndustry: string; // the group's most common industry in the form submissions
      count: number; // form submissions in the group
      rank: number; // 1 = the most common group
      submissions: number; // all form submissions counted
      since: string; // YYYY-MM-DD
    }
  | { kind: "activity"; why: "no industry match" | "no form data"; submissions?: number; since?: string; error?: string };

// Stored on the snapshot. `clientAccountId` null = none of the 5 qualified.
export type Featured = {
  clientAccountId: number | null;
  skipped: FeaturedSkip[];
  basis?: FeaturedBasis;
};

// Form demand for chooseFeatured: the demand (null when HubSpot couldn't be read, with the error)
// and each top-5 client's industry (HubSpot key, "" when unknown).
export type DemandMatch = { demand: FormDemand | null; error?: string; industryOf: (c: TopClient) => string };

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
//
// With `match` (James, 2026-12-01): among the eligible clients, the pick is the one in the industry
// group most common in the last two weeks' website form submissions; if none is, the next group, and
// so on. Within a group, a client in the group's most common industry comes first, then by activity.
// No eligible client in any group (or no form data): the most active eligible client, as before.
export function chooseFeatured(
  clients: TopClient[],
  history: FeaturedEntry[],
  drafted: Set<number>,
  current: FeaturedEntry | null = null,
  match?: DemandMatch
): Featured {
  const skipped: FeaturedSkip[] = [];
  const kept = current ? clients.find((c) => featuredBefore(c, [current]) && !featuredBefore(c, history)) : undefined;
  if (kept) return { clientAccountId: kept.campaign.clientAccountId, skipped };
  if (match) return chooseByDemand(clients, history, drafted, match);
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

function chooseByDemand(clients: TopClient[], history: FeaturedEntry[], drafted: Set<number>, match: DemandMatch): Featured {
  const skipped: FeaturedSkip[] = [];
  const eligible: TopClient[] = []; // most active first (the 5 are ranked)
  for (const c of clients) {
    if (featuredBefore(c, history)) skipped.push({ name: c.name, why: "featured before" });
    else if (drafted.has(c.campaign.clientAccountId)) skipped.push({ name: c.name, why: "has a CMS draft" });
    else eligible.push(c);
  }
  const d = match.demand;
  if (d) {
    const groups = rankDemand(d.counts);
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const order = (c: TopClient) => {
        const at = g.industries.findIndex((m) => m.industry === industryKey(match.industryOf(c)));
        return at < 0 ? g.industries.length : at;
      };
      const inGroup = eligible.filter((c) => match.industryOf(c) && groupOf(match.industryOf(c)) === g.key);
      if (!inGroup.length) continue;
      const pick = inGroup.map((c, at) => ({ c, at })).sort((a, b) => order(a.c) - order(b.c) || a.at - b.at)[0].c;
      return {
        clientAccountId: pick.campaign.clientAccountId,
        skipped,
        basis: {
          kind: "industry",
          industry: industryKey(match.industryOf(pick)),
          group: g.label,
          topIndustry: g.industries[0]?.industry ?? "",
          count: g.count,
          rank: i + 1,
          submissions: d.submissions,
          since: d.since,
        },
      };
    }
  }
  const basis: FeaturedBasis = d
    ? { kind: "activity", why: "no industry match", submissions: d.submissions, since: d.since }
    : { kind: "activity", why: "no form data", ...(match.error ? { error: match.error.slice(0, 200) } : {}) };
  return { clientAccountId: eligible[0]?.campaign.clientAccountId ?? null, skipped, basis };
}

// The card's line on why this client was picked.
export function basisLine(b: FeaturedBasis | undefined): string {
  if (!b) return "The most active of this week's 5 that hasn't been featured or drafted yet.";
  if (b.kind === "industry") {
    const top = industryName(b.topIndustry);
    const what = b.group === top ? top : `${b.group} (mostly ${top})`;
    const lead = b.rank === 1 ? "Buyers' top industry" : `No client in the top industries; buyers' #${b.rank} industry`;
    return `${lead} in website forms since ${shortDate(b.since)}: ${what}, ${b.count} of ${b.submissions} submissions. This client: ${industryName(b.industry)}.`;
  }
  return b.why === "no industry match"
    ? `None of this week's 5 is in an industry from the ${b.submissions ?? 0} website form submissions since ${shortDate(b.since ?? "")}, so: the most active one not featured or drafted yet.`
    : "Website form data couldn't be read this week, so: the most active of the 5 not featured or drafted yet.";
}
const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};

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
