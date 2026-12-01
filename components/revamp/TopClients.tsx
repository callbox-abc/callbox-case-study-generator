"use client";

// Import panel quick picks, both read from Supabase (no CallboxOne or HubSpot calls here):
//  - TopClients: this week's 5 most active clients, built Mondays 08:00 PH by the cron job, each
//    with its full import data, so a click fills the sheet instantly.
//  - RecentClients: clients anyone imported recently (shared), with any CMS draft made from them.
// Logos come from BrandIcons; the Community plan requires the visible "Icons by BrandIcons" link.

import { useEffect, useState } from "react";
import { Globe, Star } from "lucide-react";
import type { JobStatus, TopClient, TopClientsSnapshot } from "@/lib/topClients";
import { basisLine, type AutoDraftView, type FeaturedBasis } from "@/lib/caseStudyOfWeek";
import { previewUrl } from "@/lib/previewChannel";
import type { RecentClient } from "@/lib/recentClients";

const LOGO_KEY = process.env.NEXT_PUBLIC_BRANDICONS_KEY || "";
const YELLOW = "#f5b914";
const card: React.CSSProperties = {
  display: "grid",
  gap: 6,
  alignContent: "start",
  padding: 12,
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.14)",
  background: "#191a1e",
  color: "#f5f5f7",
  textAlign: "left",
  cursor: "pointer",
  minHeight: 112,
  font: "inherit",
};
const muted: React.CSSProperties = { color: "#a4a4ae", fontSize: 12, lineHeight: 1.45 };

// No website on record (or the logo didn't load): a globe placeholder in the same box.
// `name` is kept in the props so the callers don't change.
export function Logo({ domain, size = 36 }: { name: string; domain: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const box: React.CSSProperties = { width: size, height: size, borderRadius: 8, flex: "0 0 auto", background: "#232429" };
  if (!domain || !LOGO_KEY || failed) {
    return (
      <div style={{ ...box, display: "grid", placeItems: "center", color: "#a4a4ae" }} aria-hidden>
        <Globe size={Math.round(size * 0.5)} strokeWidth={1.75} />
      </div>
    );
  }
  const src = `https://cdn.brandicons.dev/icons/${encodeURIComponent(domain)}/medium?key=${encodeURIComponent(LOGO_KEY)}&p=@letter&pl=@loader-spin&bg=auto`;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" width={size} height={size} style={{ ...box, objectFit: "contain" }} onError={() => setFailed(true)} />;
}

const DAY = 864e5;
export function ago(isoTime: string): string {
  const ms = Date.now() - Date.parse(isoTime);
  if (!Number.isFinite(ms) || ms < 0) return "just now";
  const min = Math.round(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(ms / DAY);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "Asia/Manila" });

/* --------------------------------- weekly picks --------------------------------- */

const POLL_MS = 15_000;

// Whole-job progress: checking clients 0-85%, choosing the top 5 to 88%, saving their data to 100%.
function jobPercent(job: JobStatus): number {
  if (job.phase === "rank") return job.candidates ? Math.max(2, Math.round((job.measured / job.candidates) * 85)) : 2;
  if (job.phase === "select") return 86;
  if (job.phase === "import") return 88 + Math.round((job.imported / Math.max(1, job.picks)) * 12);
  return 100;
}

function jobStage(job: JobStatus): string {
  if (job.phase === "rank")
    return job.candidates ? `checking clients: ${job.measured} of ${job.candidates}` : "loading the client list";
  if (job.phase === "select") return "choosing the top 5";
  if (job.phase === "import") return `saving the top 5's data: ${job.imported} of ${job.picks || 5}`;
  return "publishing";
}

function JobProgress({ job, first }: { job: JobStatus; first: boolean }) {
  const pct = jobPercent(job);
  return (
    <div style={{ marginTop: 10 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Weekly snapshot progress">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", ...muted }}>
        <span>
          {first ? "Building the first weekly snapshot" : "Updating this week's snapshot (last week's list is shown until it's done)"}
          {" · "}
          {jobStage(job)}
        </span>
        <b style={{ color: "#f5f5f7" }}>{pct}%</b>
      </div>
      <div style={{ marginTop: 6, height: 6, borderRadius: 3, background: "#191a1e", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", borderRadius: 3, background: YELLOW, transition: "width 0.8s ease" }} />
      </div>
      {job.lastError && <div style={{ ...muted, marginTop: 4, color: "#fca5a5" }}>Last error: {job.lastError}</div>}
    </div>
  );
}

const weekLabel = (cycle: string) =>
  new Date(`${cycle}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

const statLine = (c: TopClient) =>
  [c.topChannel && `${c.topChannel}-led`, `${c.months} month${c.months === 1 ? "" : "s"} running`].filter(Boolean).join(" · ");

const PHASE_LABEL: Record<AutoDraftView["phase"], string> = {
  sheet: "Writing the case study and SEO fields with AI (up to 5 minutes)",
  image: "Making the featured image",
  cms: "Creating the WordPress draft",
  pdf: "Printing the PDF and uploading it to the Media Library",
  done: "Done",
};
const PHASES: AutoDraftView["phase"][] = ["sheet", "image", "cms", "pdf", "done"];
type DraftAction = "start" | "retry" | "image" | "rerun" | "email";
const linkStyle: React.CSSProperties = { color: YELLOW, fontWeight: 700 };
const smallBtn: React.CSSProperties = {
  padding: "7px 12px",
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.22)",
  background: "transparent",
  color: "#f5f5f7",
  font: "inherit",
  fontSize: 12.5,
  fontWeight: 700,
  cursor: "pointer",
};

// The Monday auto-draft of the pick (lib/autoDraft.ts): progress, the WordPress draft with its
// featured image and PDF, and the fields left for the team.
function AutoDraftStatus({
  d,
  busy,
  busyAction,
  onRun,
  startError,
}: {
  d: AutoDraftView | null;
  busy: boolean;
  busyAction: DraftAction | null;
  onRun: (action: DraftAction) => void;
  startError: string;
}) {
  const box: React.CSSProperties = { display: "grid", gap: 6, padding: "10px 12px", borderRadius: 8, background: "rgba(0,0,0,0.25)", fontSize: 12.5 };
  if (!d) {
    return (
      <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={startError ? { ...muted, color: "#fca5a5" } : muted}>
          {startError ? `Auto-draft could not start: ${startError}` : "Not auto-drafted yet. New weeks are drafted on Monday at 8:00 AM PH, right after the pick."}
        </span>
        <button style={smallBtn} disabled={busy} onClick={() => onRun("start")}>
          {busy ? "Starting…" : "Draft it now"}
        </button>
      </div>
    );
  }
  if (d.status !== "done") {
    const pct = Math.round((PHASES.indexOf(d.phase) / (PHASES.length - 1)) * 100);
    return (
      <div style={box} role="status">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span>
            <b>{d.status === "failed" ? "Auto-draft stopped" : "Auto-drafting"}</b>
            <span style={muted}> · {PHASE_LABEL[d.phase]}</span>
          </span>
          {d.status === "failed" ? (
            <button style={smallBtn} disabled={busy} onClick={() => onRun("retry")}>
              {busy ? "Retrying…" : "Retry"}
            </button>
          ) : (
            <b>{pct}%</b>
          )}
        </div>
        {d.status === "running" && (
          <div style={{ height: 6, borderRadius: 3, background: "#191a1e", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(4, pct)}%`, height: "100%", borderRadius: 3, background: YELLOW, transition: "width 0.8s ease" }} />
          </div>
        )}
        {d.error && <div style={{ color: "#fca5a5" }}>{d.error}</div>}
      </div>
    );
  }
  // Missing SEO or PDF: say what the run fixes. Otherwise it refreshes the draft (or recreates a
  // draft deleted in wp-admin).
  const missing = !d.pdf || d.leftEmpty.some((f) => /^(SEO title|Meta description|Focus keyword)$/.test(f));
  // No WordPress draft (deleted in wp-admin): the run creates a new one.
  const rerunLabel = !d.cmsDraft ? "Create a new draft" : missing ? "Fill SEO and PDF" : "Run again";
  return (
    <div style={box}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline" }}>
        <b>Auto-drafted</b>
        {d.cmsDraft ? (
          <a href={d.cmsDraft.editLink} target="_blank" rel="noreferrer" style={linkStyle}>
            WordPress draft #{d.cmsDraft.id}
          </a>
        ) : (
          <span style={muted}>No WordPress draft</span>
        )}
        {d.image ? (
          <a href={d.image.url} target="_blank" rel="noreferrer" style={linkStyle}>
            Featured image
          </a>
        ) : (
          <span style={muted}>No featured image</span>
        )}
        {d.pdf ? (
          <a href={d.pdf.url} target="_blank" rel="noreferrer" style={linkStyle}>
            PDF
          </a>
        ) : (
          <span style={muted}>No PDF</span>
        )}
      </div>
      {d.leftEmpty.length > 0 && (
        <div style={muted}>
          <b style={{ color: "#f5f5f7" }}>Left empty for the team</b> (no data backs them): {d.leftEmpty.join(", ")}.
        </div>
      )}
      {d.notes.length > 0 && <div style={muted}>{d.notes.join(" ")}</div>}
      <div style={muted}>
        {d.emailedAt
          ? `Emailed the team ${new Date(d.emailedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`
          : "The team hasn't been emailed about this draft yet."}
      </div>
      {startError && (
        <div style={{ color: "#fca5a5" }}>
          {busyAction === "rerun" ? rerunLabel : busyAction === "email" ? "Send email" : "Remake image"} failed: {startError}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          style={smallBtn}
          disabled={busy}
          onClick={() => onRun("rerun")}
          title="Runs the draft again, keeping its image: fills empty SEO fields, updates the WordPress draft (or creates a new one if it was deleted) and makes a new PDF"
        >
          {busy && busyAction === "rerun" ? "Running…" : rerunLabel}
        </button>
        {d.cmsDraft && (
          <button style={smallBtn} disabled={busy} onClick={() => onRun("image")} title="A new featured image on the same WordPress draft; the old one is deleted from the Media Library">
            {busy && busyAction === "image" ? "Making a new image…" : "Remake image"}
          </button>
        )}
        <a style={{ ...smallBtn, textDecoration: "none", display: "inline-flex", alignItems: "center" }} href={previewUrl(d.key)} target="_blank" rel="noreferrer" title="The drafted case study as the revamp page on callboxinc.com">
          Preview page
        </a>
        {d.cmsDraft && (
          <button style={smallBtn} disabled={busy} onClick={() => onRun("email")} title="Emails the team the title, a short description and the WordPress edit link">
            {busy && busyAction === "email" ? "Sending…" : d.emailedAt ? "Send email again" : "Send email"}
          </button>
        )}
      </div>
    </div>
  );
}

// The week's spotlight (lib/caseStudyOfWeek.ts): of the 5 never featured and with no CMS draft yet,
// the one in the industry buyers asked about most (website forms, last 2 weeks), else the most
// active. Same click as a card: loads its saved data (or its auto-drafted sheet).
function CaseStudyOfTheWeek({
  c,
  basis,
  cycle,
  onPick,
  disabled,
  autoDraft,
  draftBusy,
  draftAction,
  onRunDraft,
  startError,
}: {
  c: TopClient;
  basis?: FeaturedBasis;
  cycle: string;
  onPick: (c: TopClient) => void;
  disabled?: boolean;
  autoDraft: AutoDraftView | null;
  draftBusy: boolean;
  draftAction: DraftAction | null;
  onRunDraft: (action: DraftAction) => void;
  startError: string;
}) {
  const drafted = autoDraft?.status === "done";
  const drafting = autoDraft?.status === "running";
  return (
    <section
      aria-label="Case Study of the Week"
      style={{
        display: "grid",
        gap: 12,
        padding: 16,
        marginBottom: 14,
        borderRadius: 10,
        border: `1px solid ${YELLOW}`,
        background: "linear-gradient(135deg, rgba(245,185,20,0.16), rgba(245,185,20,0.03) 55%), #191a1e",
        color: "#f5f5f7",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 9px 3px 7px",
            borderRadius: 999,
            background: YELLOW,
            color: "#0e0e0e",
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          <Star size={13} fill="#0e0e0e" strokeWidth={0} aria-hidden />
          Case Study of the Week
        </span>
        <span style={muted}>Week of {weekLabel(cycle)}</span>
      </div>

      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        <Logo name={c.name} domain={c.domain} size={52} />
        <div style={{ minWidth: 0, flex: "1 1 200px" }}>
          <div style={{ fontWeight: 800, fontSize: 18, lineHeight: 1.2, overflowWrap: "anywhere" }}>{c.name}</div>
          <div style={{ ...muted, fontSize: 12 }}>{c.campaign.campaignName}</div>
        </div>
        <div style={{ textAlign: "right", flex: "0 0 auto" }}>
          <div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, color: YELLOW }}>{c.sql30}</div>
          <div style={{ ...muted, fontSize: 11 }}>appointment{c.sql30 === 1 ? "" : "s"} in 30 days</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ ...muted, flex: "1 1 240px" }}>
          {statLine(c)} · {basisLine(basis)}
          {c.hubspotAmbiguous ? " Several HubSpot matches: none linked." : ""}
        </div>
        <button
          onClick={() => onPick(c)}
          disabled={disabled || drafting}
          title={drafting ? "Wait for the auto-draft to finish" : undefined}
          style={{
            padding: "9px 14px",
            borderRadius: 8,
            border: "none",
            background: YELLOW,
            color: "#0e0e0e",
            font: "inherit",
            fontWeight: 700,
            fontSize: 13,
            cursor: disabled || drafting ? "default" : "pointer",
            opacity: disabled || drafting ? 0.6 : 1,
          }}
        >
          {drafted ? "Review the draft" : "Start this case study"}
        </button>
      </div>

      <AutoDraftStatus d={autoDraft} busy={draftBusy} busyAction={draftAction} onRun={onRunDraft} startError={startError} />
    </section>
  );
}

function noFeaturedNote(snap: TopClientsSnapshot): string {
  const f = snap.featured;
  if (!f || f.clientAccountId !== null || !snap.clients.length) return "";
  const before = f.skipped.filter((s) => s.why === "featured before").length;
  const drafted = f.skipped.length - before;
  const parts = [before && `${before} featured before`, drafted && `${drafted} already with a CMS draft`].filter(Boolean);
  return `No Case Study of the Week: all of this week's clients are taken (${parts.join(", ")}).`;
}

export function TopClients({ onPick, disabled }: { onPick: (c: TopClient) => void; disabled?: boolean }) {
  const [data, setData] = useState<{ snapshot: TopClientsSnapshot | null; job: JobStatus | null; autoDraft?: AutoDraftView | null } | null>(null);
  const [error, setError] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftAction, setDraftAction] = useState<DraftAction | null>(null);
  const [startError, setStartError] = useState("");
  const [reload, setReload] = useState(0);

  // "Draft it now" / "Retry": runs the auto-draft's steps one request at a time (each up to ~5
  // minutes) until it is done, showing each step's state. Closing the panel stops the loop; the
  // draft keeps its progress and Retry or the Monday resume continues it.
  const runDraft = async (action: DraftAction) => {
    setDraftBusy(true);
    setDraftAction(action);
    setStartError("");
    try {
      let next: DraftAction | "step" = action;
      for (let i = 0; i < 12; i++) {
        const r = await fetch("/api/featured/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: next }),
        });
        const json = await r.json().catch(() => null);
        if (!r.ok || !json) throw new Error(json?.error || `HTTP ${r.status}`);
        setData((d) => (d ? { ...d, autoDraft: json.autoDraft } : d));
        if (json.step?.done) break;
        next = "step";
      }
    } catch (e: any) {
      setError("");
      // A failed image remake or email leaves the finished draft as it was; only the message is shown.
      if (action !== "image" && action !== "email") {
        setData((d) => (d ? { ...d, autoDraft: d.autoDraft ? { ...d.autoDraft, status: "failed", error: e?.message || "Auto-draft failed." } : d.autoDraft } : d));
      }
      setStartError(e?.message || "unknown error");
    } finally {
      setDraftBusy(false);
      setReload((n) => n + 1);
    }
  };

  // While the weekly job runs, the saved progress is re-read every 15s so the bar moves on its own.
  // This only reads Supabase; it never calls CallboxOne or HubSpot.
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loaded = false;
    const load = async () => {
      try {
        const r = await fetch("/api/top-clients");
        const json = await r.json().catch(() => null);
        if (!r.ok || !json) throw new Error(json?.error || `HTTP ${r.status}`);
        if (!alive) return;
        loaded = true;
        setData(json);
        setError("");
        // The weekly job or the Monday auto-draft is running: keep the panel moving.
        if (json.job?.status === "running" || json.autoDraft?.status === "running") timer = setTimeout(load, POLL_MS);
      } catch (e: any) {
        if (!alive) return;
        if (!loaded) setError(e?.message || "Could not load the clients snapshot.");
        else timer = setTimeout(load, POLL_MS * 2); // keep showing the last good data and try again
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [reload]);

  if (error) return <div style={{ ...muted, marginTop: 12 }}>Most active clients are unavailable: {error}</div>;
  const snap = data?.snapshot ?? null;
  const job = data?.job ?? null;
  const running = job?.status === "running";
  const stale = Boolean(snap && job && snap.cycle !== job.cycle);
  const featuredId = snap?.featured?.clientAccountId ?? null;
  const star = featuredId === null ? undefined : snap?.clients.find((c) => c.campaign.clientAccountId === featuredId);
  const others = snap?.clients.filter((c) => c !== star);
  const noStar = snap ? noFeaturedNote(snap) : "";

  return (
    <div style={{ marginTop: 12 }}>
      {star && snap && (
        <CaseStudyOfTheWeek
          c={star}
          basis={snap.featured?.basis}
          cycle={snap.cycle}
          onPick={onPick}
          disabled={disabled}
          autoDraft={data?.autoDraft && data.autoDraft.clientAccountId === star.campaign.clientAccountId ? data.autoDraft : null}
          draftBusy={draftBusy}
          draftAction={draftAction}
          onRunDraft={runDraft}
          startError={startError}
        />
      )}
      {noStar && <div style={{ ...muted, marginBottom: 10 }}>{noStar}</div>}

      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 8 }}>
        <b style={{ color: "#f5f5f7" }}>{star ? "Also among this week's most active clients" : "This week's most active clients"}</b>
        <span style={muted}>· running 60+ days, by sales-qualified appointments in the last 30 days · click one to load its saved data instantly</span>
      </div>

      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))" }}>
        {!data &&
          Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ ...card, cursor: "default", opacity: 0.45 }} aria-hidden>
              <div style={{ width: 36, height: 36, borderRadius: 8, background: "#232429" }} />
              <div style={{ height: 11, width: "70%", borderRadius: 4, background: "#232429" }} />
            </div>
          ))}
        {others?.map((c) => (
          <button
            key={c.campaign.clientAccountId}
            style={{ ...card, opacity: disabled ? 0.6 : 1, cursor: disabled ? "default" : "pointer" }}
            disabled={disabled}
            onClick={() => onPick(c)}
            title={`Load ${c.name}`}
          >
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <Logo name={c.name} domain={c.domain} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.25, overflowWrap: "anywhere" }}>{c.name}</div>
                <div style={{ ...muted, fontSize: 11 }}>{c.campaign.campaignName}</div>
              </div>
            </div>
            <div style={{ fontSize: 12.5 }}>
              <b style={{ color: YELLOW }}>{c.sql30}</b> appointment{c.sql30 === 1 ? "" : "s"} in 30 days
            </div>
            <div style={{ ...muted, fontSize: 11.5 }}>{statLine(c)}</div>
            {c.hubspotAmbiguous && (
              <div style={{ ...muted, fontSize: 11 }} title="Several HubSpot companies have this name, so none was linked: pick it in a search or fill the facts by hand">
                Several HubSpot matches: none linked
              </div>
            )}
          </button>
        ))}
      </div>

      {running && job && <JobProgress job={job} first={!snap} />}

      <div style={{ ...muted, marginTop: 6 }}>
        {!data
          ? "Loading this week's clients…"
          : !snap
            ? running
              ? "The 5 cards appear when the snapshot is ready; this panel updates on its own."
              : job?.status === "failed"
                ? `This week's snapshot failed${job.lastError ? `: ${job.lastError}` : "."} It runs again Monday at 8:00 AM PH.`
                : "No snapshot yet. It's built every Monday at 8:00 AM PH."
            : [
                `Snapshot from ${dayLabel(snap.refreshedAt)} · ranked ${snap.measured} of ${snap.candidates} clients`,
                snap.skippedUnnamed ? `${snap.skippedUnnamed} skipped (no matching client in HubSpot)` : "",
                stale && job?.lastError && !running ? `last error: ${job.lastError}` : "",
                stale && job?.status === "failed" ? "this week's update failed, so last week's list is shown" : "",
                `next update ${dayLabel(snap.nextRefresh)}, 8:00 AM PH`,
              ]
                .filter(Boolean)
                .join(" · ") + "."}
      </div>
    </div>
  );
}

/* -------------------------------- recent imports -------------------------------- */

export function RecentClients({
  recent,
  onPick,
  disabled,
}: {
  recent: RecentClient[];
  onPick: (r: RecentClient) => void;
  disabled?: boolean;
}) {
  if (!recent.length) return null;
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 8 }}>
        <b style={{ color: "#f5f5f7" }}>Recently imported clients</b>
        <span style={muted}>· by anyone using this app · click one to load its saved sheet (no new calls)</span>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {recent.map((r) => (
          <div
            key={r.key}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 10px 6px 6px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.14)",
              background: "#191a1e",
              maxWidth: "100%",
            }}
          >
            <button
              onClick={() => onPick(r)}
              disabled={disabled}
              title={`Load the saved import of ${r.name}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "none",
                border: "none",
                padding: 0,
                color: "#f5f5f7",
                font: "inherit",
                cursor: disabled ? "default" : "pointer",
                textAlign: "left",
                minWidth: 0,
              }}
            >
              <Logo name={r.name} domain={r.domain} size={28} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 12.5, fontWeight: 700 }}>{r.name}</span>
                <span style={{ display: "block", ...muted, fontSize: 11 }}>
                  {[
                    r.campaign?.campaignName,
                    r.sheet ? `${r.sheet.reviewed ? "reviewed" : "draft saved"} ${ago(r.sheet.savedAt)}` : `imported ${ago(r.importedAt)}`,
                    r.imports > 1 ? `${r.imports} imports` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
            {r.cmsDraft && (
              <a
                href={r.cmsDraft.editLink}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 11, color: YELLOW, whiteSpace: "nowrap" }}
                title="A CMS draft was already made from this client"
              >
                CMS draft #{r.cmsDraft.id}
              </a>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Required by the BrandIcons Community plan wherever its logos appear.
export function LogoCredit() {
  return (
    <div style={{ ...muted, marginTop: 8, textAlign: "right" }}>
      <a href="https://brandicons.dev" target="_blank" rel="noreferrer" style={{ color: "#a4a4ae" }}>
        Icons by BrandIcons
      </a>
    </div>
  );
}
