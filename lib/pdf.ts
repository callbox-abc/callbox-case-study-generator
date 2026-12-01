// Server-side PDF of a saved case study sheet: headless Chrome opens /print?key=... (app/print),
// switches to print media and prints one page sized to the sheet, like the editor's Download PDF
// (lib/printPage.ts measures the same way). On Vercel, Chrome comes from @sparticuz/chromium;
// locally, from CHROME_PATH or the usual install paths.

import { existsSync } from "node:fs";

function localChrome(): string {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const env = process.env;
  const candidates =
    process.platform === "win32"
      ? [
          `${env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
          `${env["PROGRAMFILES(X86)"]}\\Google\\Chrome\\Application\\chrome.exe`,
          `${env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
        ]
      : process.platform === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
        : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("Chrome not found for the PDF. Set CHROME_PATH.");
  return found;
}

const PX_PER_IN = 96;

// Headless Chrome: @sparticuz/chromium on Vercel, the local install elsewhere. Shared with the
// featured image (lib/featuredImage.ts), which is also rendered by Chrome.
export async function launchChrome(viewport = { width: 1200, height: 900 }) {
  const puppeteer = (await import("puppeteer-core")).default;
  const chromium = process.env.VERCEL ? (await import("@sparticuz/chromium")).default : null;
  return puppeteer.launch({
    executablePath: chromium ? await chromium.executablePath() : localChrome(),
    args: chromium ? chromium.args : ["--no-first-run", "--no-default-browser-check"],
    headless: true,
    defaultViewport: viewport,
  });
}

// `origin`: where this app is served (the print page is behind the same login).
export async function renderSheetPdf(origin: string, key: string): Promise<Buffer> {
  const user = process.env.DRAFT_USER;
  const pass = process.env.DRAFT_PS;
  if (!user || !pass) throw new Error("DRAFT_USER and DRAFT_PS are needed to open the print page.");

  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    await page.authenticate({ username: user, password: pass });
    // Preview deployments behind Vercel Deployment Protection let automation in with this secret.
    if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) {
      await page.setExtraHTTPHeaders({ "x-vercel-protection-bypass": process.env.VERCEL_AUTOMATION_BYPASS_SECRET });
    }
    await page.goto(`${origin}/print?key=${encodeURIComponent(key)}`, { waitUntil: "networkidle0", timeout: 60_000 });
    await page.waitForSelector("[data-print-ready], [data-print-error]", { timeout: 30_000 });
    const failed = await page.$eval("body", (b) => (b.querySelector("[data-print-error]") as HTMLElement | null)?.innerText ?? "");
    if (failed) throw new Error(failed);

    await page.emulateMediaType("print");
    const box = await page.$eval(".pdf-page", (el) => {
      const r = el.getBoundingClientRect();
      return { w: Math.ceil(r.width), h: Math.ceil(r.height) };
    });
    const pdf = await page.pdf({
      width: `${(box.w / PX_PER_IN).toFixed(3)}in`,
      // +0.02in only covers sub-pixel rounding (same as the editor's print).
      height: `${(box.h / PX_PER_IN + 0.02).toFixed(3)}in`,
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close().catch(() => {});
  }
}
