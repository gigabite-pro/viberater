"use client";
// Small copy-to-clipboard button for the creator page (Stanley key, MCP URL, briefing).
import { useState } from "react";

export function CopyButton({ text, label = "Copy", style }: { text: string; label?: string; style?: React.CSSProperties }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      style={style}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          window.prompt("Copy this:", text);
        }
      }}
    >
      {done ? "Copied ✓" : label}
    </button>
  );
}
