"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Loader2, StickyNote } from "lucide-react";
import { useUser } from "./UserProvider";

interface SaveToNotesButtonProps {
  quote: string;
  body: string;
}

export function SaveToNotesButton({ quote, body }: SaveToNotesButtonProps) {
  const pathname = usePathname();
  const { t } = useUser();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    if (saved || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote,
          body,
          sourcePath: pathname,
        }),
      });
      if (res.ok) {
        setSaved(true);
        window.dispatchEvent(new CustomEvent("kotonoha:note-created"));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSave}
      disabled={saved || saving}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-80"
      style={{
        borderColor: saved ? "var(--ins-text)" : "var(--border)",
        backgroundColor: saved ? "var(--ins-bg)" : "var(--surface)",
        color: saved ? "var(--ins-text)" : "var(--text-muted)",
      }}
    >
      {saved ? (
        <>
          <Check className="h-3.5 w-3.5" />
          <span>{t.common.savedToNotes}</span>
        </>
      ) : saving ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <>
          <StickyNote className="h-3.5 w-3.5" />
          <span>{t.common.saveToNotes}</span>
        </>
      )}
    </button>
  );
}
