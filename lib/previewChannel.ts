// How the editor hands its sheet to the page preview tab (app/preview): the sheet is written to
// localStorage under one key, and the preview listens for changes ("storage" events fire in other
// tabs of the same origin), so edits show in the open preview without saving anything. Browser only.

import type { RevampCaseStudy } from "@/lib/revamp";

export const PREVIEW_STORAGE_KEY = "csg:page-preview";

export function writePreview(sheet: RevampCaseStudy): boolean {
  try {
    localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({ sheet, at: Date.now() }));
    return true;
  } catch {
    return false; // storage full or blocked: the preview keeps its last copy
  }
}

export function readPreview(): RevampCaseStudy | null {
  try {
    const raw = localStorage.getItem(PREVIEW_STORAGE_KEY);
    return raw ? (JSON.parse(raw)?.sheet ?? null) : null;
  } catch {
    return null;
  }
}

// /preview?src=editor (the editor's open sheet) or /preview?key=recent:<campaign> (a saved sheet).
export const previewUrl = (key?: string) => (key ? `/preview?key=${encodeURIComponent(key)}` : "/preview?src=editor");
