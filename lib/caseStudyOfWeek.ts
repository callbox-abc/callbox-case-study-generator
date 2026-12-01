// "Case Study of the Week": one client from the weekly snapshot (lib/topClients.ts) put in the
// spotlight. Rules (James, 2026-12-01):
//   - the most active of the 5 (the snapshot's order: appointments in the last 30 days),
//   - never a client that was Case Study of the Week before (any week, any campaign of it),
//   - never a client that already has a CMS draft made from its import.
// When none of the 5 qualifies there is no Case Study of the Week that week.
// Pure functions only: storage is in lib/topClients.ts.

import type { TopClient } from "@/lib/topClients";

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
