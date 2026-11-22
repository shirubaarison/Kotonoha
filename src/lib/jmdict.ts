import crypto from "node:crypto";
import { getCachedJson, setCachedJson } from "./redis";

export interface JmdictSense {
  definitions: string[];
  partsOfSpeech: string[];
}

export interface JmdictEntry {
  word: string;
  reading: string;
  furigana: string;
  isCommon: boolean;
  jlpt: string[];
  senses: JmdictSense[];
}

interface JishoApiWord {
  is_common?: boolean;
  jlpt?: string[];
  japanese?: Array<{ word?: string; reading?: string }>;
  senses?: Array<{
    english_definitions?: string[];
    parts_of_speech?: string[];
  }>;
}

interface JishoApiResponse {
  data?: JishoApiWord[];
}

export function formatJlptTag(tag: string): string {
  const m = tag.match(/jlpt-n(\d)/i);
  return m ? `N${m[1]}` : tag.toUpperCase();
}

export function buildFuriganaNotation(word: string, reading: string): string {
  const w = word.trim();
  const r = reading.trim();
  if (!w) return r;
  if (!r || w === r) return w;
  return `{${w}|${r}}`;
}

export function parseJishoResponse(
  payload: JishoApiResponse,
  limit = 3
): JmdictEntry[] {
  const items = Array.isArray(payload?.data) ? payload.data : [];
  const entries: JmdictEntry[] = [];

  for (const item of items.slice(0, limit)) {
    const primary = item.japanese?.[0];
    const word = (primary?.word || primary?.reading || "").trim();
    const reading = (primary?.reading || primary?.word || "").trim();
    if (!word && !reading) continue;

    const senses: JmdictSense[] = (item.senses || [])
      .slice(0, 3)
      .map((s) => ({
        definitions: (s.english_definitions || []).slice(0, 4),
        partsOfSpeech: (s.parts_of_speech || [])
          .filter((p) => p && !p.toLowerCase().includes("wikipedia"))
          .slice(0, 2),
      }))
      .filter((s) => s.definitions.length > 0);

    if (senses.length === 0) continue;

    entries.push({
      word,
      reading,
      furigana: buildFuriganaNotation(word, reading),
      isCommon: Boolean(item.is_common),
      jlpt: (item.jlpt || []).map(formatJlptTag),
      senses,
    });
  }

  return entries;
}

export async function lookupJmdict(rawQuery: string): Promise<{
  entries: JmdictEntry[];
  cacheHit: boolean;
}> {
  const query = rawQuery.trim().slice(0, 60);
  if (!query) return { entries: [], cacheHit: false };

  const hash = crypto.createHash("sha256").update(query).digest("hex");
  const cacheKey = `dict:jmdict:v1:${hash}`;

  const cached = await getCachedJson<JmdictEntry[]>(cacheKey);
  if (cached) {
    return { entries: cached, cacheHit: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(query)}`,
      {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "KotonohaStudio/1.0 (https://github.com/shirubaarison/kotonoha)",
        },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return { entries: [], cacheHit: false };
    }
    const json = (await res.json()) as JishoApiResponse;
    const entries = parseJishoResponse(json, 3);
    if (entries.length > 0) {
      await setCachedJson(cacheKey, entries, 60 * 60 * 24 * 30);
    }
    return { entries, cacheHit: false };
  } catch {
    return { entries: [], cacheHit: false };
  } finally {
    clearTimeout(timeout);
  }
}
