// Email to the team when the Case Study of the Week draft is ready in WordPress (James,
// 2026-12-01): the title, a short description and the link to edit it in the CMS. Sent once per
// week through Resend (https://resend.com, REST API, no package).
//
// Vercel variables:
//   RESEND_API_KEY     the Resend API key (re_...)
//   NOTIFY_EMAIL_TO    recipients, comma-separated
//   NOTIFY_EMAIL_FROM  sender, e.g. "Callbox Case Studies <case-studies@mail.callboxinc.com>" on a
//                      domain verified in Resend. Default: Resend's test sender, which only
//                      delivers to the Resend account owner's own address.
// Without the key or the recipients nothing is sent, and the card says so.

const INK = "#0E0E0E";
const PAPER = "#F4F2EC";
const YELLOW = "#FFCA09";
const MUTED = "#6B6B66";
const LINE = "#E6E3DA";
const SANS = "Archivo, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const MONO = "'IBM Plex Mono', SFMono-Regular, Menlo, Consolas, monospace";

export type DraftEmail = {
  title: string;
  description: string;
  editUrl: string;
  imageUrl?: string | null;
  cycle: string; // the week's Monday, YYYY-MM-DD
  leftEmpty?: number;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// "2026-12-07" -> "Dec 7, 2026"
export function weekLabel(cycle: string): string {
  const d = new Date(`${cycle}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return cycle;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function notifyRecipients(): string[] {
  return (process.env.NOTIFY_EMAIL_TO || "")
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
}

export function buildDraftEmail(d: DraftEmail): { subject: string; html: string; text: string } {
  const week = weekLabel(d.cycle);
  const title = d.title.trim() || "Untitled case study";
  const subject = `Case Study of the Week is ready for review: ${title}`;
  const empty = d.leftEmpty
    ? `${d.leftEmpty} field${d.leftEmpty === 1 ? " was" : "s were"} left empty because no data backs them. They're listed on the page's card in the generator.`
    : "";
  const text = [
    `CASE STUDY OF THE WEEK · ${week}`,
    "",
    title,
    "",
    d.description.trim(),
    "",
    `Review and publish in WordPress: ${d.editUrl}`,
    empty ? `\n${empty}` : "",
    "",
    "Drafted automatically on Monday by the Case Study Generator. It stays a draft until someone publishes it.",
  ]
    .filter((x, i, a) => !(x === "" && a[i - 1] === ""))
    .join("\n");

  const image = d.imageUrl
    ? `<tr><td style="padding:0;"><a href="${esc(d.editUrl)}" style="text-decoration:none;"><img src="${esc(d.imageUrl)}" width="560" alt="${esc(title)}" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:10px 10px 0 0;"></a></td></tr>`
    : "";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(d.description.trim().slice(0, 140))}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:${PAPER};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="560" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;">
    <tr><td style="padding:0 4px 14px;font-family:${MONO};font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:${MUTED};">Callbox &middot; Case Study Generator</td></tr>
    <tr><td style="background:#FFFFFF;border:1px solid ${LINE};border-radius:12px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${image}
        <tr><td style="padding:28px 32px 8px;">
          <span style="display:inline-block;font-family:${MONO};font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:${INK};background:${YELLOW};border-radius:999px;padding:5px 12px;">Case Study of the Week</span>
          <span style="font-family:${MONO};font-size:11px;letter-spacing:1px;color:${MUTED};padding-left:8px;">${esc(week)}</span>
        </td></tr>
        <tr><td style="padding:12px 32px 0;font-family:${SANS};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.4px;color:${INK};">${esc(title)}</td></tr>
        ${d.description.trim() ? `<tr><td style="padding:12px 32px 0;font-family:${SANS};font-size:15px;line-height:1.6;color:#3A3A36;">${esc(d.description.trim())}</td></tr>` : ""}
        <tr><td style="padding:28px 32px 8px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
            <td style="background:${INK};border-radius:8px;">
              <a href="${esc(d.editUrl)}" style="display:inline-block;padding:13px 24px;font-family:${SANS};font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">Review in WordPress <span style="color:${YELLOW};">&rarr;</span></a>
            </td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:4px 32px 28px;font-family:${SANS};font-size:12px;line-height:1.5;color:${MUTED};">
          It's a draft: nothing is live until someone publishes it.${empty ? `<br>${esc(empty)}` : ""}
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:16px 4px 0;font-family:${SANS};font-size:11px;line-height:1.5;color:${MUTED};">Drafted automatically on Monday by the Case Study Generator.</td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
  return { subject, html, text };
}

// Sends the draft email. Resolves to the recipients it went to; throws with a readable reason.
// Sent once per week: the auto-draft records when (emailedAt).
export async function sendDraftEmail(d: DraftEmail): Promise<string[]> {
  const key = process.env.RESEND_API_KEY;
  const to = notifyRecipients();
  if (!key) throw new Error("RESEND_API_KEY is not set in Vercel.");
  if (!to.length) throw new Error("NOTIFY_EMAIL_TO is not set in Vercel.");
  const { subject, html, text } = buildDraftEmail(d);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json"},
    body: JSON.stringify({ from: process.env.NOTIFY_EMAIL_FROM || "Callbox Case Studies <onboarding@resend.dev>", to, subject, html, text }),
  });
  if (!res.ok) {
    const j: any = await res.json().catch(() => ({}));
    throw new Error(`Resend ${res.status}: ${String(j?.message || res.statusText).slice(0, 200)}`);
  }
  return to;
}
