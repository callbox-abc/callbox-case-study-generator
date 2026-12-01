// What buyers are asking about: the industries of the people who filled in a Callbox website form in
// the last two weeks (James, 2026-12-01). The Case Study of the Week goes to a top-5 client in the
// most common of those industries (lib/caseStudyOfWeek.ts). Pure: the HubSpot reads are in
// lib/hubspot.ts (formDemand, companyIndustries).
//
// Industries are HubSpot's company industry values (COMPUTER_SOFTWARE). Related ones count as one
// family (Computer Software and IT and Services are both "Technology"), so a software buyer surge
// can be answered with an IT services case study.

export type IndustryCount = { industry: string; count: number };
export type FormDemand = {
  since: string; // YYYY-MM-DD
  submissions: number; // people counted (customer-success meeting links left out)
  withIndustry: number; // of those, how many had an industry (company, else contact)
  counts: IndustryCount[]; // most common first
};

// "Information Technology & Services", "information_technology_and_services" and the enum
// INFORMATION_TECHNOLOGY_AND_SERVICES are the same industry.
export function industryKey(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

// COMPUTER_SOFTWARE -> "Computer Software"; INFORMATION_TECHNOLOGY_AND_SERVICES -> "Information Technology and Services".
export function industryName(key: string): string {
  return key
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((w, i) => (i > 0 && ["and", "of", "the", "or"].includes(w) ? w : w === "it" ? "IT" : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

const FAMILIES: Record<string, string[]> = {
  Technology: [
    "COMPUTER_SOFTWARE", "INFORMATION_TECHNOLOGY_AND_SERVICES", "INTERNET", "COMPUTER_NETWORK_SECURITY", "CYBERSECURITY",
    "COMPUTER_NETWORKING", "COMPUTER_HARDWARE", "COMPUTER_GAMES", "SEMICONDUCTORS", "INFORMATION_SERVICES",
    "TELECOMMUNICATIONS", "WIRELESS",
  ],
  "Financial Services": [
    "FINANCIAL_SERVICES", "BANKING", "CAPITAL_MARKETS", "INVESTMENT_BANKING", "INVESTMENT_MANAGEMENT", "INSURANCE",
    "ACCOUNTING", "VENTURE_CAPITAL_PRIVATE_EQUITY", "FINTECH_AND_FINANCIAL_SERVICES",
  ],
  Healthcare: [
    "HOSPITAL_HEALTH_CARE", "MEDICAL_DEVICES", "MEDICAL_PRACTICE", "PHARMACEUTICALS", "BIOTECHNOLOGY",
    "HEALTH_WELLNESS_AND_FITNESS", "MENTAL_HEALTH_CARE", "VETERINARY",
  ],
  Education: ["EDUCATION_MANAGEMENT", "HIGHER_EDUCATION", "E_LEARNING", "PRIMARY_SECONDARY_EDUCATION", "PROFESSIONAL_TRAINING_COACHING"],
  Manufacturing: ["MACHINERY", "INDUSTRIAL_AUTOMATION", "MECHANICAL_OR_INDUSTRIAL_ENGINEERING", "PLASTICS", "CHEMICALS"],
  Marketing: ["MARKETING_AND_ADVERTISING", "PUBLIC_RELATIONS_AND_COMMUNICATIONS", "MARKET_RESEARCH"],
  Logistics: [
    "LOGISTICS_AND_SUPPLY_CHAIN", "TRANSPORTATION_TRUCKING_RAILROAD", "PACKAGE_FREIGHT_DELIVERY", "WAREHOUSING", "MARITIME",
    "AIRLINES_AVIATION",
  ],
};
const FAMILY_OF = new Map(Object.entries(FAMILIES).flatMap(([family, keys]) => keys.map((k) => [k, family] as const)));

export function familyOf(industry: string): string | null {
  const k = industryKey(industry);
  if (!k) return null;
  return FAMILY_OF.get(k) ?? (/MANUFACTURING$/.test(k) ? "Manufacturing" : null);
}

// An industry's group: its family, else the industry itself.
export const groupOf = (industry: string): string => familyOf(industry) ?? industryKey(industry);

export type DemandGroup = {
  key: string; // family name or industry key
  label: string; // "Technology" or "Accounting"
  count: number;
  industries: IndustryCount[]; // members, most common first
};

// The demand ranked by group (family or single industry), most common first. Ties: the group whose
// top industry has more, then alphabetical (stable week to week).
export function rankDemand(counts: IndustryCount[]): DemandGroup[] {
  const groups = new Map<string, DemandGroup>();
  for (const c of counts) {
    const industry = industryKey(c.industry);
    if (!industry || c.count <= 0) continue;
    const key = groupOf(industry);
    const g = groups.get(key) ?? { key, label: familyOf(industry) ?? industryName(industry), count: 0, industries: [] };
    g.count += c.count;
    const member = g.industries.find((m) => m.industry === industry);
    if (member) member.count += c.count;
    else g.industries.push({ industry, count: c.count });
    groups.set(key, g);
  }
  const ranked = [...groups.values()];
  for (const g of ranked) g.industries.sort((a, b) => b.count - a.count || a.industry.localeCompare(b.industry));
  return ranked.sort((a, b) => b.count - a.count || (b.industries[0]?.count ?? 0) - (a.industries[0]?.count ?? 0) || a.key.localeCompare(b.key));
}

// Counts people per industry (one per person: the company's industry, else the contact's own).
// "Other" says nothing about the buyer, so it counts as no industry.
const NO_INDUSTRY = new Set(["OTHER", "OTHERS", "NONE", "N_A", "NA", "UNKNOWN"]);
const known = (v: unknown) => {
  const k = industryKey(v);
  return NO_INDUSTRY.has(k) ? "" : k;
};
export function countIndustries(people: { companyIndustry?: string | null; contactIndustry?: string | null }[]): IndustryCount[] {
  const counts = new Map<string, number>();
  for (const p of people) {
    const k = known(p.companyIndustry) || known(p.contactIndustry);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()].map(([industry, count]) => ({ industry, count })).sort((a, b) => b.count - a.count || a.industry.localeCompare(b.industry));
}

// Meeting links of the customer-success team are booked by existing clients, not buyers.
export const isCustomerSuccessForm = (formName: string): boolean => /customer[\s_-]*success/i.test(formName);
