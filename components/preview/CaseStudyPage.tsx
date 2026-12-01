"use client";

// The revamp case study page as callboxinc.com renders it, from a sheet (lib/pagePreview.ts decides
// what each view shows). A standalone copy of the live sandbox's look (2026-12-01): its --cs-*
// tokens, type, spacing and breakpoints (sm 640, md 768, lg 1024). Display only: the unlock form
// sends nothing, nav and footer links go nowhere.

import { headlineParts, previewModel, rolesWithShare, type PreviewModel, type PreviewSection, type PreviewView, type Teaser } from "@/lib/pagePreview";
import type { RevampCaseStudy } from "@/lib/revamp";

const has = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);
const fmt = (n: number) => n.toLocaleString("en-US");
const t = (s: string | undefined | null) => (s ?? "").trim();

export function CaseStudyPage({ sheet, view, onUnlock }: { sheet: RevampCaseStudy; view: PreviewView; onUnlock?: () => void }) {
  const m = previewModel(sheet, view);
  return (
    <div className="csp" data-view={view}>
      <style>{CSS}</style>
      <SiteNav />
      <article>
        <Hero m={m} />
        <Facts m={m} />
        {m.gated ? (
          <div className="csp-locked">
            <div className="csp-container csp-lockedInner">
              <div className="csp-lockedMain">
                {m.sections.map((s) => (
                  <Section key={s.id} m={m} s={s} locked />
                ))}
                {m.teasers.length > 0 && <Inside m={m} />}
              </div>
              <aside className="csp-aside">
                <GateForm m={m} onUnlock={onUnlock} />
              </aside>
            </div>
          </div>
        ) : (
          m.sections.map((s) => <Section key={s.id} m={m} s={s} />)
        )}
        <Cta m={m} />
      </article>
      <SiteFooter />
    </div>
  );
}

/* ---------------------------------- chrome ---------------------------------- */

function Logo({ dark }: { dark?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dark ? "/preview/callbox-logo-white.svg" : "/preview/callbox-logo-ink.svg"} alt="Callbox" width={74} height={28} style={{ display: "block", height: 28, width: "auto" }} />;
}

function SiteNav() {
  return (
    <header className="csp-nav">
      <div className="csp-navInner">
        <Logo />
        <nav className="csp-navLinks" aria-label="Main">
          {["Services", "Clients", "Industries", "About Us"].map((x) => (
            <span key={x}>
              {x} <span aria-hidden>⌄</span>
            </span>
          ))}
          <span>FAQs</span>
          <span>Pricing</span>
        </nav>
        <span className="csp-navCta">Contact Us</span>
      </div>
    </header>
  );
}

function SiteFooter() {
  const cols: [string, string[]][] = [
    ["Services", ["B2B Lead Generation", "B2B Appointment Setting", "SDR Outsourcing & Sales Prospecting", "Demand Generation", "Webinar and Event Marketing", "Cross-Border Lead Generation"]],
    ["Industries", ["Software & SaaS", "Cybersecurity", "AI Technology", "Fintech", "Healthcare Tech"]],
    ["Company", ["About Callbox", "Awards", "Case Studies", "Blog", "News and Updates"]],
    ["Global", ["North America", "Asia-Pacific", "Latin America", "Europe", "Southeast Asia"]],
  ];
  return (
    <footer className="csp-footer">
      <div className="csp-container">
        <div className="csp-footerTop">
          <div className="csp-footerBrand">
            <Logo dark />
            <p>Founded in 2004, Callbox is a premier global provider of outsourced B2B lead generation and sales support, powered by Human + AI strategies.</p>
            <p className="csp-footerContact">+1 888 810 7464<br />sales@callboxinc.com</p>
          </div>
          {cols.map(([h, links]) => (
            <div key={h} className="csp-footerCol">
              <p className="csp-mono">{h}</p>
              <ul>{links.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          ))}
        </div>
        <div className="csp-footerBottom">© 2026 Callbox Inc. All rights reserved. · Privacy Policy · Cookie Policy</div>
      </div>
    </footer>
  );
}

/* ----------------------------------- hero ----------------------------------- */

function Hero({ m }: { m: PreviewModel }) {
  const r = m.sheet;
  const h = headlineParts(r.headline, r.headlineHighlight);
  const stats = r.heroStats.filter((s) => t(s.value) || t(s.label));
  return (
    <header className="csp-dark csp-hero">
      <div className="csp-container csp-heroInner">
        <span className="csp-back">← All Case Studies</span>
        <div className="csp-eyebrow">
          <span className="csp-pill csp-mono">
            <span className="csp-pillDot" />
            Case Study
          </span>
          {m.eyebrow && <span className="csp-eyebrowMeta csp-mono">{m.eyebrow}</span>}
          {m.nameLocked && !r.unbranded && <span className="csp-lockChip csp-mono">🔒 Name in the full case study</span>}
        </div>
        <h1 className="csp-display csp-title">
          {h.before || (!h.mark && <span className="csp-empty">Headline</span>)}
          {h.mark && <span className="csp-mark">{h.mark}</span>}
          {h.after}
        </h1>
        {t(r.dek) && <p className="csp-dek">{r.dek}</p>}
        {t(r.subDek) && <p className="csp-subDek">{r.subDek}</p>}
        <span className="csp-preferred">
          <b style={{ color: "#4285F4" }}>G</b> Add to Preferred Sources
        </span>
        {stats.length > 0 && (
          <ul className="csp-stats">
            {stats.map((s, i) => (
              <li key={i} className="csp-stat">
                <span className="csp-display csp-statValue" style={{ color: i === 0 ? "var(--cs-yellow)" : "#fff" }}>
                  {s.value}
                </span>
                <span className="csp-mono csp-statLabel">{s.label}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </header>
  );
}

function Facts({ m }: { m: PreviewModel }) {
  if (!m.facts.length) return null;
  return (
    <section className="csp-facts">
      <dl className="csp-container csp-factsGrid">
        {m.facts.map((f, i) => (
          <div key={i} style={{ minWidth: 0 }}>
            <dt className="csp-mono csp-factLabel">{f.label}</dt>
            <dd className="csp-factValue">
              {f.value}
              {f.locked && <span className="csp-mono csp-factLock">🔒 {f.locked}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* --------------------------------- sections --------------------------------- */

const BG: Record<string, string> = {
  situation: "surface",
  channels: "paper",
  primaryContact: "surface",
  howItRan: "surface",
  progression: "paper",
  funnel: "surface",
  whatChanged: "surface",
  whereNext: "dark",
};

function Section({ m, s, locked }: { m: PreviewModel; s: PreviewSection; locked?: boolean }) {
  const r = m.sheet;
  const heading = sectionHeading(r, s.id);
  const bg = locked ? "plain" : BG[s.id];
  const wide = s.id === "progression" && !locked;
  return (
    <section className={`csp-section csp-bg-${bg}${bg === "dark" ? " csp-dark" : ""}`} id={s.id}>
      <div className={locked ? "" : "csp-container"}>
        <div className={`csp-sectionRow${wide ? " csp-mb48" : ""}`}>
          <div className="csp-sectionLabelCol">
            <p className="csp-mono csp-sectionLabel" style={bg === "dark" ? { color: "var(--cs-yellow)" } : undefined}>
              {s.label}
            </p>
          </div>
          <div className="csp-sectionMain">
            <span className="csp-mono csp-sectionNum">{s.num}</span>
            <div className="csp-sectionBody">
              <h2 className="csp-display csp-h2">{heading || <span className="csp-empty">Heading</span>}</h2>
              <SectionContent r={r} id={s.id} teaser={s.mode === "teaser"} inline={!wide} />
            </div>
          </div>
        </div>
        {wide && <QuarterCard r={r} />}
      </div>
    </section>
  );
}

function sectionHeading(r: RevampCaseStudy, id: PreviewSection["id"]): string {
  const map: Record<string, string> = {
    situation: r.situation.heading,
    channels: r.channels.heading,
    primaryContact: r.primaryContact.heading,
    howItRan: r.howItRan.heading,
    progression: r.progression.heading,
    funnel: r.funnel.heading,
    whatChanged: r.whatChanged.heading,
    whereNext: r.whereNext.heading,
  };
  return t(map[id]);
}

function Bar({ value, max, tone }: { value: number; max: number; tone: "gold" | "mid" | "muted" }) {
  const w = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  const color = tone === "gold" ? "var(--cs-yellow)" : tone === "mid" ? "color-mix(in srgb, var(--cs-heading) 55%, transparent)" : "color-mix(in srgb, var(--cs-heading) 22%, transparent)";
  return (
    <div className="csp-track">
      <div style={{ width: `${w}%`, height: "100%", borderRadius: 999, background: color }} />
    </div>
  );
}

function Paras({ xs, last = "mb20" }: { xs: string[]; last?: string }) {
  const ps = xs.filter((x) => t(x));
  return (
    <>
      {ps.map((p, i) => (
        <p key={i} className={`csp-lead ${i < ps.length - 1 ? "csp-mb20" : `csp-${last}`}`}>
          {p}
        </p>
      ))}
    </>
  );
}

function SectionContent({ r, id, teaser, inline }: { r: RevampCaseStudy; id: PreviewSection["id"]; teaser: boolean; inline: boolean }) {
  switch (id) {
    case "situation":
      return (
        <>
          <Paras xs={r.situation.body} />
          {t(r.situation.pullStat) && (
            <blockquote className="csp-pull">
              <p>{r.situation.pullStat}</p>
            </blockquote>
          )}
        </>
      );
    case "channels": {
      const rows = r.channels.rows.filter((x) => t(x.name));
      const max = Math.max(0, ...rows.map((x) => x.appointments ?? 0));
      const takeaways = r.channels.takeaways.filter((x) => t(x.title) || t(x.body));
      return (
        <>
          {t(r.channels.intro) && <p className="csp-lead csp-mb36">{r.channels.intro}</p>}
          <div className={teaser ? "csp-fadeWrap" : ""}>
            <div className="csp-table">
              {rows.map((row, i) => (
                <div key={i} className="csp-tableRow">
                  <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                    <h3 className="csp-rowName">{row.name}</h3>
                    {t(row.activity) && <p className="csp-rowMeta">{row.activity}</p>}
                  </div>
                  <div style={{ minWidth: 0, flex: "1 1 280px" }}>
                    {has(row.appointments) ? (
                      <>
                        <div className="csp-barHead">
                          <span className="csp-mono csp-small">Appointments produced</span>
                          {teaser ? <span className="csp-lockBadge">🔒</span> : <span className="csp-rowValue">{fmt(row.appointments)}</span>}
                        </div>
                        {teaser ? <div className="csp-track" /> : <Bar value={row.appointments} max={max} tone={row.appointments === max ? "gold" : "mid"} />}
                      </>
                    ) : (
                      <span className="csp-mono csp-small">Not tracked</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {teaser && <div className="csp-fade" />}
          </div>
          {!teaser && takeaways.length > 0 && (
            <div className="csp-twoCol csp-mt28">
              {takeaways.map((x, i) => (
                <div key={i} style={{ minWidth: 0, flex: "1 1 240px" }}>
                  <h4 className="csp-h4">{x.title}</h4>
                  <p className="csp-small15">{x.body}</p>
                </div>
              ))}
            </div>
          )}
        </>
      );
    }
    case "primaryContact": {
      const pc = r.primaryContact;
      const pressures = pc.pressures.filter((x) => t(x.title) || t(x.body));
      const reasons = pc.partnerReasons.filter((x) => t(x.title) || t(x.body));
      return (
        <>
          {t(pc.intro) && <p className="csp-lead csp-mb36">{pc.intro}</p>}
          <div className="csp-buyer">
            <p className="csp-mono csp-small csp-mb10">{t(pc.eyebrow) || "Callbox works with"}</p>
            <h3 className="csp-display csp-buyerRole">{t(pc.role) || <span className="csp-empty">Role</span>}</h3>
            {t(pc.context) && <p className="csp-body16 csp-mb32">{pc.context}</p>}
            {pressures.length > 0 && (
              <>
                <p className="csp-mono csp-small csp-headingColor csp-mb18">What this role is carrying</p>
                <div className="csp-grid2">
                  {pressures.map((x, i) => (
                    <div key={i} className="csp-ruled">
                      <h4 className="csp-h4">{x.title}</h4>
                      <p className="csp-small15">{x.body}</p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          {reasons.length > 0 && (
            <div className="csp-boxed csp-mt28">
              <p className="csp-mono csp-small csp-mb14">Why that leads to a partner rather than a hire</p>
              <div className="csp-twoCol">
                {reasons.map((x, i) => (
                  <div key={i} style={{ minWidth: 0, flex: "1 1 240px" }}>
                    <h4 className="csp-h4">{x.title}</h4>
                    <p className="csp-small15">{x.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      );
    }
    case "howItRan": {
      const hr = r.howItRan;
      const steps = hr.steps.filter((x) => t(x.title) || t(x.body));
      const roles = rolesWithShare(r);
      const total = roles.reduce((s, x) => s + x.count, 0);
      const max = Math.max(0, ...roles.map((x) => x.count));
      return (
        <>
          {steps.length > 0 && (
            <div className="csp-grid2 csp-steps">
              {steps.map((x, i) => (
                <div key={i} style={{ minWidth: 0 }}>
                  <p className="csp-mono csp-small csp-mb10">No. {String(i + 1).padStart(2, "0")}</p>
                  <h3 className="csp-h3">{x.title}</h3>
                  <p className="csp-body16">{x.body}</p>
                </div>
              ))}
            </div>
          )}
          {roles.length > 0 && (
            <div className="csp-mt48">
              {t(hr.rolesHeading) && <h3 className="csp-display csp-h3big">{hr.rolesHeading}</h3>}
              {t(hr.rolesIntro) && <p className="csp-body16 csp-mb24">{hr.rolesIntro}</p>}
              <div className="csp-boxed">
                <h4 className="csp-mono csp-small csp-headingColor csp-mb20">Appointments by role, all {fmt(total)}</h4>
                <ul className="csp-roles">
                  {roles.map((x, i) => (
                    <li key={i}>
                      <div className="csp-barHead csp-mb5">
                        <span className={x.top ? "csp-roleTop" : "csp-role"}>{x.role}</span>
                        <span className={x.top ? "csp-roleTop" : "csp-roleNum"}>
                          {fmt(x.count)} · {x.pct}%
                        </span>
                      </div>
                      <Bar value={x.count} max={max} tone={x.top ? "gold" : "mid"} />
                    </li>
                  ))}
                </ul>
                {t(hr.rolesFootnote) && <p className="csp-footnote">{hr.rolesFootnote}</p>}
              </div>
            </div>
          )}
        </>
      );
    }
    case "progression":
      return (
        <>
          <Paras xs={r.progression.body} last="mb0" />
          {!inline ? null : <div className="csp-mt28"><QuarterCard r={r} /></div>}
        </>
      );
    case "funnel": {
      const stages = r.funnel.stages.filter((s) => has(s.value));
      return (
        <>
          {t(r.funnel.intro) && <p className="csp-lead csp-mb36">{r.funnel.intro}</p>}
          <div className="csp-table">
            {stages.map((s, i) => (
              <div key={i} className="csp-tableRow">
                <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                  <h3 className="csp-rowName">{s.name}</h3>
                  {t(s.description) && <p className="csp-rowMeta">{s.description}</p>}
                </div>
                <span className="csp-display csp-funnelValue">{fmt(s.value as number)}</span>
              </div>
            ))}
          </div>
        </>
      );
    }
    case "whatChanged": {
      const q = r.whatChanged.quote;
      return (
        <>
          <ul className="csp-outcomes">
            {r.whatChanged.outcomes.filter(t).map((o, i) => (
              <li key={i}>
                <span className="csp-square" />
                <p>{o}</p>
              </li>
            ))}
          </ul>
          {t(q.text) && (
            <blockquote className="csp-pull csp-mt36">
              <p>“{q.text}”</p>
              {(t(q.name) || t(q.title)) && <cite className="csp-mono csp-small">{[q.name, q.title].filter(t).join(" · ")}</cite>}
            </blockquote>
          )}
        </>
      );
    }
    case "whereNext": {
      const w = r.whereNext;
      const recs = w.recommendations.filter((x) => t(x.title) || t(x.body));
      return (
        <>
          {t(w.intro) && <p className="csp-lead csp-mb36" style={{ maxWidth: "60ch" }}>{w.intro}</p>}
          <div className="csp-grid3">
            {recs.map((x, i) => (
              <div key={i} className="csp-ruled csp-pt20">
                <h3 className="csp-h3sm">{x.title}</h3>
                <p className="csp-small15">{x.body}</p>
              </div>
            ))}
          </div>
          {t(w.footnote) && <p className="csp-note csp-mt36">{w.footnote}</p>}
        </>
      );
    }
  }
  return null;
}

function QuarterCard({ r }: { r: RevampCaseStudy }) {
  const p = r.progression;
  const qs = p.quarters.filter((q) => t(q.label) && (has(q.count) || q.isPartial));
  const max = Math.max(0, ...qs.map((q) => q.count ?? 0));
  const total = qs.reduce((s, q) => s + (q.count ?? 0), 0);
  return (
    <div className="csp-quarterCard">
      <div className="csp-quarterHead">
        <h3 className="csp-mono csp-small13 csp-headingColor">{t(p.chartTitle) || "Sales-qualified appointments, by quarter"}</h3>
        <span className="csp-mono csp-small">{/\btotal\b/i.test(p.chartMeta) ? t(p.chartMeta) : [`${fmt(total)} total`, t(p.chartMeta)].filter(Boolean).join(" · ")}</span>
      </div>
      <ul className="csp-quarters">
        {qs.map((q, i) => (
          <li key={i} className={q.isPeak ? "csp-peak" : ""}>
            <p className="csp-mono csp-small13 csp-mb14" style={{ color: q.isPeak ? "var(--cs-heading)" : undefined }}>
              {q.label}
            </p>
            <div className="csp-quarterValue" style={{ color: q.isPartial ? "var(--cs-mute)" : undefined }}>
              {has(q.count) ? fmt(q.count) : "–"}
            </div>
            <div className="csp-mb14">{has(q.count) ? <Bar value={q.count} max={max} tone={q.isPeak ? "gold" : q.isPartial ? "muted" : "mid"} /> : <div className="csp-track" />}</div>
            {t(q.note) && <p className="csp-quarterNote">{q.note}</p>}
          </li>
        ))}
      </ul>
      {t(p.footnote) && <p className="csp-footnote csp-mt32">{p.footnote}</p>}
    </div>
  );
}

/* ----------------------------------- gate ----------------------------------- */

function Inside({ m }: { m: PreviewModel }) {
  return (
    <div className="csp-inside">
      <p className="csp-mono csp-small csp-sectionLabel" style={{ width: "fit-content", marginBottom: 24 }}>
        Inside the full case study
      </p>
      {m.teasers.map((x) => (
        <TeaserItem key={x.id} x={x} />
      ))}
      {m.alsoInside && <p className="csp-insideAlso">{m.alsoInside}</p>}
    </div>
  );
}

function TeaserItem({ x }: { x: Teaser }) {
  return (
    <div className="csp-teaser">
      <p className="csp-mono csp-small">
        {x.num} · {x.label}
      </p>
      <h3 className="csp-teaserHeading">{x.heading || <span className="csp-empty">Heading</span>}</h3>
      <p className="csp-small15">{x.hook}</p>
      {x.buyerRole && (
        <div className="csp-teaserBuyer">
          <p className="csp-mono csp-small">The buyer</p>
          <b>{x.buyerRole}</b>
        </div>
      )}
      {x.silhouette && x.silhouette.heights.length > 0 && (
        <div className="csp-silhouette" aria-hidden>
          {x.silhouette.heights.map((h, i) => (
            <span
              key={i}
              style={{
                height: `${Math.round((h / 100) * 56)}px`,
                background: i === x.silhouette!.peak ? "var(--cs-yellow)" : i === x.silhouette!.partial ? "#e3e1db" : "#a8a5a0",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function GateForm({ m, onUnlock }: { m: PreviewModel; onUnlock?: () => void }) {
  const field = (label: string, placeholder: string) => (
    <label className="csp-field">
      <span className="csp-mono csp-fieldLabel">
        {label} <span style={{ color: "var(--cs-accent)" }}>*</span>
      </span>
      <input placeholder={placeholder} readOnly tabIndex={-1} />
    </label>
  );
  return (
    <div className="csp-gate">
      <div className="csp-gateHead">
        <span className="csp-gateIcon">🔒</span>
        <div>
          <p className="csp-display csp-gateTitle">Read the full case study</p>
          <p className="csp-gatePromise">{m.unlockPromise}</p>
        </div>
      </div>
      <div className="csp-gateBody">
        <div className="csp-fieldRow">
          {field("First name", "Jane")}
          {field("Last name", "Doe")}
        </div>
        {field("Work email", "jane@company.com")}
        {field("Company", "Acme Corp")}
        <label className="csp-field">
          <span className="csp-mono csp-fieldLabel">
            Job title <span style={{ color: "var(--cs-accent)" }}>*</span>
          </span>
          <input placeholder="Select…" readOnly tabIndex={-1} />
        </label>
        <label className="csp-field">
          <span className="csp-mono csp-fieldLabel">Phone</span>
          <input placeholder="+1 (555) 000-0000" readOnly tabIndex={-1} />
        </label>
        <span className="csp-mono csp-fieldLabel">
          Company size <span style={{ color: "var(--cs-accent)" }}>*</span>
        </span>
        <div className="csp-sizes">
          {["1–10", "11–50", "51–200", "201–500", "501–1,000", "1,000+"].map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <button type="button" className="csp-unlock" onClick={onUnlock}>
          Unlock the full case study →
        </button>
        <p className="csp-gateNote">Preview: nothing you type is sent or stored.</p>
      </div>
    </div>
  );
}

function Cta({ m }: { m: PreviewModel }) {
  return (
    <section className="csp-cta">
      <div className="csp-container">
        <div className="csp-ctaRow">
          <div style={{ minWidth: 0, flex: "999 1 460px" }}>
            <p className="csp-mono csp-small csp-sectionLabel" style={{ width: "fit-content", marginBottom: 16 }}>
              Your pipeline
            </p>
            <h2 className="csp-display csp-h2" style={{ maxWidth: "22ch", marginBottom: 16 }}>
              Start with the buyer you cannot reach.
            </h2>
            <p className="csp-body17" style={{ maxWidth: "54ch" }}>
              Tell us which titles you need in front of and what a useful sales conversation looks like for your team. We will talk through the campaign it calls for.
            </p>
          </div>
          <span className="csp-ctaButton">Talk to our team</span>
        </div>
        {t(m.sheet.methodologyNote) && <p className="csp-method">{m.sheet.methodologyNote}</p>}
      </div>
    </section>
  );
}

/* ------------------------------------ css ------------------------------------ */

const CSS = `
.csp{--cs-ink:#0e0e0e;--cs-yellow:#ffca09;--cs-paper:#f4f2ec;--cs-surface:#fff;--cs-stat-bg:#faf9f5;--cs-heading:#0e0e0e;--cs-strong:#1e1c19;--cs-body:#2e2b27;--cs-label:#3d3a35;--cs-mute:#5e5a53;--cs-back:#3d3a35;--cs-border:#e8e6e0;--cs-rule:#d9d5cb;--cs-accent:#8a5a00;--cs-highlight:#ffca09;--cs-pill-border:#0e0e0e;
  font-family:var(--font-body),"DM Sans",sans-serif;color:var(--cs-body);background:var(--cs-surface);-webkit-font-smoothing:antialiased;min-width:0}
.csp :where(*){box-sizing:border-box}
.csp :where(p,h1,h2,h3,h4,ul,dl,dd,blockquote){margin:0;padding:0}
.csp :where(ul){list-style:none}
.csp-dark{--cs-heading:#fff;--cs-strong:#ffffffeb;--cs-body:#ffffffd1;--cs-label:#ffffffbd;--cs-mute:#ffffffa3;--cs-back:#ffffffc7;--cs-border:#ffffff24;--cs-rule:#ffffff2e;--cs-pill-border:#ffffff29;--cs-surface:#ffffff0f;--cs-stat-bg:#ffffff0f;--cs-highlight:color-mix(in srgb,var(--cs-yellow) 42%,transparent);--cs-accent:#ffca09;background:var(--cs-ink);color:var(--cs-body)}
.csp-display{font-family:var(--font-display),Arial,sans-serif;font-variation-settings:"wdth" 86;letter-spacing:-.025em;color:var(--cs-heading)}
.csp-mono{font-family:var(--font-mono),ui-monospace,monospace;text-transform:uppercase;letter-spacing:.08em;font-weight:600}
.csp-container{max-width:1280px;margin:0 auto;padding-left:24px;padding-right:24px}
.csp-empty{opacity:.35;font-style:italic}

.csp-nav{background:#fff;border-bottom:1px solid var(--cs-border);height:68px;position:sticky;top:0;z-index:5}
.csp-navInner{max-width:1440px;margin:0 auto;height:100%;padding:0 24px;display:flex;align-items:center;justify-content:space-between;gap:24px}
.csp-navLinks{display:none;gap:28px;font-size:14px;color:#3d3a35}
.csp-navCta{background:var(--cs-yellow);color:var(--cs-ink);font-weight:700;font-size:13px;border-radius:8px;padding:9px 14px}

.csp-hero{padding:56px 0 48px}
.csp-heroInner{display:flex;flex-direction:column;gap:24px;min-width:0}
.csp-back{color:var(--cs-back);font-size:14px;font-weight:600;min-height:28px;display:inline-flex;align-items:center}
.csp-eyebrow{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-width:0}
.csp-pill{border:1px solid var(--cs-pill-border);background:var(--cs-ink);color:#fff;letter-spacing:.1em;border-radius:999px;align-items:center;gap:8px;padding:6px 12px;font-size:11px;display:inline-flex}
.csp-pillDot{background:var(--cs-yellow);border-radius:999px;width:6px;height:6px}
.csp-eyebrowMeta{color:var(--cs-mute);font-size:12px;overflow-wrap:anywhere;max-width:100%}
.csp-lockChip{border:1px solid var(--cs-pill-border);border-radius:999px;padding:4px 10px;font-size:10px;color:var(--cs-mute)}
.csp-title{text-wrap:balance;max-width:32ch;font-size:clamp(36px,5vw,64px);font-weight:900;line-height:1.02;overflow-wrap:anywhere}
.csp-mark{background:linear-gradient(transparent 58%,var(--cs-highlight) 58%);-webkit-box-decoration-break:clone;box-decoration-break:clone;padding:0 .06em}
.csp-dek{max-width:62ch;font-size:18px;line-height:1.55;color:var(--cs-body)}
.csp-subDek{max-width:62ch;font-size:17px;line-height:1.6;color:var(--cs-mute)}
.csp-preferred{align-self:flex-start;background:#fff;color:#1e1c19;border-radius:999px;font-size:13px;font-weight:500;padding:7px 14px;display:inline-flex;gap:8px;align-items:center}
.csp-stats{margin-top:8px;display:grid;grid-template-columns:1fr;gap:16px}
.csp-stat{background:var(--cs-stat-bg);border:1px solid var(--cs-border);border-top:4px solid var(--cs-yellow);border-radius:16px;display:flex;flex-direction:column;gap:10px;padding:16px;min-width:0}
.csp-statValue{overflow-wrap:anywhere;font-size:36px;font-weight:800;line-height:1}
.csp-statLabel{color:var(--cs-label);font-size:12px;line-height:1.5}

.csp-facts{background:var(--cs-paper);border-bottom:1px solid var(--cs-border);padding:36px 0}
.csp-factsGrid{display:grid;grid-template-columns:1fr;gap:28px 40px}
.csp-factLabel{margin-bottom:7px;font-size:11px;line-height:1.5;color:var(--cs-mute)}
.csp-factValue{font-size:15px;line-height:1.45;color:var(--cs-strong)}
.csp-factLock{display:block;font-size:10px;color:var(--cs-mute);margin-top:4px}

.csp-section{border-top:1px solid var(--cs-border);padding:64px 0}
.csp-bg-surface{background:var(--cs-surface)}
.csp-bg-paper{background:var(--cs-paper)}
.csp-bg-plain{background:transparent;padding:48px 0}
.csp-sectionRow{display:flex;flex-wrap:wrap;column-gap:64px;row-gap:24px}
.csp-sectionLabelCol{min-width:0;flex:0 1 240px}
.csp-sectionLabel{border-top:3px solid var(--cs-yellow);padding-top:10px;font-size:12px;line-height:1.5;color:var(--cs-mute)}
.csp-sectionMain{display:flex;min-width:0;flex:999 1 560px;gap:16px}
.csp-sectionNum{width:28px;flex:none;padding-top:12px;font-size:13px;color:var(--cs-mute)}
.csp-sectionBody{min-width:0;flex:1}
.csp-h2{margin-bottom:32px;max-width:26ch;text-wrap:balance;font-size:28px;font-weight:800;line-height:1.1}
.csp-lead{font-size:18px;line-height:1.65;color:var(--cs-body)}
.csp-body16{font-size:16px;line-height:1.62;color:var(--cs-body)}
.csp-body17{font-size:17px;line-height:1.6;color:var(--cs-body)}
.csp-small15{font-size:15px;line-height:1.6;color:var(--cs-body)}
.csp-small{font-size:12px;line-height:1.5;color:var(--cs-mute)}
.csp-small13{font-size:13px;line-height:1.5;color:var(--cs-mute)}
.csp-headingColor{color:var(--cs-heading)}
.csp-h3{margin-bottom:10px;font-size:21px;font-weight:700;line-height:1.28;color:var(--cs-heading)}
.csp-h3sm{margin-bottom:10px;font-size:18px;font-weight:700;line-height:1.3;color:var(--cs-heading)}
.csp-h3big{margin-bottom:10px;font-size:24px;font-weight:800;line-height:1.15}
.csp-h4{margin-bottom:6px;font-size:16px;font-weight:700;color:var(--cs-heading)}
.csp-mb0{margin-bottom:0}.csp-mb5{margin-bottom:5px}.csp-mb10{margin-bottom:10px}.csp-mb14{margin-bottom:14px}.csp-mb18{margin-bottom:18px}.csp-mb20{margin-bottom:20px}.csp-mb24{margin-bottom:24px}.csp-mb32{margin-bottom:32px}.csp-mb36{margin-bottom:36px}.csp-mb48{margin-bottom:48px}
.csp-mt28{margin-top:28px}.csp-mt32{margin-top:32px}.csp-mt36{margin-top:36px}.csp-mt48{margin-top:48px}.csp-pt20{padding-top:20px}
.csp-pull{margin-top:36px;border-left:3px solid var(--cs-yellow);padding-left:28px}
.csp-pull p{font-size:19px;font-weight:600;line-height:1.45;letter-spacing:-.012em;color:var(--cs-heading)}
.csp-pull cite{display:block;margin-top:12px;font-style:normal}

.csp-table{overflow:hidden;border-radius:16px;border:1px solid var(--cs-border);background:#fff}
.csp-tableRow{display:flex;flex-wrap:wrap;align-items:center;gap:20px;border-bottom:1px solid var(--cs-border);padding:24px 20px}
.csp-tableRow:last-child{border-bottom:0}
.csp-rowName{margin-bottom:4px;font-size:19px;font-weight:700;color:var(--cs-heading)}
.csp-rowMeta{font-size:14px;line-height:1.5;color:var(--cs-mute)}
.csp-barHead{margin-bottom:6px;display:flex;align-items:baseline;justify-content:space-between;gap:16px}
.csp-rowValue{font-size:20px;font-weight:700;color:var(--cs-heading)}
.csp-lockBadge{font-size:11px;background:#ece9e2;border-radius:4px;padding:1px 8px}
.csp-track{height:8px;overflow:hidden;border-radius:999px;background:color-mix(in srgb,var(--cs-heading) 6%,transparent)}
.csp-fadeWrap{position:relative;max-height:300px;overflow:hidden}
.csp-fade{position:absolute;left:0;right:0;bottom:0;height:160px;background:linear-gradient(transparent,#fff)}
.csp-twoCol{display:flex;flex-wrap:wrap;gap:32px}
.csp-funnelValue{font-size:34px;font-weight:800;margin-left:auto}

.csp-buyer{border-radius:16px;border:1px solid var(--cs-border);border-top:3px solid var(--cs-yellow);background:var(--cs-paper);padding:32px 24px}
.csp-buyerRole{margin-bottom:8px;font-size:26px;font-weight:800;line-height:1.1}
.csp-grid2{display:grid;grid-template-columns:1fr;gap:24px 36px}
.csp-steps{gap:36px 40px}
.csp-grid3{display:grid;grid-template-columns:1fr;gap:28px}
.csp-ruled{min-width:0;border-top:1px solid var(--cs-rule);padding-top:16px}
.csp-boxed{border-radius:16px;border:1px solid var(--cs-border);padding:32px 24px}
.csp-roles{display:flex;flex-direction:column;gap:14px}
.csp-role{min-width:0;font-size:15px;color:var(--cs-strong)}
.csp-roleTop{font-size:15px;font-weight:700;color:var(--cs-heading);flex-shrink:0}
.csp-roleNum{flex-shrink:0;font-size:15px;font-weight:700;color:var(--cs-mute)}
.csp-footnote{margin-top:20px;border-top:1px solid var(--cs-border);padding-top:16px;font-size:13px;line-height:1.6;color:var(--cs-mute)}

.csp-quarterCard{border-radius:16px;border:1px solid var(--cs-border);background:#fff;padding:24px}
.csp-quarterHead{margin-bottom:32px;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:16px;border-bottom:1px solid var(--cs-border);padding-bottom:20px}
.csp-quarters{display:flex;flex-wrap:wrap;gap:24px}
.csp-quarters li{min-width:0;flex:1 1 150px}
.csp-quarters li.csp-peak{border-left:3px solid var(--cs-yellow);padding-left:20px}
.csp-quarterValue{margin-bottom:10px;font-size:34px;font-weight:700;line-height:1;letter-spacing:-.02em;color:var(--cs-heading)}
.csp-quarterNote{font-size:14px;line-height:1.55;color:var(--cs-body)}

.csp-outcomes{border-bottom:1px solid var(--cs-border)}
.csp-outcomes li{display:flex;align-items:flex-start;gap:24px;border-top:1px solid var(--cs-border);padding:22px 0}
.csp-square{margin-top:9px;display:block;width:8px;height:8px;flex:none;background:var(--cs-yellow)}
.csp-outcomes p{min-width:0;font-size:17px;line-height:1.6;color:var(--cs-body)}
.csp-note{font-size:13px;line-height:1.6;color:var(--cs-mute)}

.csp-locked{background:#fff;border-top:1px solid var(--cs-border)}
.csp-lockedInner{display:flex;flex-direction:column;gap:32px;padding-top:16px;padding-bottom:80px}
.csp-lockedMain{min-width:0;flex:999 1 560px}
.csp-lockedMain .csp-section{border-top:0;border-bottom:1px solid var(--cs-border)}
.csp-lockedMain .csp-sectionRow{column-gap:40px}
.csp-aside{min-width:0}
.csp-inside{margin-top:48px;border-radius:16px;background:var(--cs-paper);padding:32px 24px}
.csp-teaser{border-bottom:1px solid var(--cs-rule);padding:20px 0}
.csp-teaser:first-of-type{padding-top:0}
.csp-teaserHeading{margin:6px 0;font-size:19px;font-weight:700;color:var(--cs-heading)}
.csp-teaserBuyer{margin-top:14px;display:inline-block;background:#fff;border:1px solid var(--cs-border);border-top:3px solid var(--cs-yellow);border-radius:10px;padding:10px 14px}
.csp-teaserBuyer b{font-family:var(--font-display),Arial,sans-serif;font-variation-settings:"wdth" 86;font-size:16px;color:var(--cs-heading)}
.csp-silhouette{margin-top:16px;display:flex;align-items:flex-end;gap:8px;height:56px}
.csp-silhouette span{width:44px;border-radius:2px}
.csp-insideAlso{margin-top:24px;font-size:14px;color:var(--cs-mute)}

.csp-gate{border:1px solid var(--cs-border);border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 12px 32px #0e0e0e0f}
.csp-gateHead{background:var(--cs-ink);color:#fff;padding:20px;display:flex;gap:12px;align-items:flex-start}
.csp-gateIcon{flex:none;width:32px;height:32px;border-radius:8px;background:var(--cs-yellow);display:grid;place-items:center;font-size:14px}
.csp-gateTitle{font-size:20px;font-weight:800;color:#fff;margin-bottom:6px}
.csp-gatePromise{font-size:13px;line-height:1.5;color:#ffffffd1}
.csp-gateBody{padding:20px;display:flex;flex-direction:column;gap:14px}
.csp-fieldRow{display:flex;gap:10px}
.csp-fieldRow .csp-field{flex:1;min-width:0}
.csp-field{display:flex;flex-direction:column;gap:6px}
.csp-fieldLabel{font-size:10px;color:var(--cs-label)}
.csp-field input{width:100%;font:inherit;font-size:14px;border:1px solid #bdb8ac;border-radius:8px;padding:10px 12px;background:#fff;color:var(--cs-strong);pointer-events:none}
.csp-sizes{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:-6px}
.csp-sizes span{border:1px solid #bdb8ac;border-radius:8px;text-align:center;font-size:13px;padding:9px 4px}
.csp-unlock{margin-top:6px;border:0;border-radius:8px;background:var(--cs-yellow);color:var(--cs-ink);font:inherit;font-weight:700;font-size:14px;padding:13px;cursor:pointer}
.csp-gateNote{text-align:center;font-size:12px;color:var(--cs-mute)}

.csp-cta{border-top:1px solid var(--cs-border);background:#fff;padding:64px 0}
.csp-ctaRow{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:32px 48px;border-bottom:1px solid var(--cs-border);padding-bottom:40px}
.csp-ctaButton{flex:none;display:inline-flex;align-items:center;min-height:44px;border-radius:999px;background:var(--cs-yellow);color:var(--cs-ink);font-weight:700;font-size:16px;padding:14px 32px}
.csp-method{margin-top:28px;max-width:78ch;font-size:13px;line-height:1.65;color:var(--cs-mute)}

.csp-footer{background:var(--cs-ink);color:#ffffffbd;padding:64px 0 32px;font-size:13px}
.csp-footerTop{display:grid;grid-template-columns:1fr;gap:32px}
.csp-footerBrand p{margin-top:16px;max-width:34ch;line-height:1.6}
.csp-footerContact{color:#fff;font-weight:600}
.csp-footerCol .csp-mono{color:var(--cs-yellow);font-size:11px;margin-bottom:14px}
.csp-footerCol li{margin-bottom:10px}
.csp-footerBottom{margin-top:40px;border-top:1px solid #ffffff24;padding-top:20px;font-size:12px;color:#ffffffa3}

@media (min-width:360px){.csp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (min-width:640px){
  .csp-sectionMain{gap:24px}.csp-sectionNum{width:40px}
  .csp-factsGrid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .csp-stat{padding:24px}.csp-statValue{font-size:56px;font-weight:900}
  .csp-footerTop{grid-template-columns:repeat(2,1fr)}
}
@media (min-width:768px){
  .csp-section{padding:96px 0}.csp-bg-plain{padding:48px 0}
  .csp-h2{font-size:36px}.csp-dek{font-size:20px}
  .csp-pull p{font-size:23px}
  .csp-tableRow{padding:24px 30px}
  .csp-buyer{padding:36px 40px}.csp-buyerRole{font-size:30px}
  .csp-boxed{padding:32px 36px}
  .csp-grid2{grid-template-columns:repeat(2,minmax(0,1fr))}
  .csp-grid3{grid-template-columns:repeat(3,minmax(0,1fr))}
  .csp-quarterCard{padding:40px}
  .csp-cta{padding:96px 0}
  .csp-inside{padding:32px 40px}
}
@media (min-width:1024px){
  .csp-navLinks{display:flex}
  .csp-hero{padding:92px 0 64px}
  .csp-stats{grid-template-columns:repeat(4,minmax(0,1fr))}
  .csp-factsGrid{grid-template-columns:repeat(4,minmax(0,1fr))}
  .csp-lockedInner{flex-direction:row;align-items:flex-start;gap:48px}
  .csp-aside{flex:0 0 400px;position:sticky;top:92px;margin-top:48px}
  .csp-footerTop{grid-template-columns:2fr repeat(4,1fr)}
}
`;
