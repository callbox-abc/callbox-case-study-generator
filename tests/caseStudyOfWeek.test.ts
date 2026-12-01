// Case Study of the Week: the most active of the week's 5 that was never featured (any campaign of
// the client) and has no CMS draft. Made-up clients only.

import { describe, expect, it } from "vitest";
import { chooseFeatured, featuredEntry, withWeek, type FeaturedEntry } from "@/lib/caseStudyOfWeek";
import type { TopClient } from "@/lib/topClients";

const client = (name: string, clientId: number, clientAccountId: number, companyId: string | null, sql30: number): TopClient => ({
  name,
  domain: "",
  months: 6,
  sql30,
  conversions30: sql30,
  topChannel: "Voice",
  campaign: { clientId, clientAccountId, campaignName: `${name.toUpperCase()}25011`, clientName: name, teamLeader: null, start: "2025-01", timezone: null },
  company: companyId ? { companyId, name, domain: "", location: "", deals: 3, firstDeal: null } : null,
});

const alpha = client("Alpha Co", 1, 101, "9001", 30);
const beta = client("Beta Co", 2, 102, "9002", 20);
const gamma = client("Gamma Co", 3, 103, null, 10);
const week = [alpha, beta, gamma];
const past = (c: TopClient, cycle = "2026-11-23"): FeaturedEntry => featuredEntry(cycle, c);

describe("chooseFeatured", () => {
  it("picks the most active client when none was featured or drafted", () => {
    expect(chooseFeatured(week, [], new Set())).toEqual({ clientAccountId: 101, skipped: [] });
  });

  it("never repeats a client featured in an earlier week", () => {
    expect(chooseFeatured(week, [past(alpha)], new Set())).toEqual({
      clientAccountId: 102,
      skipped: [{ name: "Alpha Co", why: "featured before" }],
    });
  });

  it("recognizes a past client through another campaign (same CallboxOne client)", () => {
    const alphaNewCampaign = client("Alpha Co", 1, 199, null, 40);
    expect(chooseFeatured([alphaNewCampaign, beta], [past(alpha)], new Set()).clientAccountId).toBe(102);
  });

  it("recognizes a past client through its HubSpot company", () => {
    const alphaOtherOffice = client("Alpha Co APAC", 7, 107, "9001", 40);
    expect(chooseFeatured([alphaOtherOffice, beta], [past(alpha)], new Set()).clientAccountId).toBe(102);
  });

  it("skips a client whose import already has a CMS draft", () => {
    expect(chooseFeatured(week, [], new Set([101]))).toEqual({
      clientAccountId: 102,
      skipped: [{ name: "Alpha Co", why: "has a CMS draft" }],
    });
  });

  it("has no pick when every client is taken", () => {
    const f = chooseFeatured(week, [past(alpha), past(beta, "2026-11-16")], new Set([103]));
    expect(f.clientAccountId).toBeNull();
    expect(f.skipped.map((s) => s.why)).toEqual(["featured before", "featured before", "has a CMS draft"]);
  });

  it("keeps this week's pick on a re-run, even after its CMS draft was made", () => {
    expect(chooseFeatured(week, [], new Set([102]), past(beta, "2026-11-30")).clientAccountId).toBe(102);
  });

  it("picks again on a re-run when this week's pick dropped out of the 5", () => {
    const outsider = client("Delta Co", 4, 104, "9004", 50);
    expect(chooseFeatured(week, [], new Set(), past(outsider, "2026-11-30")).clientAccountId).toBe(101);
  });

  it("does not match a client with no HubSpot company to another such client", () => {
    const other = client("Epsilon Co", 5, 105, null, 50);
    expect(chooseFeatured([other], [past(gamma)], new Set()).clientAccountId).toBe(105);
  });
});

describe("withWeek", () => {
  it("adds one entry per week and replaces it on a re-run", () => {
    const h1 = withWeek([], "2026-11-30", past(alpha, "2026-11-30"));
    const h2 = withWeek(h1, "2026-11-30", past(beta, "2026-11-30"));
    expect(h2).toHaveLength(1);
    expect(h2[0].name).toBe("Beta Co");
  });

  it("removes the week's entry when the week ends with no pick, keeping other weeks", () => {
    const h = [past(alpha, "2026-11-23"), past(beta, "2026-11-30")];
    expect(withWeek(h, "2026-11-30", null).map((e) => e.cycle)).toEqual(["2026-11-23"]);
  });
});
