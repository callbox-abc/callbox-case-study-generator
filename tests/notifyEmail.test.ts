// The "Case Study of the Week is ready" email (lib/notifyEmail.ts): sent by WordPress (default) or
// Resend. Made-up content, mocked fetch.

import { afterEach, describe, expect, it, vi } from "vitest";
import { buildDraftEmail, notifyRecipients, sendDraftEmail, weekLabel } from "@/lib/notifyEmail";

const draft = {
  title: "Telecom Provider Generates 355 Qualified Appointments in the US",
  description: "Voice and LinkedIn outreach reached US enterprise buyers <fast> & steady.",
  editUrl: "https://cms.example.com/wp-admin/post.php?post=101&action=edit",
  imageUrl: "https://cms.example.com/wp-content/uploads/featured.webp",
  cycle: "2026-12-07",
  leftEmpty: 3,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("draft email", () => {
  it("has the title, the description, the edit link and the week, with text escaped", () => {
    const { subject, html, text } = buildDraftEmail(draft);
    expect(subject).toBe("Case Study of the Week is ready for review: Telecom Provider Generates 355 Qualified Appointments in the US");
    expect(html).toContain(draft.title);
    expect(html).toContain("&lt;fast&gt; &amp; steady");
    expect(html).not.toContain("<fast>");
    expect(html).toContain('href="https://cms.example.com/wp-admin/post.php?post=101&amp;action=edit"');
    expect(html).toContain(draft.imageUrl);
    expect(html).toContain("Dec 7, 2026");
    expect(html).toContain("3 fields were left empty");
    expect(text).toContain(`Review and publish in WordPress: ${draft.editUrl}`);
    expect(html).not.toMatch(/—/);
    expect(text).not.toMatch(/—/);
  });

  it("works without an image or empty fields", () => {
    const { html } = buildDraftEmail({ ...draft, imageUrl: null, leftEmpty: 0 });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("left empty");
  });

  it("reads the recipients from a comma-separated list, skipping bad entries", () => {
    vi.stubEnv("NOTIFY_EMAIL_TO", " a@example.com, b@example.com ;not-an-email,, c@example.com");
    expect(notifyRecipients()).toEqual(["a@example.com", "b@example.com", "c@example.com"]);
    expect(weekLabel("bad")).toBe("bad");
  });
});

describe("sending through WordPress (the default)", () => {
  const cms = () => {
    vi.stubEnv("MAINSITE_URL", "https://cms.example.com/");
    vi.stubEnv("MAIN_CLIENT_USERNAME", "bot");
    vi.stubEnv("MAIN_CLIENT_PASSWORD", "app pass");
    vi.stubEnv("NOTIFY_EMAIL_VIA", "");
    vi.stubEnv("NOTIFY_EMAIL_TO", "a@callboxinc.com,b@callboxinc.com");
  };

  it("posts the email to the mu-plugin's endpoint with the CMS login", async () => {
    cms();
    const calls: { url: string; init: any }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ sent: true, to: ["a@callboxinc.com", "b@callboxinc.com"] }), { status: 200 });
    });
    expect(await sendDraftEmail(draft)).toEqual(["a@callboxinc.com", "b@callboxinc.com"]);
    expect(calls[0].url).toBe("https://cms.example.com/wp-json/callbox/v1/notify");
    expect(calls[0].init.headers.Authorization).toBe("Basic " + Buffer.from("bot:app pass").toString("base64"));
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ to: ["a@callboxinc.com", "b@callboxinc.com"], from_name: "Callbox Case Studies" });
    expect(body.subject).toContain(draft.title);
    expect(body.html).toContain("Review in WordPress");
    expect(body.text).toContain(draft.editUrl);
  });

  it("says to upload the mu-plugin when the endpoint is missing, and passes on WordPress errors", async () => {
    cms();
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ code: "rest_no_route", message: "No route" }), { status: 404 }));
    await expect(sendDraftEmail(draft)).rejects.toThrow("upload the updated mu-plugin");
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ code: "callbox_notify_failed", message: "Could not instantiate mail function." }), { status: 502 }));
    await expect(sendDraftEmail(draft)).rejects.toThrow("WordPress 502: Could not instantiate mail function.");
    vi.stubEnv("MAINSITE_URL", "");
    await expect(sendDraftEmail(draft)).rejects.toThrow("WordPress is not configured");
  });
});

describe("sending through Resend (NOTIFY_EMAIL_VIA=resend)", () => {
  it("posts to Resend with the key, recipients, sender, subject, html and text", async () => {
    vi.stubEnv("NOTIFY_EMAIL_VIA", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("NOTIFY_EMAIL_TO", "a@example.com,b@example.com");
    vi.stubEnv("NOTIFY_EMAIL_FROM", "Case Studies <cs@mail.example.com>");
    const calls: { url: string; init: any }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    });
    expect(await sendDraftEmail(draft)).toEqual(["a@example.com", "b@example.com"]);
    expect(calls[0].url).toBe("https://api.resend.com/emails");
    expect(calls[0].init.headers.Authorization).toBe("Bearer re_test");
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({ from: "Case Studies <cs@mail.example.com>", to: ["a@example.com", "b@example.com"] });
    expect(body.subject).toContain(draft.title);
    expect(body.html).toContain("Review in WordPress");
    expect(body.text).toContain(draft.editUrl);
  });

  it("says what's missing instead of sending, and reports Resend's error", async () => {
    vi.stubEnv("NOTIFY_EMAIL_VIA", "Resend");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NOTIFY_EMAIL_TO", "a@example.com");
    await expect(sendDraftEmail(draft)).rejects.toThrow("RESEND_API_KEY");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("NOTIFY_EMAIL_TO", "");
    await expect(sendDraftEmail(draft)).rejects.toThrow("NOTIFY_EMAIL_TO");
    vi.stubEnv("NOTIFY_EMAIL_TO", "a@example.com");
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ message: "The domain is not verified." }), { status: 403 }));
    await expect(sendDraftEmail(draft)).rejects.toThrow("Resend 403: The domain is not verified.");
  });
});
