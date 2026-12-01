"use client";

// The page preview itself, inside the frame of /preview (so the phone width gets the real phone
// layout). ?src=editor reads the editor's sheet from localStorage and follows its edits;
// ?key=recent:<campaign> loads that saved sheet. ?view=locked|unlocked. Behind the app login.

import { useEffect, useState } from "react";
import { CaseStudyPage } from "@/components/preview/CaseStudyPage";
import { PREVIEW_STORAGE_KEY, readPreview } from "@/lib/previewChannel";
import { normalizeRevamp, type RevampCaseStudy } from "@/lib/revamp";

export default function PreviewFrame() {
  const [sheet, setSheet] = useState<RevampCaseStudy | null>(null);
  const [view, setView] = useState<"locked" | "unlocked">("locked");
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setView(q.get("view") === "unlocked" ? "unlocked" : "locked");
    const key = q.get("key");
    if (key) {
      fetch(`/api/recent-clients?key=${encodeURIComponent(key)}`)
        .then((r) => r.json())
        .then((j) => {
          const data = j?.entry?.sheet?.data;
          if (!data) throw new Error(`No saved sheet for ${key}.`);
          setSheet(normalizeRevamp(data));
        })
        .catch((e) => setError(e?.message || "Could not load the sheet."));
      return;
    }
    const load = () => {
      const s = readPreview();
      if (s) setSheet(normalizeRevamp(s));
      else setError("Open the preview from the editor's Preview page button.");
    };
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREVIEW_STORAGE_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!sheet) return;
    document.fonts.ready.then(() => requestAnimationFrame(() => document.body.setAttribute("data-preview-ready", "1")));
  }, [sheet]);

  if (error) return <div style={{ padding: 32, fontFamily: "system-ui", color: "#3d3a35" }}>{error}</div>;
  if (!sheet) return null;
  return <CaseStudyPage sheet={sheet} view={view} onUnlock={() => window.parent?.postMessage({ type: "csp-unlock" }, window.location.origin)} />;
}
