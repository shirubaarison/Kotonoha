export interface DiffToken {
  type: "equal" | "del" | "ins";
  text: string;
}

function tokenize(text: string, language: "en" | "ja"): string[] {
  if (language === "ja") {
    // Segment by grapheme cluster / CJK char or ASCII word for clean Japanese diffs
    return text.match(/[A-Za-z0-9']+|\s+|./gu) ?? [];
  }
  return text.match(/\S+|\s+/gu) ?? [];
}

/**
 * Simple LCS diff returning inline tokens for Minimal Fix display.
 */
export function computeDiff(
  original: string,
  fixed: string,
  language: "en" | "ja"
): DiffToken[] {
  const a = tokenize(original, language);
  const b = tokenize(fixed, language);
  const m = a.length;
  const n = b.length;

  // Guard against pathological very-long texts
  if (m * n > 250_000) {
    return [
      { type: "del", text: original },
      { type: "ins", text: fixed },
    ];
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: "equal", text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "del", text: a[i] });
      i++;
    } else {
      raw.push({ type: "ins", text: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: "del", text: a[i++] });
  while (j < n) raw.push({ type: "ins", text: b[j++] });

  // Merge adjacent tokens of the same type
  const merged: DiffToken[] = [];
  for (const tok of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) {
      prev.text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}
