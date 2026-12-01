"use client";

// Print view of a saved case study sheet, for server-side PDF rendering (lib/pdf.ts opens it in
// headless Chrome). /print?key=recent:<campaign> shows that entry's saved sheet exactly as the
// editor prints it: same sheet, same footer, same print CSS. Behind the app login like every page.

import { useEffect, useState } from "react";
import RevampSheet, { C as SHEET } from "@/components/revamp/RevampSheet";
import { EditorStyles } from "@/components/editor/EditorStyles";
import { SheetFooter } from "@/components/editor/SheetFooter";
import { A4_W } from "@/components/editor/theme";
import { normalizeRevamp, type RevampCaseStudy } from "@/lib/revamp";

export default function PrintPage() {
  const [sheet, setSheet] = useState<RevampCaseStudy | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("key") || "";
    fetch(`/api/recent-clients?key=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j) => {
        const data = j?.entry?.sheet?.data;
        if (!data) throw new Error(`No saved sheet for ${key || "(no key)"}.`);
        setSheet(normalizeRevamp(data));
      })
      .catch((e) => setError(e?.message || "Could not load the sheet."));
  }, []);

  // Fonts loaded and the sheet rendered: the PDF renderer waits for this flag.
  useEffect(() => {
    if (!sheet) return;
    document.fonts.ready.then(() => requestAnimationFrame(() => document.body.setAttribute("data-print-ready", "1")));
  }, [sheet]);

  if (error) return <div data-print-error="1" style={{ padding: 40 }}>{error}</div>;
  if (!sheet) return null;
  return (
    <div className="app-root" style={{ background: "#FFFFFF" }}>
      <EditorStyles />
      <div className="app-shell" style={{ display: "flex", justifyContent: "center" }}>
        <div className="pdf-page" style={{ width: A4_W, background: SHEET.white }}>
          <RevampSheet r={sheet} up={() => {}} />
          <SheetFooter />
        </div>
      </div>
    </div>
  );
}
