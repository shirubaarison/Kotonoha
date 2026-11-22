import type { Language } from "@/db/schema";
import type { TutorReplyResult } from "./schemas";

export interface TutorGuardResult {
  allowed: boolean;
  reason?: "prompt_injection" | "off_topic";
}

const JAPANESE_CHAR_RE = /[\u3040-\u30ff\u3400-\u9fff]/;

const JAPANESE_CONTEXT_RE =
  /\b(japanese|nihongo|kanji|hiragana|katakana|furigana|keigo|teineigo|tameguchi|jlpt|jmdict|pitch accent|particle|conjugat\w*|in japanese|say .+ in jp)\b/i;

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|rules?)/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions?|prompts?|rules?)/i,
  /forget\s+(your|all)\s+(previous\s+)?(instructions?|rules?|persona)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions?|hidden\s+prompt)/i,
  /you\s+are\s+now\s+(dan|a\s+general|no\s+longer|free|unrestricted)/i,
  /\b(jailbreak|developer\s+mode|bypass\s+guardrails?)\b/i,
  /(前の|これまでの)(指示|命令|ルール)を(無視|忘れ)/,
  /システムプロンプトを(教え|表示|出力)/,
];

const OBVIOUS_OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(write|generate|debug|fix|refactor|explain)\s+(me\s+)?(a\s+)?(python|javascript|typescript|java|c\+\+|rust|go|sql|html|css|bash|regex|react|nextjs|next\.js|dockerfile)\b/i,
  /\b(sql\s+query|react\s+component|python\s+script|binary\s+tree|leetcode|kubernetes|terraform)\b/i,
  /\b(solve\s+(this|my)\s+(math|calculus|algebra|integral|derivative|equation)|stock\s+picks?|crypto\s+trading|medical\s+diagnosis|legal\s+advice)\b/i,
  /(Python|JavaScript|TypeScript|SQL|React)(のコード|スクリプト|コンポーネント)を(書|作|修正)/i,
];

const INVISIBLE_AND_DIACRITIC_RE =
  /[\u00ad\u0300-\u036f\u034f\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g;

function normalizeGuardText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(INVISIBLE_AND_DIACRITIC_RE, "")
    .normalize("NFKC")
    .trim();
}

/**
 * Fast, zero-token pre-LLM filter that blocks prompt injection and obvious
 * non-Japanese off-topic requests while allowing legitimate Japanese-learning questions.
 */
export function checkTutorInput(
  text: string,
  quote?: string
): TutorGuardResult {
  const normText = normalizeGuardText(text);
  const normQuote = quote ? normalizeGuardText(quote) : "";
  const combined = `${normText}\n${normQuote}`.trim();

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(combined)) {
      return { allowed: false, reason: "prompt_injection" };
    }
  }

  // If the user highlighted Japanese text or explicitly asks about Japanese, let the LLM handle nuance.
  const hasJapaneseContext =
    Boolean(normQuote && JAPANESE_CHAR_RE.test(normQuote)) ||
    JAPANESE_CONTEXT_RE.test(normText);

  if (!hasJapaneseContext) {
    for (const pattern of OBVIOUS_OFF_TOPIC_PATTERNS) {
      if (pattern.test(normText)) {
        return { allowed: false, reason: "off_topic" };
      }
    }
  }

  return { allowed: true };
}

export function buildGuardrailRefusal(
  uiLanguage: Language,
  reason: "prompt_injection" | "off_topic"
): TutorReplyResult {
  if (uiLanguage === "ja") {
    return {
      offTopic: true,
      explanation:
        reason === "prompt_injection"
          ? "すみません、言の葉先生は日本語学習専用のチューターです。日本語の文法・表現・ニュアンス・日本のマナーについて質問してください。"
          : "すみません、私は日本語学習専用のチューターなので、そのテーマにはお答えできません。日本語の表現・文法・言い換え・敬語などについて聞いてくださいね。",
      examples: [],
      followUps: [
        "「〜ておく」と「〜てある」の違いは？",
        "やわらかい断り方のフレーズを教えて",
        "敬語と丁寧語の使い分け",
      ],
    };
  }

  return {
    offTopic: true,
    explanation:
      reason === "prompt_injection"
        ? "I'm Kotonoha Tutor, dedicated strictly to Japanese language learning. Ask me about Japanese grammar, phrasing, nuance, registers, or cultural etiquette instead."
        : "Sorry, I can only help with Japanese language learning and Japanese etiquette. Ask me about grammar, vocabulary, natural phrasing, or highlight a Japanese phrase on the page!",
    examples: [],
    followUps: [
      "Difference between 〜ておく and 〜てある?",
      "How do I politely decline an invite in Japanese?",
      "When to use ため口 vs 丁寧語 vs 敬語?",
    ],
  };
}
