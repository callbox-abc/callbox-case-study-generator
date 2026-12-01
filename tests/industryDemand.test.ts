// Case Study of the Week by buyer demand: the industries of the last two weeks' website form
// submissions pick the client (lib/industryDemand.ts, chooseFeatured with a DemandMatch, the HubSpot
// reads in formDemand). Made-up clients and counts only.

import { afterEach, describe, expect, it, vi } from "vitest";
import { basisLine, chooseFeatured, featuredEntry, type DemandMatch } from "@/lib/caseStudyOfWeek";
import { formDemand } from "@/lib/hubspot";
import { countIndustries, familyOf, industryKey, industryName, isCustomerSuccessForm, rankDemand, type FormDemand } from "@/lib/industryDemand";
import type { TopClient } from "@/lib/topClients";

const client = (name: string, clientAccountId: number, companyId: string): TopClient => ({
  name,
  domain: "",
  months: 6,
  sql30: 10,
  conversions30: 10,
  topChannel: "Voice",
  campaign: { clientId: clientAccountId, clientAccountId, campaignName: `${name.toUpperCase()}25011`, clientName: name, teamLeader: null, start: "2025-01", timezone: null },
  company: { companyId, name, domain: "", location: "", deals: 3, firstDeal: null },
});
// The 5, most active first.
const freight = client("Freight Co", 101, "1");
const clinic = client("Clinic Co", 102, "2");
const itServices = client("Itsy Co", 103, "3");
const software = client("Softy Co", 104, "4");
const bank = client("Banky Co", 105, "5");
const week = [freight, clinic, itServices, software, bank];
const industry: Record<number, string> = {
  101: "LOGISTICS_AND_SUPPLY_CHAIN",
  102: "HOSPITAL_HEALTH_CARE",
  103: "INFORMATION_TECHNOLOGY_AND_SERVICES",
  104: "COMPUTER_SOFTWARE",
  105: "BANKING",
};
const demand = (counts: [string, number][]): FormDemand => ({
  since: "2026-11-16",
  submissions: 140,
  withIndustry: counts.reduce((t, [, n]) => t + n, 0),
  counts: counts.map(([i, count]) => ({ industry: i, count })),
});
const match = (d: FormDemand | null, error?: string): DemandMatch => ({ demand: d, error, industryOf: (c) => industry[c.campaign.clientAccountId] ?? "" });

describe("industry helpers", () => {
  it("treats the enum, the label and HubSpot's free-text variants as one industry", () => {
    expect(industryKey("Information Technology & Services")).toBe("INFORMATION_TECHNOLOGY_AND_SERVICES");
    expect(industryKey("information_technology_and_services")).toBe("INFORMATION_TECHNOLOGY_AND_SERVICES");
    expect(industryKey("Information technology and services")).toBe("INFORMATION_TECHNOLOGY_AND_SERVICES");
    expect(industryName("INFORMATION_TECHNOLOGY_AND_SERVICES")).toBe("Information Technology and Services");
    expect(familyOf("Computer Software")).toBe("Technology");
    expect(familyOf("ELECTRICAL_ELECTRONIC_MANUFACTURING")).toBe("Manufacturing");
    expect(familyOf("ACCOUNTING")).toBe("Financial Services");
    expect(familyOf("APPAREL_FASHION")).toBeNull();
  });

  it("counts one industry per person: the company's, else the contact's; Other counts as none", () => {
    expect(
      countIndustries([
        { companyIndustry: "COMPUTER_SOFTWARE", contactIndustry: "banking" },
        { companyIndustry: "", contactIndustry: "computer_software" },
        { companyIndustry: null, contactIndustry: "other" },
        { companyIndustry: "", contactIndustry: "" },
        { companyIndustry: "BANKING" },
      ])
    ).toEqual([
      { industry: "COMPUTER_SOFTWARE", count: 2 },
      { industry: "BANKING", count: 1 },
    ]);
  });

  it("ranks demand by family, members most common first", () => {
    const groups = rankDemand(
      demand([["COMPUTER_SOFTWARE", 28], ["FINANCIAL_SERVICES", 6], ["INFORMATION_TECHNOLOGY_AND_SERVICES", 17], ["ACCOUNTING", 2], ["APPAREL_FASHION", 1]]).counts
    );
    expect(groups.map((g) => [g.label, g.count])).toEqual([["Technology", 45], ["Financial Services", 8], ["Apparel Fashion", 1]]);
    expect(groups[0].industries.map((m) => m.industry)).toEqual(["COMPUTER_SOFTWARE", "INFORMATION_TECHNOLOGY_AND_SERVICES"]);
  });

  it("leaves out customer-success meeting links", () => {
    expect(isCustomerSuccessForm("meetings link: callbox-customer-success/us")).toBe(true);
    expect(isCustomerSuccessForm("meetings link: callbox/apac")).toBe(false);
    expect(isCustomerSuccessForm("contact us - main")).toBe(false);
  });
});

describe("chooseFeatured by form demand", () => {
  it("picks the client in buyers' top industry, the exact industry before the rest of its family", () => {
    const f = chooseFeatured(week, [], new Set(), null, match(demand([["COMPUTER_SOFTWARE", 28], ["INFORMATION_TECHNOLOGY_AND_SERVICES", 17], ["FINANCIAL_SERVICES", 6]])));
    // Itsy (IT services) is more active, but Softy is in the exact top industry.
    expect(f.clientAccountId).toBe(104);
    expect(f.basis).toMatchObject({ kind: "industry", group: "Technology", topIndustry: "COMPUTER_SOFTWARE", count: 45, rank: 1, industry: "COMPUTER_SOFTWARE" });
  });

  it("uses the rest of the family when the exact industry is taken, then the next industries", () => {
    const softyDone = chooseFeatured(week, [featuredEntry("2026-11-23", software)], new Set(), null, match(demand([["COMPUTER_SOFTWARE", 28], ["FINANCIAL_SERVICES", 6]])));
    expect(softyDone.clientAccountId).toBe(103);
    expect(softyDone.skipped).toEqual([{ name: "Softy Co", why: "featured before" }]);
    const techDrafted = chooseFeatured(week, [], new Set([103, 104]), null, match(demand([["COMPUTER_SOFTWARE", 28], ["ACCOUNTING", 6], ["APPAREL_FASHION", 3]])));
    expect(techDrafted.clientAccountId).toBe(105);
    expect(techDrafted.basis).toMatchObject({ kind: "industry", rank: 2, group: "Financial Services", industry: "BANKING" });
  });

  it("falls back to the most active eligible client with no industry match or no form data", () => {
    const none = chooseFeatured(week, [], new Set([101]), null, match(demand([["APPAREL_FASHION", 9]])));
    expect(none).toMatchObject({ clientAccountId: 102, basis: { kind: "activity", why: "no industry match", submissions: 140 } });
    const down = chooseFeatured(week, [], new Set(), null, match(null, "HubSpot rate limit reached."));
    expect(down).toMatchObject({ clientAccountId: 101, basis: { kind: "activity", why: "no form data", error: "HubSpot rate limit reached." } });
  });

  it("keeps this week's earlier pick, and has no pick when all 5 are taken", () => {
    expect(chooseFeatured(week, [], new Set(), featuredEntry("2026-11-30", clinic), match(demand([["COMPUTER_SOFTWARE", 28]]))).clientAccountId).toBe(102);
    expect(chooseFeatured(week, [], new Set([101, 102, 103, 104, 105]), null, match(demand([["COMPUTER_SOFTWARE", 28]]))).clientAccountId).toBeNull();
  });

  it("explains the pick on the card", () => {
    const f = chooseFeatured(week, [], new Set(), null, match(demand([["COMPUTER_SOFTWARE", 28], ["INFORMATION_TECHNOLOGY_AND_SERVICES", 17]])));
    expect(basisLine(f.basis)).toBe(
      "Buyers' top industry in website forms since Nov 16: Technology (mostly Computer Software), 45 of 140 submissions. This client: Computer Software."
    );
    expect(
      basisLine({ kind: "industry", industry: "ACCOUNTING", group: "Accounting", topIndustry: "ACCOUNTING", count: 4, rank: 3, submissions: 50, since: "2026-11-16" })
    ).toBe("No client in the top industries; buyers' #3 industry in website forms since Nov 16: Accounting, 4 of 50 submissions. This client: Accounting.");
    expect(basisLine(undefined)).toContain("most active");
    for (const b of [f.basis, { kind: "activity" as const, why: "no form data" as const }]) expect(basisLine(b)).not.toMatch(/—/);
  });
});

describe("formDemand (HubSpot reads, mocked)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads form submitters since the date, skips customer-success links, and uses the company's industry first", async () => {
    vi.stubEnv("HUBSPOT_TOKEN", "pat-test");
    const calls: { url: string; body: any }[] = [];
    vi.stubGlobal("fetch", async (url: URL, init: any) => {
      const body = init?.body ? JSON.parse(init.body) : null;
      calls.push({ url: String(url), body });
      const path = new URL(String(url)).pathname;
      const json =
        path === "/crm/v3/objects/contacts/search"
          ? {
              results: [
                { id: "11", properties: { recent_conversion_event_name: "contact us - main", industry: "banking" } },
                { id: "12", properties: { recent_conversion_event_name: "meetings link: callbox-customer-success/us", industry: "computer_software" } },
                { id: "13", properties: { recent_conversion_event_name: "aeo grader", industry: "computer_software" } },
                { id: "14", properties: { recent_conversion_event_name: "contact us - au", industry: "" } },
              ],
            }
          : path === "/crm/v4/associations/contacts/companies/batch/read"
            ? { results: [{ from: { id: "11" }, to: [{ toObjectId: 501 }] }, { from: { id: "14" }, to: [{ toObjectId: 502 }] }] }
            : { results: [{ id: "501", properties: { industry: "COMPUTER_SOFTWARE" } }, { id: "502", properties: { industry: "" } }] };
      return new Response(JSON.stringify(json), { status: 200 });
    });
    const d = await formDemand(new Date("2026-11-16T00:00:00Z"));
    expect(d).toEqual({ since: "2026-11-16", submissions: 3, withIndustry: 2, counts: [{ industry: "COMPUTER_SOFTWARE", count: 2 }] });
    expect(calls[0].body.filterGroups[0].filters[0]).toEqual({
      propertyName: "recent_conversion_date",
      operator: "GTE",
      value: String(Date.parse("2026-11-16T00:00:00Z")),
    });
    expect(calls[0].body.properties).toEqual(["recent_conversion_event_name", "industry"]);
    // The customer-success contact's company is never looked up.
    expect(calls[1].body.inputs).toEqual([{ id: "11" }, { id: "13" }, { id: "14" }]);
  });
});
