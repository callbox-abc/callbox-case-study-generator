# Callbox Case Study Generator

Builds Callbox case studies in the revamp layout from live client data, a draft document, a filled
Word template, or a blank sheet. Writers edit the sheet in place, the AI drafts the empty text, and the
result goes out as a PDF or as a WordPress draft on the CMS.

- Live: https://callbox-case-study-generator.vercel.app (shared login)
- Stack: Next.js 16 (App Router) on Vercel Pro, Supabase, Gemini, CallboxOne MCP, HubSpot, WordPress REST
- Built and maintained by James Daniel Esmatao, Web Developer & Technical SEO Specialist

## What it does

### Start screen (in priority order)

1. **Start from HubSpot + CallboxOne**: opens the editor with the import panel.
2. **Start an unbranded case study**: the same import panel, for a case study that shows the campaign's
   numbers only (see "Unbranded case studies" below).
3. **Drop a document**: a `.docx` or `.pdf` draft is mapped into the layout by the AI. A filled
   **Case Study Template** is read field by field instead, with no AI involved.
4. **Start with a blank case study**.
5. **Download Case Study Template**: a Word file with every field labeled
   (`public/callbox-case-study-template.docx`).

### Unbranded case studies

No real client detail appears anywhere: not on the sheet, in the AI's input, the PDF, the CMS draft or
the saved copy. Rules in `lib/unbranded.ts` (one place for the import, editor, AI route and CMS export).

- **Shown**: appointments (total, by channel, by quarter), channel activity, event registrations, lists
  and records worked (counts), the seniority mix of who said yes, the funnel, the target market, the
  period, and Callbox's recommendations.
- **Never shown**: client name, logo, industry, HQ, company size, client since, program growth, the
  Primary contact section (role, lead source), solution lines, quote, the campaign code (stripped from
  the methodology note).
- **Import**: HubSpot is still searched and read, only to find the campaign and its start month; none
  of its facts reach the sheet. CallboxOne's patch keeps only campaign facts.
- **AI**: the sheet is stripped before it leaves the browser (and again on the server); the prompt calls
  the client "a B2B company" and never drafts the contact section.
- **Client details check**: the sheet's text is checked against the words that name the client (HubSpot
  name, website, HQ, CallboxOne client name, campaign code). A hit can only come from typed or pasted
  text. Each finding has **Remove** or **Keep**; until all are handled, **Download PDF** and **Send to CMS**
  are disabled and Ctrl+P prints a notice instead of the sheet. `hooks/useIdentityCheck.ts`.
- **Saved apart**: a client's unbranded sheet and CMS draft are kept separately from its branded ones
  (`unbrandedSheet` / `unbrandedCmsDraft` on the recent entry), so neither overwrites the other. A live
  pull clears only the saved sheet of the kind being pulled.
- The flag is `sheet.unbranded` (saved with the sheet, not an ACF field). The website template has no
  unbranded flag yet.

### Import panel

- **One search box for both sources.** If one source finds nothing, it is searched again with a term from
  the other (HubSpot company name for CallboxOne, campaign code letters for HubSpot).
- **This week's most active clients**: 5 cards built once a week (see below). A click loads the saved data
  instantly, with no live calls.
- **Recently imported clients**: every live import, shared by everyone using the app, with when it was
  pulled, whether its sheet is reviewed or a draft, and any CMS draft made from it. One entry per
  campaign (one per HubSpot company for a HubSpot-only import), whether or not HubSpot matched it.
- **"Already in recent search" prompt**: searching or importing a saved client asks first:
  **Use Cached data** (default) or **Fetch Live Data** (replaces the saved copy for everyone).

### Editor

- The sheet mirrors the live case study page. Empty sections are dashed and stay out of the PDF and the CMS.
- **Verifying truth data**: once CallboxOne numbers are on the sheet (after the initial data, HubSpot or
  a document or template, and the secondary data, CallboxOne, are plotted: a live or saved import, or a
  saved client that has them), every number in the sheet's text is checked against the data.
  **CallboxOne is the source of truth.** A sentence with a number it doesn't back (a draft's "1,622
  emails" when CallboxOne has 117,570) is listed with **Remove** (the AI then redrafts an emptied field
  from the data) or **Keep** (a number that isn't a campaign result, like "a 40-person IT team"). The
  list updates as the text changes. While the AI is still writing the empty fields, the banner reads
  **"Verifying truth data…"** with a progress bar (findings so far are already listed); once the text
  is final it reads **"Truth data verified:"**. `lib/truthCheck.ts`, `hooks/useTruthCheck.ts`.
- **AI drafting** fills only empty text fields, from the sheet's own data. It runs on its own after an
  import or a mapped document; **Fill empty fields with AI** appears when there is data and something
  is still empty (to redraft a field, clear it).
- **Mark as reviewed** records that the AI text was checked. The banner lists AI-written fields until then.
- **Save** stores the sheet in the client's shared copy. Mark as reviewed and Send to CMS also save.
  **Start over**, the browser's Back button, and switching clients ask **"Save before exit?"** when a
  pulled client has unsaved changes. Each new client starts from a clean sheet.
- **Download PDF** prints exactly what is on screen (real, selectable text) without the editor controls.
- **Send to CMS as draft** creates or updates a WordPress draft page under
  "Callbox Lead Generation Success Stories". It never publishes.
- **Preview page** opens the case study as the **revamp page on callboxinc.com** in a new tab
  (`/preview`), standalone: no WordPress, no website code. Toolbar: **Locked / Unlocked** (the gate as
  visitors see it: open sections up to the channel table, its numbers masked under a fade, the
  "Inside the full case study" list with hooks from the sheet's own data, the unlock form on the right,
  client name, city and program growth held back) and **Desktop / Phone** (the page in a frame at that
  width, so its own breakpoints apply). It follows the editor's edits live (the sheet goes through
  `localStorage`, `lib/previewChannel.ts`); the Case Study of the Week card opens it for the saved
  sheet (`/preview?key=recent:<campaign>`). The page's **Unlock** button switches to Unlocked; the form
  sends nothing. `lib/pagePreview.ts` (what each view shows), `components/preview/CaseStudyPage.tsx`
  (the look: the live sandbox's tokens, type, spacing and breakpoints, copied 2026-12-01 from
  `/case-studies/preview/it-services-provider/`). When v0 changes the site, re-copy from the sandbox.

## Where the data comes from

| Source | What it provides | Code |
|---|---|---|
| CallboxOne (Pipeline) MCP server | Campaign numbers: calls, LinkedIn, email, appointments by quarter, lists, seniority mix, funnel | `lib/callboxone.ts`, `app/api/callboxone/*` |
| HubSpot (Callbox's own portal) | Client facts: industry, HQ, size band, client since, program growth (seats, services), primary contact role, solution line | `lib/hubspot.ts`, `app/api/hubspot` |
| Gemini | Narrative drafting, document mapping, solution line | `app/api/draft-narrative`, `app/api/map-revamp`, `lib/aiModels.ts` |
| Supabase (`app_cache` table) | Weekly snapshot, recent imports, saved sheets | `lib/topClients.ts`, `lib/recentClients.ts` |
| WordPress (cms.callboxinc.com) | Draft pages with the "Case Study: Revamp" ACF fields | `app/api/cms/draft` |
| BrandIcons | Client logos in the import panel | `components/revamp/TopClients.tsx` |

Privacy by design: HubSpot deal amounts are never requested and deal names never leave the server; for
contacts only the job title and original source are requested (never names, emails or phones);
CallboxOne list names (often data vendors) never leave the server. Both integrations are read-only.

## Weekly "most active clients"

The 5 CallboxOne clients with the most sales-qualified appointments in the last 30 days, among
campaigns running 60 days to 24 months, each with its full import data. Built **once a week** by a
Vercel Schedule, **Mondays 08:00 Asia/Manila**, and stored in Supabase. Opening the panel or clicking a
card never calls CallboxOne or HubSpot.

The job (`lib/topClients.ts`) runs as a chain of steps of up to about 4 minutes each, saving progress
between steps:

1. **rank**: one `list_team_leaders` call for the candidates, then `get_hubspot_report` per client
   (same appointment count as `get_report_stats` at ~1.5KB instead of ~800KB).
2. **select**: the top 5 that match a HubSpot company with deals (this drops internal campaigns).
   Lookups run 2 at a time; HubSpot 429s are retried. **No guessing**: a campaign is linked to a
   HubSpot company only when that is certain: the only company with deals, or, among several, the
   only one named exactly like the client. A client's offices can be separate HubSpot records with
   the same name (Company 1 Brazil and Company 1 Korea); then none is linked, the card says "Several
   HubSpot matches: none linked", and its client facts are left for the team (search the client to
   pick the record, or fill them in). One card per HubSpot company; a campaign with no linked
   company is its own card. `chooseCompany` and `pickKey` in `lib/topClients.ts`.
3. **import**: each pick's full HubSpot profile (when linked) and CallboxOne quarters, lists and funnel.
4. **publish**: the snapshot replaces last week's.

That week's job row is the lock, so a second start in the same week does nothing. While it runs, the
panel shows a progress bar and refreshes itself every 15s (reading Supabase only). If a run fails, last
week's list stays up and the panel shows the last error.

### Case Study of the Week

When the snapshot is published, one of the 5 becomes the **Case Study of the Week**
(`lib/caseStudyOfWeek.ts`):

1. **Eligible**: never featured before (never repeats: matched by CallboxOne client, campaign or
   HubSpot company) and no CMS draft yet.
2. **Buyer demand** (`lib/industryDemand.ts`, `formDemand` in `lib/hubspot.ts`): HubSpot contacts
   whose latest form submission falls in the 2 weeks before the snapshot's Monday
   (`recent_conversion_date`), minus customer-success meeting links (existing clients). Each person
   counts once, with their company's industry, else their own contact field ("Other" counts as none).
   Related industries count as one family (e.g. Technology = Computer Software, IT and Services,
   Internet, Cybersecurity, Telecommunications...; also Financial Services, Healthcare, Education,
   Manufacturing, Marketing, Logistics).
3. **Pick**: the eligible client in the most common family; within it, a client in the family's most
   common exact industry first, then by activity. No eligible client there: the next family, and so
   on. No match at all, or HubSpot unreadable: the most active eligible client, as before.

The card says why ("Buyers' top industry in website forms since Nov 16: Technology (mostly Computer
Software), 50 of 145 submissions. This client: ..."). A week's pick never changes once made. It is
shown as a spotlight card above the others.

It is then **auto-drafted** (`lib/autoDraft.ts`), one step per function run, state in Supabase:

1. **sheet**: the saved import becomes a sheet (`lib/sheetFromImport.ts`, the same code as the import
   panel), the AI drafts every empty field including the SEO fields (`lib/draftNarrative.ts`, same
   guardrails as the editor), sentences with numbers CallboxOne doesn't back are removed
   (`lib/truthCheck.ts`), and the sheet is saved as the client's **unreviewed** sheet.
2. **image**: 1600x900 WebP in the look of the `callbox-featured-image` skill (its logo and fonts are
   in `assets/featured-image/`), built as HTML and rendered by the same headless Chrome as the PDF
   (`lib/featuredImage.ts`), uploaded to the **Media Library**.
   - Left: logo top-left, then a vertically centred CASE STUDY label and a **short version of the case
     study title** (Archivo 800, wdth 86) with its outcome phrase in yellow, at most three lines (the
     browser shrinks the type from 90px until it fits the column). The short title is written by Gemini
     Flash and must pass `titleIssue`: at most 10 words, never the client's name, no number the headline
     doesn't have, the headline's verb and client-type noun kept. Otherwise the full headline is used.
   - Right: the skill's results ("dashboard") layout from the campaign's own numbers: a glass chart card
     with one bar per quarter (up to 6; the peak full quarter in gold, the running quarter dashed and
     labelled as its quarter), a trend line through the full quarters only (it never drops into the running one), a gold badge with the appointment total, and an outline
     badge with the top channel and its appointments (or the market and length with one channel). The
     chart card has no blur effects: on Vercel's software-rendered Chrome they came out as bands. No AI art: every number is
     from CallboxOne, and every week looks like the same set.
   - Image files get a unique name per upload (`-featured-<code>.webp`): WordPress reuses a deleted
     file's name, and the CMS cache kept serving the deleted image at that URL.
3. **cms**: the WordPress draft page with its ACF fields, Yoast SEO fields, a short URL slug and featured image
   (`lib/wordpress.ts`). Never published.
4. **pdf**: headless Chrome prints `/print?key=...` (the same sheet and print CSS as Download PDF,
   `lib/pdf.ts`), uploads `CS_<Headline>.pdf` to the Media Library (no FTP) and fills the page's
   **General asset field** (`general.cbAsset` in GraphQL, the field the live Download button reads). A
   text or URL field gets the file's URL, a File field the attachment. The REST field name defaults to
   `cb_asset` (`WP_PDF_ACF_FIELD` overrides it); if the page doesn't take it, the card lists the
   page's asset-like ACF keys.
5. **email**: once the draft is done, the team gets one email (`lib/notifyEmail.ts`): the title, the
   dek as a short description, the featured image and a **Review in WordPress** button (the page's
   wp-admin edit link). **WordPress sends it**: the mu-plugin (1.1.0) adds
   `POST /wp-json/callbox/v1/notify`, which uses the CMS's own mailer (`wp_mail`) with the same
   Application Password as Send to CMS, so there is no email service or DNS to set up. It only sends
   to @callboxinc.com addresses, at most 20 an hour. (Resend is still supported with
   `NOTIFY_EMAIL_VIA=resend`, but needs DNS records in Cloudflare.) Sent once per week (`emailedAt`);
   a run again or a remade image doesn't resend it. **Send email** on the card sends it now (again).
   Without `NOTIFY_EMAIL_TO` nothing is sent and the card says so; a failed email never fails the
   draft.

**No guessing**: fields no data backs (client quote, missing client facts, the primary contact without a
HubSpot role, anything the checks removed) stay empty and are listed on the card under "Left empty for
the team". A failed image or PDF is noted and the rest still runs; Retry continues from the step that
failed. "Draft it now" on the card runs the same steps by hand (e.g. for a week picked before this existed).
A reviewed sheet keeps every reviewed field; the AI only fills its empty SEO fields (then it needs a
review again). "Fill SEO and PDF" on a finished draft that is missing either runs the steps again on
the same WordPress draft, keeping its image: the page's fields are sent again from the sheet (edits
made only in wp-admin are overwritten) and a new PDF replaces the old one.
On Vercel the PDF routes ship Chromium's `bin` files (`outputFileTracingIncludes` in `next.config.js`);
without them Chrome can't start ("…/@sparticuz/chromium/bin does not exist").
A WordPress draft deleted in wp-admin (gone, or in the Trash) is never brought back: the next send
(Run again, Fill SEO and PDF, the weekly run, or Send to CMS in the editor) creates a new draft and
updates its link everywhere. A featured image deleted from the Media Library is made again.
"Remake image" on a finished draft makes a new featured image and sets it on the same WordPress draft
(only the image changes there, so edits made in wp-admin are kept); the old image is deleted from the
Media Library.
Media Library files are public at their URL even while the page is a draft (accepted for the Case Study
of the Week).

**WordPress setup (once, on cms.callboxinc.com):**

- Install `wordpress/callbox-case-study-rest-meta.php` as a must-use plugin (`wp-content/mu-plugins/`).
  It lets the REST API write the three Yoast fields on pages. Without it the draft is still created and
  the card says the SEO fields were not stored. Version 1.1.0 also adds the email endpoint that sends the
  "draft is ready" email; re-upload the file over the old one when it changes.
- The **General** field group holds the PDF link field (**Asset URL**, `cb_asset`, URL type). For the
  REST API to write it, the group needs **Settings > Show in REST API** on (ACF's default is off), and
  its location rules must include pages using the revamp template.
- The `MAIN_CLIENT_USERNAME` user needs `upload_files` (Editor or Administrator) for Media Library uploads.

### Schedules (`vercel.json`)

| Schedule | When (Asia/Manila) | Route |
|---|---|---|
| `top-clients-weekly` | Mondays 08:00 | `/api/cron/top-clients` (starts the week's job) |
| `top-clients-resume` | Mondays every 10 min, 08:00 to 10:59 | `/api/cron/top-clients/resume` (continues a stalled job or auto-draft, never starts one) |
| `supabase-keepalive` | Daily 12:00 | `/api/cron/keepalive` (one read, so the free Supabase project never pauses) |

All three are GET (Schedules default to POST). The routes accept only `Authorization: Bearer <CRON_SECRET>`,
which Vercel sends; `proxy.ts` lets `/api/cron/*` past the shared login only with that token. Run one by
hand from the project's **Schedules** tab (**Run Schedule**). Do not add a `crons` key back next to
`schedules`: every run would fire twice.

## AI drafting

- **Models**: `gemini-3.1-pro-preview` drafts the narrative (default temperature, up to 180s); if it fails,
  times out or returns no usable JSON, `gemini-2.5-flash` takes over (temperature 0.4, 90s). The review
  banner names the model used. Override with `GEMINI_DRAFT_MODEL`. Document mapping and the solution
  line use `gemini-2.5-flash`.
- **Guardrails in code** (`lib/narrative.ts`), not only in the prompt:
  - only empty fields are filled; writer text is never replaced;
  - a sentence with a number that isn't in the sheet's data (or derived from two of its numbers) is
    dropped, as are money claims and forecasts; the banner lists what was removed and why. Only the
    data counts: a number that is only in the sheet's existing text is not allowed, so the AI can't
    repeat a stale figure the truth check would flag;
  - the headline is Title Case and never names the client (a distinctive word of the name, or the
    whole name; a type word such as "Software" in "Acme Software", or a word of the client's
    industry, may still describe the client); a headline that credits the whole
    appointment total to one channel, or runs over 110 characters, is rejected (a backup headline is tried);
  - generic section headings lose to a specific backup heading;
  - "appointments held" becomes "appointments" (only "first appointment transpired" counts meetings held);
  - em dashes are removed.
- **URL slug**: drafted with the SEO fields (`seo.slug`, editable in the SEO panel) and cleaned by
  `cleanSlug`: lowercase, no small words or numbers, at most 6 words and 60 characters. Empty, it is
  made from the headline the same way, so WordPress never builds one from the full title.
- **House style for headlines**: client by type (e.g. "US-Based Cybersecurity Provider"), 9 to 14 words
  and at most 95 characters (it is the page title), at most one number, e.g. *IT Provider Builds Qualified Pipeline Across US Spanish-Speaking Markets With
  Multilingual Outreach*.

## Project structure

```
app/page.tsx                       Picks the screen (start, mapping, editor) and wires the parts below
hooks/useCaseStudyEditor.ts        Editor state and the actions across concerns (start, load, switch, leave)
hooks/useAiDraft.ts                AI drafting of empty fields and the review banner state
hooks/useTruthCheck.ts             "Verifying truth data" state: findings, Keep, Remove
lib/truthCheck.ts                  Finds and removes sentences whose numbers CallboxOne doesn't back
hooks/useSheetSave.ts              Saving a pulled client's sheet, unsaved changes, the save prompt
hooks/useCmsDraft.ts               Send to CMS as draft
hooks/useLeaveGuard.ts             Back button and tab close with unsaved changes
hooks/usePrintTitle.ts             Tab title and the PDF file name (CS_Case-Study-Name)
hooks/useMappingExample.ts         Few-shot example saved from a mapped document
components/editor/                 Start screen, toolbar, banners, save prompt, sheet footer, print CSS
lib/printPage.ts                   Sizes the PDF page to the content before printing
app/api/callboxone/{search,import} CallboxOne search and step-by-step import (one request per quarter)
app/api/hubspot                    HubSpot client search and client profile
app/api/draft-narrative            AI drafting of empty fields (model chain + guardrails)
app/api/map-revamp                 AI mapping of an uploaded draft into the layout
app/api/cms/draft                  WordPress draft create/update (never publishes)
app/api/top-clients                Weekly snapshot (read-only)
app/api/recent-clients             Recent imports, saved sheets, CMS draft links
app/api/cron/*                     Weekly job, resume, Supabase keep-alive (CRON_SECRET only)
app/api/save-example               Records corrected mappings (Supabase mapping_examples, anon key)
app/api/map                        Legacy mapper (old layout); the only reader of those examples
components/revamp/RevampSheet.tsx  The editable sheet (revamp layout)
components/revamp/DataImport.tsx   Import panel: search, imports, cached-client prompt
components/revamp/TopClients.tsx   Weekly cards, recent imports, logos
lib/revamp.ts                      Sheet type, normalizing, ACF payload, fact merging
lib/narrative.ts                   Drafting input, guardrails, merge rules
lib/aiModels.ts                    Drafting model chain and fallback
lib/callboxone.ts / lib/hubspot.ts Server-only clients (allow-listed tools and paths)
lib/topClients.ts                  Weekly job (steps, lock, snapshot)
lib/caseStudyOfWeek.ts             Case Study of the Week pick rules, fields left for the team
lib/autoDraft.ts                   Auto-draft of the week's pick (sheet, image, WordPress page, PDF)
lib/sheetFromImport.ts             Imported data onto a sheet (import panel and auto-draft)
lib/draftNarrative.ts              AI drafting prompt and model calls (editor and auto-draft)
lib/wordpress.ts                   WordPress draft pages and Media Library uploads
lib/featuredImage.ts / lib/pdf.ts  Featured image (Gemini + frame) and server-side PDF (headless Chrome)
app/print                          Print view of a saved sheet, for the server-side PDF
wordpress/                         mu-plugin for the CMS: Yoast SEO fields over REST, "draft is ready" email endpoint
lib/recentClients.ts               Shared recent imports and saved sheets
lib/templateSchema.ts              Word template fields (drives the .docx and its reader)
lib/templateParse.ts               Reads a filled template word for word (no AI)
lib/extract.ts                     .docx (mammoth) and .pdf (pdf.js from cdnjs) text extraction
tests/                             Unit tests for the pure functions (npm test)
e2e/                               End-to-end test of the editor in headless Chrome (npm run e2e)
scripts/build-template.mjs         Builds public/callbox-case-study-template.docx
supabase/app_cache.sql             Table for the snapshot, recent imports and saved sheets
proxy.ts                           Shared login (Basic Auth) for every page and API route
```

## Environment variables

Set them in Vercel (Project, Settings, Environment Variables) and in `.env.local` for local work.
Never commit real values; `.env.example` lists them all.

| Variable | Needed for |
|---|---|
| `DRAFT_USER`, `DRAFT_PS` | Shared login for every page and API route (nothing is served without them) |
| `GEMINI_API_KEY` | AI drafting, mapping, solution line |
| `GEMINI_DRAFT_MODEL` | Optional: drafting model override |
| `CALLBOXONE_MCP_URL`, `CALLBOXONE_TOKEN` | CallboxOne search and import |
| `HUBSPOT_TOKEN` | HubSpot Service Key: `crm.objects.deals.read`, `crm.objects.companies.read`, `crm.objects.contacts.read` |
| `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`), `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) | Snapshot, recent imports, saved sheets (set by the Vercel Marketplace Supabase integration) |
| `SUPABASE_ANON_KEY` | Corrected-mapping examples (`mapping_examples`), best effort |
| `CRON_SECRET` | Weekly job and keep-alive (any long random string) |
| `MAINSITE_URL`, `MAIN_CLIENT_USERNAME`, `MAIN_CLIENT_PASSWORD` | Send to CMS (WordPress Application Password) |
| `WP_REVAMP_TEMPLATE`, `WP_CASE_STUDY_PARENT_ID` | Optional CMS overrides (template file, parent page id) |
| `WP_PDF_ACF_FIELD` | Optional: REST name of the General asset field for the PDF (default `cb_asset`) |
| `NOTIFY_EMAIL_TO` | "Draft is ready" email recipients, comma-separated (@callboxinc.com only). Sent by WordPress (mu-plugin 1.1.0) |
| `NOTIFY_EMAIL_VIA`, `RESEND_API_KEY`, `NOTIFY_EMAIL_FROM` | Optional: `NOTIFY_EMAIL_VIA=resend` sends through Resend instead, with its API key and a sender on a domain verified in Resend (needs DNS records) |
| `CHROME_PATH` | Local only: Chrome for the server-side PDF if it isn't found (Vercel uses `@sparticuz/chromium`) |
| `NEXT_PUBLIC_BRANDICONS_KEY` | Logos. Public by design: each key works only on its registered domain (one for production, one for `localhost`) |

## Setup

### Local

```bash
npm install
cp .env.example .env.local   # fill in the values you need
npm run dev                  # http://localhost:3000, log in with DRAFT_USER / DRAFT_PS
```

`next dev` (Next 16) writes `AGENTS.md` and `CLAUDE.md` into the project; delete them rather than commit them.

### Supabase (once)

Run `supabase/app_cache.sql` in the Supabase SQL Editor (paste the file's contents). The table has row level
security on and **no policies**: only the server reaches it, with the service role key. The free plan
pauses inactive projects; the daily keep-alive schedule prevents that.

### Deploy

Push to `main`; Vercel builds and deploys. Schedules come from `vercel.json`. After the first deploy, run
`top-clients-weekly` once from the **Schedules** tab to build the first snapshot (about 10 to 20 minutes).

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Production build |
| `npm run lint` | Type check (`tsc --noEmit`) |
| `npm test` | Unit tests (Vitest), about 1 second; `npm run test:watch` reruns them on save |
| `npm run e2e` | End-to-end test of the editor in headless Chrome: builds, runs, checks, compares with the snapshot |
| `npm run e2e:update` | Same, then saves the run as the new snapshot (only when every check passes) |
| `npm run template` | Rebuild `public/callbox-case-study-template.docx` after changing `lib/templateSchema.ts` |

## Tests

`tests/` covers the pure functions behind the app's accuracy: no network, no Supabase, no AI, no env vars.
Run `npm test` before merging anything that touches `lib/`.

| File | Guards |
|---|---|
| `numberGuard.test.ts` | Drafted sentences only keep numbers from the data; derived % and ratios need both source numbers in the sentence; a data count never passes as a %; money and forecasts dropped |
| `narrative.test.ts` | Writer text is never replaced (also during drafting); headline never names the client or credits the total to one channel; no contact section without a role; recommendation counts; house style |
| `clientMatch.test.ts` | A saved sheet naming another client is refused (the Logitech over Derevo bug); one entry per campaign |
| `recentMerge.test.ts` | Merging old entries keeps the HubSpot-matched details, the right sheet and the newest CMS draft |
| `dates.test.ts` | Start month from campaign codes (2-digit sequence, region suffix), quarter windows, weekly cycle and its 30-minute grace |
| `hubspot.test.ts` | Seats and services from deal names, grounded solution line, job titles, countries, seniority groups |
| `revamp.test.ts` | Model output cleaning, ACF payload (0 vs null, no drafter-only data), fact limits, section numbering |
| `templateParse.test.ts` | The Word template is read word for word; the shipped `.docx` is recognized and reads as empty |

`tests/fixtures.ts` holds a Netrix-shaped sheet with the numbers the tests reason about.

### End-to-end test (`npm run e2e`)

Drives the real editor in headless Chrome: builds the app, starts it with a throwaway login, and
mocks every `/api/*` answer in the browser, so Supabase, HubSpot, CallboxOne, Gemini and WordPress
are never called. About 15 seconds plus the build. Needs Node 22+ and Chrome, Chromium or Edge
(set `CHROME_PATH` if it isn't found). Run it before merging anything that touches `app/page.tsx`,
`hooks/` or `components/editor/`.

It walks 37 steps: the Word template, a mapped document and its PDF, a saved client with the AI
draft, Save, Mark as reviewed, the Start over / Back / tab-close guards, switching clients, sending
to the CMS and updating the draft, the PDF file name, a blank sheet, a second client after a CMS
send, verifying truth data (a stale number flagged and removed, then redrafted from the data; a
non-campaign number kept), and a weekly card whose HubSpot match was ambiguous (no facts filled,
the reason shown). It fails on either of two things:

- **Checks** (43, in `e2e/editor-flows.mjs`): named rules, for example "Beta never overwrites
  Acme's draft" or "truth check flags the draft's number CallboxOne doesn't have". These include
  the four bugs this test found (CMS draft id carried into the next case study, Back swallowed after
  Start over, stale notice, tab title not reset).
- **Snapshot** (`e2e/editor-flows.snapshot.json`): what each step showed (screen, tab title,
  toolbar, banners, dialog, fields) and every request the page sent. Any difference is printed per
  step. When a change is intended (new button, reworded banner), run `npm run e2e:update` and
  review the snapshot diff in the PR.

`node e2e/run.mjs --no-build` reuses the last build while iterating. `E2E_CPU_SLOWDOWN=4 npm run e2e`
runs Chrome four times slower, like a CI machine, to catch timing races before CI does.
`E2E_SCREENSHOTS=1` also saves a screenshot of every step to `e2e/.out/screens/`, for reviewing UI
changes. Logs and the last recording go to `e2e/.out/` (git-ignored).

### CI (GitHub Actions)

`.github/workflows/ci.yml` runs on every pull request and on `main` after a merge, as two parallel
jobs on Ubuntu with Node 24:

| Job | Runs | Time |
|---|---|---|
| Type check and unit tests | `npm ci`, `npm run lint`, `npm test` | about 1 minute |
| Editor end-to-end (headless Chrome) | `npm ci`, `npm run e2e` (builds the app, then the 37 steps) | about 2 to 3 minutes |

No secrets are needed: the e2e test mocks every API call. When the e2e job fails, its logs, a
screenshot of every step and the last recording are attached to the run as the `e2e-output`
artifact (kept 7 days); compare
`last-run.json` with `e2e/editor-flows.snapshot.json`, or read the failed checks in the job log.
A newer push to the same PR cancels the run in progress.

To block merging until both pass: repository Settings, Branches (or Rules), add a rule for `main`
that requires the status checks **Type check and unit tests** and **Editor end-to-end (headless
Chrome)**.

## Troubleshooting

| Symptom | Where to look |
|---|---|
| Weekly cards missing or stale | The import panel shows the job's last error; the **Schedules** tab has run history. The resume schedule continues a stalled job on Monday mornings. |
| "Supabase is not configured" / snapshot errors | Supabase project paused or env vars missing; restore the project, check `SUPABASE_SERVICE_ROLE_KEY`. |
| A card has initials instead of a logo | No HubSpot domain for that client, or BrandIcons has no logo for it. |
| AI banner says the fallback wrote the text | Gemini 3.1 Pro Preview failed or timed out; the reason is in the API response (`fallbackReason`). |
| Save button says "Save failed, retry" | Supabase unreachable; the sheet stays on screen, try again. |
| CMS draft not under the success stories page | The parent page wasn't found by title or slug; set `WP_CASE_STUDY_PARENT_ID`. |

## Known constraints

- **One shared login**: the app knows when something was saved, not who saved it. Two people editing the
  same client at once: the last save wins.
- **Vercel Schedules is in beta**; runs are not retried on error (the resume schedule covers the weekly job).
- **Gemini 3.1 Pro Preview is a preview model**; the Flash fallback keeps drafting working if it changes.
- **PDF parsing** loads pdf.js from cdnjs at runtime instead of bundling it (pdfjs-dist 4.x ships ES modules
  only, which breaks the production bundle).
- **AI output is a draft**: review it before downloading or sending to the CMS; the code guards catch
  unsupported numbers and known style problems, not every inaccuracy.
