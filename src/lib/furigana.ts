/**
 * Strips `{漢字|かんじ}` inline furigana annotations down to plain kanji text.
 */
export function stripFuriganaMarkup(input: string): string {
  return input.replace(/\{([^|{}]+)\|[^{}]+\}/g, "$1");
}

export function hasFuriganaMarkup(input: string): boolean {
  return /\{[^|{}]+\|[^{}]+\}/.test(input);
}

/**
 * Normalizes a plain/furigana pair from Gemini:
 * - Ensures `plain` never contains `{漢字|かんじ}` markup.
 * - Preserves markup in `furigana` even if the model accidentally placed it in `plain`.
 */
export function normalizeFuriganaPair(
  plain: string,
  furigana?: string | null
): { plain: string; furigana: string } {
  const cleanPlain = stripFuriganaMarkup(plain);
  const resolvedFurigana = furigana?.trim()
    ? furigana
    : hasFuriganaMarkup(plain)
      ? plain
      : "";
  return { plain: cleanPlain, furigana: resolvedFurigana };
}
