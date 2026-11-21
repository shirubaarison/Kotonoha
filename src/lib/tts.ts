import { stripFuriganaMarkup } from "./furigana";
import { GEMINI_VOICES, getTtsModelName, synthesizeSpeech } from "./gemini";
import { buildTtsCacheKey, getCachedTts, setCachedTts } from "./redis";
import {
  buildTtsS3Key,
  getTtsFromS3,
  isS3Configured,
  putTtsToS3,
} from "./s3";

const VALID_TTS_VOICES = new Set<string>(GEMINI_VOICES.map((v) => v.id));

export function resolveSafeTtsVoice(voice?: string | null): string {
  if (voice && VALID_TTS_VOICES.has(voice)) {
    return voice;
  }
  return "Kore";
}

export interface TtsAudioResult {
  mimeType: string;
  dataBase64: string;
  cacheHit: boolean;
  cacheSource: "redis" | "s3" | "origin";
}

/**
 * Shared Gemini TTS helper with two-tier caching:
 * 1. Redis (hot in-memory cache)
 * 2. Private S3 bucket (durable storage, content-addressed by SHA-256)
 * 3. Gemini TTS synthesis (enforces $2/user credit cap, writes through to S3 + Redis)
 */
export async function getOrSynthesizeTts(opts: {
  text: string;
  voice?: string;
}): Promise<TtsAudioResult> {
  const cleanText = stripFuriganaMarkup(opts.text).trim();
  if (!cleanText) {
    throw new Error("Text is empty");
  }

  const model = getTtsModelName();
  const voice = resolveSafeTtsVoice(opts.voice);
  const redisKey = buildTtsCacheKey(model, voice, cleanText);

  // 1. Hot Redis cache
  const cachedRedis = await getCachedTts(redisKey);
  if (cachedRedis) {
    return {
      mimeType: cachedRedis.mimeType,
      dataBase64: cachedRedis.dataBase64,
      cacheHit: true,
      cacheSource: "redis",
    };
  }

  // 2. Durable private S3 bucket
  const s3Key = isS3Configured()
    ? buildTtsS3Key({ model, voice, text: cleanText })
    : null;

  if (s3Key) {
    const cachedS3 = await getTtsFromS3(s3Key);
    if (cachedS3) {
      await setCachedTts(redisKey, cachedS3);
      return {
        mimeType: cachedS3.mimeType,
        dataBase64: cachedS3.dataBase64,
        cacheHit: true,
        cacheSource: "s3",
      };
    }
  }

  // 3. Synthesize via Gemini TTS and write through to S3 + Redis
  const synthesized = await synthesizeSpeech({ text: cleanText, voice });
  await Promise.all([
    setCachedTts(redisKey, synthesized),
    s3Key ? putTtsToS3(s3Key, synthesized) : Promise.resolve(false),
  ]);

  return {
    mimeType: synthesized.mimeType,
    dataBase64: synthesized.dataBase64,
    cacheHit: false,
    cacheSource: "origin",
  };
}

/**
 * Best-effort background pre-generation (used when saving SRS cards,
 * generating cloze sentences, roleplay turns, tutor examples, etc.)
 * so audio is already persisted in S3/R2 before the user clicks play.
 */
export async function prewarmTtsAudio(opts: {
  text?: string | null;
  voice?: string | null;
  enabled?: boolean;
}): Promise<void> {
  if (opts.enabled === false || !isS3Configured() || !opts.text?.trim()) return;
  try {
    await getOrSynthesizeTts({
      text: opts.text,
      voice: resolveSafeTtsVoice(opts.voice),
    });
  } catch {
    // Non-fatal: audio will still synthesize on demand
  }
}

export async function prewarmTtsBatch(
  items: Array<{ text?: string | null; voice?: string | null }>,
  opts?: { enabled?: boolean }
): Promise<void> {
  if (opts?.enabled === false || !isS3Configured() || items.length === 0) return;

  const seen = new Set<string>();
  const unique: Array<{ text: string; voice: string }> = [];

  for (const item of items) {
    const clean = item.text ? stripFuriganaMarkup(item.text).trim() : "";
    if (!clean || clean.length > 600) continue;
    const voice = resolveSafeTtsVoice(item.voice);
    const dedupeKey = `${voice}::${clean}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    unique.push({ text: clean, voice });
  }

  // Bounded concurrency (3 at a time) so background prewarming stays gentle
  const CONCURRENCY = 3;
  for (let i = 0; i < unique.length; i += CONCURRENCY) {
    const slice = unique.slice(i, i + CONCURRENCY);
    await Promise.all(slice.map((entry) => prewarmTtsAudio(entry)));
  }
}
