"use client";

import React from "react";
import { hasFuriganaMarkup, stripFuriganaMarkup } from "@/lib/furigana";

interface RubyTextProps {
  text: string;
  furigana?: string | null;
  showFurigana: boolean;
  className?: string;
}

/**
 * Safely parses `{漢字|かんじ}` bracket notation into React <ruby> elements.
 * Always strips raw `{...|...}` markup when `showFurigana` is false so braces never leak into UI.
 */
export function RubyText({
  text,
  furigana,
  showFurigana,
  className,
}: RubyTextProps) {
  if (!showFurigana) {
    return <span className={className}>{stripFuriganaMarkup(text)}</span>;
  }

  const source = furigana?.trim()
    ? furigana
    : hasFuriganaMarkup(text)
      ? text
      : "";

  if (!source) {
    return <span className={className}>{stripFuriganaMarkup(text)}</span>;
  }

  const parts: React.ReactNode[] = [];
  const regex = /\{([^|{}]+)\|([^{}]+)\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      parts.push(source.slice(lastIndex, match.index));
    }
    const base = match[1];
    const reading = match[2];
    parts.push(
      <ruby key={key++}>
        {base}
        <rp>(</rp>
        <rt>{reading}</rt>
        <rp>)</rp>
      </ruby>
    );
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < source.length) {
    parts.push(source.slice(lastIndex));
  }

  return <span className={className}>{parts}</span>;
}
