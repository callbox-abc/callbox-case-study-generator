// Page preview (lib/pagePreview.ts, components/preview/CaseStudyPage.tsx): what the Locked and
// Unlocked views show, the gate teasers, and that the client's name only appears once unlocked.
// Made-up client only.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CaseStudyPage } from "@/components/preview/CaseStudyPage";
import { clientType, headlineParts, previewModel, rolesWithShare } from "@/lib/pagePreview";
import { normalizeRevamp, type RevampCaseStudy } from "@/lib/revamp";

const sheet = (over: Record<string, unknown> = {}): RevampCaseStudy =>
  normalizeRevamp({
    clientName: "Kestrel Dynamics",
    solutionLines: "IT services",
    country: "United States",
    headline: "US-Based IT Services Provider Generates 111 Qualified Appointments Through Multichannel Outreach",
    headlineHighlight: "111 Qualified Appointments",
    dek: "Callbox helped an IT services provider reach senior IT leaders.",
    heroStats: [{ value: "111", label: "Sales-qualified appointments" }],
    facts: [
      { label: "Industry", value: "Information technology and services" },
      { label: "Headquarters", value: "Bannockburn, Illinois, United States" },
      { label: "Client since", value: "February 2025" },
      { label: "Program growth", value: "Grew from 3 to 7 seats" },
    ],
    situation: { heading: "Reaching senior IT leaders", body: ["The client needed senior buyers."], pullStat: "81 of 111 were Director-level or above." },
    channels: {
      heading: "Channel performance overview",
      intro: "LinkedIn led.",
      rows: [
        { name: "LinkedIn", activity: "13,483 messages sent", appointments: 87 },
        { name: "Voice", activity: "8,169 calls placed", appointments: 24 },
        { name: "Email", activity: "117,570 delivered", appointments: null },
      ],
    },
    primaryContact: {
      heading: "The person on the other end",
      role: "Senior Director of Marketing",
      pressures: [{ title: "Pipeline", body: "a" }, { title: "Reach", body: "b" }],
      partnerReasons: [{ title: "Capacity", body: "c" }],
    },
    howItRan: {
      heading: "Multichannel outreach",
      steps: [{ title: "Lists", body: "x" }, { title: "LinkedIn", body: "y" }],
      roles: [
        { role: "Director / Head", count: 40 },
        { role: "C-suite", count: 25 },
        { role: "Other", count: 1 },
      ],
    },
    progression: {
      heading: "Consistent appointments",
      chartMeta: "111 total · July 2025 to present",
      quarters: [
        { label: "Q3 2025", count: 20, note: "Launch quarter." },
        { label: "Q2 2026", count: 35, isPeak: true },
        { label: "Oct–Nov 2026", count: 3, isPartial: true },
      ],
    },
    whatChanged: { heading: "A pipeline of qualified leads", outcomes: ["One", "Two", "Three"] },
    whereNext: { heading: "Optimizing the funnel", recommendations: [{ title: "Log stages", body: "z" }, { title: "Track email", body: "w" }] },
    gate: { enabled: true, teaserUntil: "channels", formIndustryLabel: "" },
    ...over,
  });

describe("preview model", () => {
  it("locked: open sections up to the teaser one, the rest only in the Inside list", () => {
    const m = previewModel(sheet(), "locked");
    expect(m.gated).toBe(true);
    expect(m.sections.map((s) => [s.id, s.num, s.mode])).toEqual([
      ["situation", "01", "full"],
      ["channels", "02", "teaser"],
    ]);
    expect(m.teasers.map((x) => x.id)).toEqual(["channels", "primaryContact", "howItRan", "progression", "whatChanged", "whereNext"]);
    expect(m.teasers.map((x) => x.hook)).toEqual([
      "The channel behind 78% of the 111 appointments, and how the other two compared.",
      "The 2 pressures on that role, and the 1 reason for a partner rather than a hire.",
      "The 2-step playbook, and which seniority levels said yes.",
      "Which quarter peaked at 35 appointments, quarter by quarter.",
      "3 outcomes of the program.",
      "The 2 moves Callbox recommends next.",
    ]);
    expect(m.teasers[1].buyerRole).toBe("Senior Director of Marketing");
    expect(m.teasers[3].silhouette).toEqual({ heights: [57, 100, 10], peak: 1, partial: 2 });
  });

  it("locked: hides the name, the city and how the program grew; promises them", () => {
    const m = previewModel(sheet(), "locked");
    expect(m.eyebrow).toBe("US-Based IT Services Provider · IT services · United States");
    expect(m.nameLocked).toBe(true);
    expect(m.facts.find((f) => f.label === "Headquarters")).toEqual({ label: "Headquarters", value: "United States", locked: "City in the full case study" });
    expect(m.facts.find((f) => f.label === "Program growth")).toEqual({ label: "Program growth", value: "", locked: "How the program grew since February 2025" });
    expect(m.unlockPromise).toBe(
      "Unlock the full case study: the client's name, appointments by channel, the buyer's role, the 2-step playbook, the quarter-by-quarter progression, 3 outcomes and 2 next moves."
    );
    expect(m.alsoInside).toBe("Also inside: the client's name, headquarters, and how the program grew since February 2025.");
  });

  it("unlocked (or gate off): every section in full, the name and every fact shown", () => {
    const gateOff = { ...sheet(), gate: { enabled: false, teaserUntil: "channels" as const, formIndustryLabel: "" } };
    for (const m of [previewModel(sheet(), "unlocked"), previewModel(gateOff, "locked")]) {
      expect(m.gated).toBe(false);
      expect(m.sections.every((s) => s.mode === "full")).toBe(true);
      expect(m.sections.map((s) => s.num)).toEqual(["01", "02", "03", "04", "05", "06", "07"]);
      expect(m.teasers).toEqual([]);
      expect(m.eyebrow).toBe("Kestrel Dynamics · IT services · United States");
      expect(m.facts.find((f) => f.label === "Headquarters")?.value).toBe("Bannockburn, Illinois, United States");
    }
  });

  it("with no channel table (the teaser section), the sections before it stay open and the rest are gated", () => {
    const m = previewModel(sheet({ channels: {} }), "locked");
    expect(m.sections.map((s) => [s.id, s.mode])).toEqual([["situation", "full"]]);
    expect(m.teasers[0].id).toBe("primaryContact");
    expect(m.teasers[0].num).toBe("02");
  });

  it("helpers: client type, headline highlight, role shares", () => {
    expect(clientType("How a US-Based SaaS Company Built a Qualified Pipeline")).toBe("US-Based SaaS Company");
    expect(clientType("Driving Qualified Sales Opportunities")).toBe("");
    expect(headlineParts("A Provider Books 111 Qualified Appointments", "111 qualified appointments")).toEqual({ before: "A Provider Books ", mark: "111 Qualified Appointments", after: "" });
    expect(rolesWithShare(sheet()).map((x) => [x.role, x.pct, x.top])).toEqual([
      ["Director / Head", 61, true],
      ["C-suite", 38, false],
      ["Other", 2, false],
    ]);
  });
});

describe("rendered page", () => {
  const html = (s: RevampCaseStudy, view: "locked" | "unlocked") => renderToStaticMarkup(createElement(CaseStudyPage, { sheet: s, view }));

  it("never shows the client's name or city while locked; shows them unlocked", () => {
    const locked = html(sheet(), "locked");
    expect(locked).not.toMatch(/Kestrel/i);
    expect(locked).not.toMatch(/Bannockburn/);
    expect(locked).toContain("Inside the full case study");
    expect(locked).toContain("Read the full case study");
    expect(locked).not.toContain(">87<"); // channel counts masked
    const open = html(sheet(), "unlocked");
    expect(open).toContain("Kestrel Dynamics");
    expect(open).toContain("Bannockburn");
    expect(open).toContain(">87<");
    expect(open).not.toContain("Read the full case study");
    expect(open).toContain('<span class="csp-mark">111 Qualified Appointments</span>');
    // The chart caption already has the total: not repeated.
    expect(open).toContain("111 total · July 2025 to present");
    expect(open).not.toContain("111 total · 111 total");
  });

  it("an unbranded case study never shows the client in either view", () => {
    for (const v of ["locked", "unlocked"] as const) expect(html(sheet({ unbranded: true }), v)).not.toMatch(/Kestrel|Bannockburn/i);
  });

  it("no em dashes in the page's own text", () => {
    expect(html(sheet(), "locked")).not.toMatch(/—/);
  });
});
