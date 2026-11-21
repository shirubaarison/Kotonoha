"use client";

import { useMemo } from "react";
import { computeDiff } from "@/lib/diff";

interface DiffViewProps {
  original: string;
  fixed: string;
  language: "en" | "ja";
}

export function DiffView({ original, fixed, language }: DiffViewProps) {
  const tokens = useMemo(
    () => computeDiff(original, fixed, language),
    [original, fixed, language]
  );

  return (
    <p className="whitespace-pre-wrap leading-relaxed">
      {tokens.map((tok, idx) => {
        if (tok.type === "del") {
          return (
            <del
              key={idx}
              className="rounded px-0.5 line-through"
              style={{
                backgroundColor: "var(--del-bg)",
                color: "var(--del-text)",
              }}
            >
              {tok.text}
            </del>
          );
        }
        if (tok.type === "ins") {
          return (
            <ins
              key={idx}
              className="rounded px-0.5 no-underline font-medium"
              style={{
                backgroundColor: "var(--ins-bg)",
                color: "var(--ins-text)",
              }}
            >
              {tok.text}
            </ins>
          );
        }
        return <span key={idx}>{tok.text}</span>;
      })}
    </p>
  );
}
