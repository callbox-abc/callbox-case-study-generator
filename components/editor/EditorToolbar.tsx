"use client";

// The sticky toolbar above the sheet.

import { useEffect, useRef, useState } from "react";
import { previewUrl, writePreview } from "@/lib/previewChannel";
import { FileText } from "lucide-react";
import { copyText } from "@/lib/types";
import { revampPlainText, type RevampCaseStudy } from "@/lib/revamp";
import { BORDER, TEXT, YELLOW, btnGhost, btnPrimary } from "@/components/editor/theme";

export function EditorToolbar({
  cs,
  onStartOver,
  hasImportSource,
  dirty,
  saveState,
  onSave,
  showImport,
  onToggleImport,
  canDraft,
  aiState,
  onDraft,
  cmsState,
  hasCmsDraft,
  onSendToCms,
  onPrint,
  exportBlocked = "",
}: {
  cs: RevampCaseStudy;
  onStartOver: () => void;
  hasImportSource: boolean;
  dirty: boolean;
  saveState: "idle" | "saving" | "error";
  onSave: () => void;
  showImport: boolean;
  onToggleImport: () => void;
  canDraft: boolean;
  aiState: "idle" | "drafting" | "done" | "error";
  onDraft: () => void;
  cmsState: "idle" | "sending" | "done" | "error";
  hasCmsDraft: boolean;
  onSendToCms: () => void;
  onPrint: () => void;
  // Why Download PDF and Send to CMS are blocked (an unbranded case study that names the client).
  exportBlocked?: string;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  // Once the page preview is open, every edit is handed to it (debounced): it follows live.
  const previewOpen = useRef(false);
  useEffect(() => {
    if (!previewOpen.current) return;
    const id = setTimeout(() => writePreview(cs), 300);
    return () => clearTimeout(id);
  }, [cs]);
  const openPreview = () => {
    previewOpen.current = true;
    writePreview(cs);
    window.open(previewUrl(), "csg-page-preview");
  };
  return (
    <div
      className="app-toolbar"
      style={{
        position: "sticky",
        top: 0,
        zIndex: 20,
        background: "#0d0e11",
        borderBottom: "1px solid " + BORDER,
        color: TEXT,
        padding: "12px 20px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <button
          onClick={onStartOver}
          style={{ ...btnGhost, padding: "7px 14px", fontSize: 12 }}
        >
          ← Start over
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <FileText size={15} style={{ color: YELLOW }} />
          <b style={{ fontSize: 14 }}>Case Study Editor</b>
          {cs.unbranded && (
            <span
              title="Campaign numbers only: no client name, HQ, size or other client details"
              style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: YELLOW, border: "1px solid " + YELLOW, borderRadius: 999, padding: "2px 8px" }}
            >
              Unbranded
            </span>
          )}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {hasImportSource && (
          <button
            onClick={onSave}
            disabled={(!dirty && saveState !== "error") || saveState === "saving"}
            title="Saves this sheet to the client's shared copy, the one everyone loads from Recently imported clients"
            style={{
              ...btnGhost,
              padding: "8px 16px",
              fontSize: 12,
              opacity: dirty || saveState === "error" ? 1 : 0.6,
              ...(dirty ? { borderColor: YELLOW, color: YELLOW } : {}),
              ...(saveState === "error" ? { borderColor: "#7f1d1d", color: "#fca5a5" } : {}),
            }}
          >
            {saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed, retry" : dirty ? "Save" : "Saved"}
          </button>
        )}
        <button onClick={() => copyText(revampPlainText(cs), setCopied, "cpAll")} style={{ ...btnGhost, padding: "8px 16px", fontSize: 12 }}>
          {copied === "cpAll" ? "✓ Copied" : "Copy text"}
        </button>
        <button
          onClick={openPreview}
          title="The case study as the revamp page on callboxinc.com (Locked / Unlocked, Desktop / Phone), in a new tab that follows your edits"
          style={{ ...btnGhost, padding: "8px 16px", fontSize: 12 }}
        >
          Preview page
        </button>
        <button onClick={onToggleImport} style={{ ...btnGhost, padding: "8px 16px", fontSize: 12 }}>
          {showImport ? "Hide import" : "Import data"}
        </button>
        {canDraft && (
          <button
            onClick={onDraft}
            disabled={aiState === "drafting"}
            title="Fills only the empty text fields, from the sheet's own data. Clear a field to have it redrafted."
            style={{ ...btnGhost, padding: "8px 16px", fontSize: 12, opacity: aiState === "drafting" ? 0.6 : 1 }}
          >
            {aiState === "drafting" ? "Drafting…" : "Fill empty fields with AI"}
          </button>
        )}
        <button
          onClick={onSendToCms}
          disabled={cmsState === "sending" || Boolean(exportBlocked)}
          title={exportBlocked || undefined}
          style={{ ...btnGhost, padding: "8px 16px", fontSize: 12, opacity: cmsState === "sending" || exportBlocked ? 0.6 : 1 }}
        >
          {cmsState === "sending" ? "Sending…" : hasCmsDraft ? "Update CMS draft" : "Send to CMS as draft"}
        </button>
        <button
          onClick={onPrint}
          disabled={Boolean(exportBlocked)}
          title={exportBlocked || undefined}
          style={{ ...btnPrimary, padding: "8px 20px", fontSize: 12, ...(exportBlocked ? { opacity: 0.5, cursor: "not-allowed" } : {}) }}
        >
          Download PDF
        </button>
      </div>
    </div>
  );
}
