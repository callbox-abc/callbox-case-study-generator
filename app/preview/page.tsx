"use client";

// Page preview (James, 2026-12-01): the sheet as the revamp case study page on callboxinc.com,
// standalone in the generator. Toolbar: Locked / Unlocked (the gate as visitors see it), Desktop /
// Phone (the page in a frame at that width, so its own breakpoints apply). The page is in
// app/preview/frame; opened from the editor (?src=editor, follows edits live) or with a saved
// sheet (?key=recent:<campaign>). Behind the app login.

import { useEffect, useState } from "react";

type View = "locked" | "unlocked";
type Device = "desktop" | "phone";

const BAR = "#0d0e11";
const YELLOW = "#ffca09";

export default function PreviewShell() {
  const [query, setQuery] = useState<string | null>(null);
  const [view, setView] = useState<View>("locked");
  const [device, setDevice] = useState<Device>("desktop");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const key = q.get("key");
    setQuery(key ? `key=${encodeURIComponent(key)}` : "src=editor");
    if (q.get("view") === "unlocked") setView("unlocked");
    if (q.get("device") === "phone") setDevice("phone");
    // The page's Unlock button switches to the unlocked view, as on the site.
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.data?.type === "csp-unlock") setView("unlocked");
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const toggle = <T extends string>(value: T, current: T, set: (v: T) => void, label: string) => (
    <button
      key={value}
      onClick={() => set(value)}
      aria-pressed={current === value}
      style={{
        border: 0,
        borderRadius: 999,
        padding: "7px 14px",
        font: "inherit",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        background: current === value ? YELLOW : "transparent",
        color: current === value ? "#0e0e0e" : "#e5e5e7",
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "#1b1c20", fontFamily: "var(--font-sans), system-ui, sans-serif" }}>
      <div
        style={{
          background: BAR,
          borderBottom: "1px solid #2a2b31",
          color: "#e5e5e7",
          padding: "10px 16px",
          display: "flex",
          alignItems: "center",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <b style={{ fontSize: 14 }}>Page preview</b>
        <span style={{ fontFamily: "var(--font-mono), monospace", fontSize: 11, letterSpacing: ".08em", textTransform: "uppercase", color: "#a1a1aa" }}>View</span>
        <div style={{ display: "flex", gap: 4 }}>
          {toggle<View>("locked", view, setView, "Locked")}
          {toggle<View>("unlocked", view, setView, "Unlocked")}
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {toggle<Device>("desktop", device, setDevice, "Desktop")}
          {toggle<Device>("phone", device, setDevice, "Phone")}
        </div>
        <span style={{ fontSize: 12, color: "#a1a1aa", flex: "1 1 260px" }}>
          {query === "src=editor" ? "Follows your edits live. " : "Saved sheet. "}
          The revamp template as on callboxinc.com (copied Dec 1, 2026). The form sends nothing.
        </span>
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex", justifyContent: "center", padding: device === "phone" ? "16px 0" : 0, overflow: "auto" }}>
        {query && (
          <iframe
            key={`${query}-${view}`}
            title="Case study page preview"
            src={`/preview/frame?${query}&view=${view}`}
            style={{
              border: device === "phone" ? "1px solid #2a2b31" : 0,
              borderRadius: device === "phone" ? 12 : 0,
              width: device === "phone" ? 390 : "100%",
              height: "100%",
              background: "#fff",
            }}
          />
        )}
      </div>
    </div>
  );
}
