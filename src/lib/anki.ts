import type { NoteRow, SrsCardRow } from "@/db/schema";
import { stripFuriganaMarkup } from "./furigana";
import { neutralizeFormulaCell } from "./security";

export interface AnkiCardPayload {
  front: string;
  back: string;
  tags: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Converts `{漢字|かんじ}` markup into safe HTML `<ruby>` tags for Anki cards.
 */
export function furiganaToHtmlRuby(plain: string, furigana?: string | null): string {
  const source = furigana?.trim();
  if (!source) {
    return escapeHtml(stripFuriganaMarkup(plain));
  }

  let html = "";
  const regex = /\{([^|{}]+)\|([^{}]+)\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      html += escapeHtml(source.slice(lastIndex, match.index));
    }
    html += `<ruby>${escapeHtml(match[1])}<rt>${escapeHtml(match[2])}</rt></ruby>`;
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < source.length) {
    html += escapeHtml(source.slice(lastIndex));
  }
  return html;
}

const REGISTER_LABELS: Record<string, string> = {
  tameguchi: "タメ口",
  teineigo: "丁寧語",
  keigo: "敬語",
};

/**
 * Formats an Output SRS gap into a production-focused Anki card:
 * Front: meaning + register + what you originally tried
 * Back: natural Japanese (with ruby furigana) + usage note
 */
export function formatSrsCardForAnki(card: SrsCardRow): AnkiCardPayload {
  const regLabel = REGISTER_LABELS[card.register] ?? card.register;
  const front = [
    `<div style="font-size:13px;color:#888;margin-bottom:6px;">[${escapeHtml(regLabel)}] 日本語で言ってみよう</div>`,
    `<div style="font-size:18px;font-weight:bold;">${escapeHtml(card.meaning)}</div>`,
    card.userAttempt
      ? `<div style="font-size:13px;color:#999;margin-top:8px;">元の表現: <s>${escapeHtml(stripFuriganaMarkup(card.userAttempt))}</s></div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const back = [
    `<div style="font-size:22px;font-weight:bold;line-height:1.8;">${furiganaToHtmlRuby(card.naturalExpression, card.furigana)}</div>`,
    card.usageNote
      ? `<div style="font-size:14px;color:#555;margin-top:8px;">${escapeHtml(card.usageNote)}</div>`
      : "",
  ]
    .filter(Boolean)
    .join("");

  const cleanTag = card.errorTag.replace(/\s+/g, "-").toLowerCase();
  return {
    front,
    back,
    tags: ["kotonoha", "output-srs", card.register, cleanTag].filter(Boolean),
  };
}

/**
 * Formats a saved Note into an Anki card:
 * Front: note/context (if present) or phrase
 * Back: saved Japanese phrase + note
 */
export function formatNoteForAnki(note: NoteRow): AnkiCardPayload {
  const cleanQuote = stripFuriganaMarkup(note.quote);
  const hasBody = Boolean(note.body.trim());

  const front = hasBody
    ? `<div style="font-size:13px;color:#888;margin-bottom:6px;">言の葉メモ</div><div style="font-size:16px;">${escapeHtml(note.body)}</div>`
    : `<div style="font-size:20px;font-weight:bold;">${escapeHtml(cleanQuote)}</div>`;

  const back = hasBody
    ? `<div style="font-size:22px;font-weight:bold;">${escapeHtml(cleanQuote)}</div>`
    : `<div style="font-size:14px;color:#666;">言の葉メモより保存</div>`;

  return {
    front,
    back,
    tags: ["kotonoha", "note"],
  };
}

function sanitizeTsvCell(value: string): string {
  const flattened = value
    .replace(/\t/g, " ")
    .replace(/\r\n|\r|\n|\u2028|\u2029/g, "<br>");
  return /^[\s\u00a0\u200b-\u200f\ufeff]*[=+\-@|]/.test(flattened)
    ? `'${flattened}`
    : flattened;
}

/**
 * Builds an Anki-ready TSV file with official Anki 2.1.54+ import headers.
 */
export function buildAnkiTsv(cards: AnkiCardPayload[], deckName: string): string {
  const strippedDeck = deckName
    .replace(/\r\n|\r|\n|\u2028|\u2029/g, " ")
    .replace(/^#+\s*/, "")
    .trim();
  const safeDeckName = neutralizeFormulaCell(strippedDeck) || "Kotonoha";
  const header = [
    "#separator:tab",
    "#html:true",
    `#deck:${safeDeckName}`,
    "#tags column:3",
  ];

  const rows = cards.map(
    (c) =>
      `${sanitizeTsvCell(c.front)}\t${sanitizeTsvCell(c.back)}\t${neutralizeFormulaCell(c.tags.join(" "))}`
  );

  return [...header, ...rows].join("\n") + "\n";
}
