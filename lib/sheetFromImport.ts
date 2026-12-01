// How imported data lands on a case study sheet. Shared by the import panel (components/revamp/
// DataImport.tsx, in the browser) and the weekly Case Study of the Week auto-draft (lib/autoDraft.ts,
// on the server), so both fill a sheet the same way.

import { applyImportedFacts, normalizeRevamp, type RevampCaseStudy } from "@/lib/revamp";
import type { StoredImport } from "@/lib/topClients";

// HubSpot's client profile (lib/hubspot.ts clientProfile) on a branded sheet: client facts, name,
// country, solution line, primary contact role, and the AI-only context (CRM, lead source).
// Fields that already have text are kept.
export function applyHubspotProfile(d: RevampCaseStudy, prof: any) {
  applyImportedFacts(d, prof.facts);
  if (!d.clientName.trim() && prof.company?.name) d.clientName = prof.company.name;
  if (!d.country.trim() && prof.company?.country) d.country = prof.company.country;
  if (!d.solutionLines.trim() && prof.company?.solutionLines) d.solutionLines = prof.company.solutionLines;
  const pc = prof.primaryContact;
  if (pc) {
    if (!d.primaryContact.role.trim()) d.primaryContact.role = pc.role;
    if (!d.primaryContact.eyebrow.trim()) d.primaryContact.eyebrow = "Callbox works with";
  }
  // The client's CRM is AI context only (Where it goes next), never a shown fact.
  const extra = (d.internal?.extraFacts || []).filter((f) => f.label.trim().toLowerCase() !== "crm in use");
  if (prof.company?.crm) extra.push({ label: "CRM in use", value: prof.company.crm });
  d.internal = { extraFacts: extra, leadSource: pc?.leadSource || "" };
}

// CallboxOne's campaign patch (lib/callboxone.ts buildPatch): the numbers and data sections.
export function applyCampaignPatch(d: RevampCaseStudy, p: any) {
  d.heroStats = p.heroStats;
  applyImportedFacts(d, p.facts);
  d.channels.rows = p.channels.rows;
  d.progression.quarters = p.progression.quarters.map((nq: any) => {
    const old = d.progression.quarters.find((oq) => oq.label === nq.label);
    return { ...nq, note: old?.note || nq.note };
  });
  d.progression.chartTitle = d.progression.chartTitle || p.progression.chartTitle;
  d.progression.chartMeta = p.progression.chartMeta;
  d.funnel.stages = p.funnel.stages;
  if (p.howItRan.roles.length) d.howItRan.roles = p.howItRan.roles;
  d.howItRan.rolesFootnote = d.howItRan.rolesFootnote || p.howItRan.rolesFootnote;
  d.methodologyNote = d.methodologyNote || p.methodologyNote;
}

// A fresh branded sheet from a saved import (weekly snapshot or recent import): HubSpot first,
// then CallboxOne, the same order as the import panel.
export function sheetFromStored(stored: StoredImport): RevampCaseStudy {
  const d = normalizeRevamp({});
  if (stored.hubspot) applyHubspotProfile(d, stored.hubspot);
  if (stored.callboxone) applyCampaignPatch(d, stored.callboxone.patch);
  return d;
}
