"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { useUser } from "./UserProvider";

interface AnkiSyncBarProps {
  source: "srs" | "notes" | "all";
  showDeckPicker?: boolean;
}

const DEFAULT_DECK = "言の葉::Output";

export function AnkiSyncBar({
  source,
  showDeckPicker = false,
}: AnkiSyncBarProps) {
  const { uiLanguage } = useUser();
  const isJa = uiLanguage === "ja";
  const [deckName, setDeckName] = useState(DEFAULT_DECK);

  const exportHref = `/api/anki/export?source=${source}&deck=${encodeURIComponent(
    deckName.trim() || DEFAULT_DECK
  )}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showDeckPicker && (
        <div className="flex items-center gap-1.5">
          <label htmlFor="anki-deck-input" className="text-xs font-medium">
            {isJa ? "デッキ名:" : "Deck:"}
          </label>
          <input
            id="anki-deck-input"
            type="text"
            value={deckName}
            onChange={(e) => setDeckName(e.target.value)}
            className="w-44 rounded-lg border px-2.5 py-1 text-xs outline-none"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--bg)",
            }}
          />
        </div>
      )}

      <a
        href={exportHref}
        download
        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--surface)",
          color: "var(--text)",
        }}
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isJa ? "Anki (.tsv) エクスポート" : "Export Anki (.tsv)"}</span>
      </a>
    </div>
  );
}
