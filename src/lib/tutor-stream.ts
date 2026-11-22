import { z } from "zod";
import { normalizeFuriganaPair, stripFuriganaMarkup } from "./furigana";
import type { TutorReplyResult } from "./schemas";

export const TUTOR_META_DELIMITER = "<<<META>>>";

const TutorStreamMetaSchema = z.object({
  offTopic: z.boolean().optional().default(false),
  examples: z
    .array(
      z.object({
        jp: z.string(),
        furigana: z.string().optional().default(""),
        note: z.string().optional().default(""),
      })
    )
    .max(3)
    .optional()
    .default([]),
  followUps: z.array(z.string()).max(3).optional().default([]),
});

export interface TutorStreamMeta {
  offTopic: boolean;
  examples: TutorReplyResult["examples"];
  followUps: string[];
}

export type TutorStreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; reply: TutorReplyResult; guarded?: boolean }
  | { type: "error"; error: string };

/**
 * Incrementally splits streamed plain-text explanation from a trailing
 * `<<<META>>>` JSON metadata block without leaking partial delimiter prefixes
 * across arbitrary chunk boundaries.
 */
export function createTutorStreamParser() {
  const holdbackLen = TUTOR_META_DELIMITER.length - 1;
  let textBuffer = "";
  let metaBuffer = "";
  let inMeta = false;

  function push(chunk: string): string {
    if (!chunk) return "";

    if (inMeta) {
      metaBuffer += chunk;
      return "";
    }

    textBuffer += chunk;
    const delimIdx = textBuffer.indexOf(TUTOR_META_DELIMITER);
    if (delimIdx !== -1) {
      const emit = textBuffer.slice(0, delimIdx);
      metaBuffer = textBuffer.slice(delimIdx + TUTOR_META_DELIMITER.length);
      textBuffer = "";
      inMeta = true;
      return emit;
    }

    if (textBuffer.length <= holdbackLen) {
      return "";
    }

    const emitLen = textBuffer.length - holdbackLen;
    const emit = textBuffer.slice(0, emitLen);
    textBuffer = textBuffer.slice(emitLen);
    return emit;
  }

  function finish(): { remainingText: string; meta: TutorStreamMeta } {
    if (!inMeta) {
      const remainingText = textBuffer;
      textBuffer = "";
      return {
        remainingText,
        meta: { offTopic: false, examples: [], followUps: [] },
      };
    }

    const cleanedMeta = metaBuffer
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    if (!cleanedMeta) {
      return {
        remainingText: "",
        meta: { offTopic: false, examples: [], followUps: [] },
      };
    }

    try {
      const parsedJson = JSON.parse(cleanedMeta);
      const parsed = TutorStreamMetaSchema.safeParse(parsedJson);
      if (!parsed.success) {
        return {
          remainingText: "",
          meta: { offTopic: false, examples: [], followUps: [] },
        };
      }

      const raw = parsed.data;
      return {
        remainingText: "",
        meta: {
          offTopic: Boolean(raw.offTopic),
          examples: raw.offTopic
            ? []
            : raw.examples.slice(0, 3).map((ex) => {
                const normalized = normalizeFuriganaPair(ex.jp, ex.furigana);
                return {
                  jp: normalized.plain,
                  furigana: normalized.furigana,
                  note: stripFuriganaMarkup(ex.note || "").trim(),
                };
              }),
          followUps: raw.followUps
            .map((f) => stripFuriganaMarkup(f).trim())
            .filter(Boolean)
            .slice(0, 3),
        },
      };
    } catch {
      return {
        remainingText: "",
        meta: { offTopic: false, examples: [], followUps: [] },
      };
    }
  }

  return { push, finish };
}

export function formatSseEvent(event: TutorStreamEvent): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * Parses complete SSE frames from a rolling text buffer and returns the parsed
 * events plus any incomplete trailing frame to keep for the next chunk.
 */
export function parseSseEvents(buffer: string): {
  events: TutorStreamEvent[];
  remainder: string;
} {
  const normalized = buffer.replace(/\r\n/g, "\n");
  const frames = normalized.split("\n\n");
  const remainder = frames.pop() ?? "";
  const events: TutorStreamEvent[] = [];

  for (const frame of frames) {
    if (!frame.trim()) continue;
    const dataLines: string[] = [];
    for (const line of frame.split("\n")) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    try {
      const parsed = JSON.parse(dataLines.join("\n")) as TutorStreamEvent;
      if (parsed && typeof parsed === "object" && "type" in parsed) {
        events.push(parsed);
      }
    } catch {
      // Ignore malformed SSE payload
    }
  }

  return { events, remainder };
}
