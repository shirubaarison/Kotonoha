import { describe, expect, it } from "vitest";
import {
  TUTOR_META_DELIMITER,
  createTutorStreamParser,
  formatSseEvent,
  parseSseEvents,
} from "@/lib/tutor-stream";

describe("Tutor stream parser", () => {
  it("streams explanation chunks immediately and never leaks a split delimiter", () => {
    const parser = createTutorStreamParser();
    const chunks = [
      "「〜ておく」は",
      "事前の準備を表します。\n<<<ME",
      "TA>>>\n",
      '{"offTopic":false,"examples":[{"jp":"{明日|あした}のために{準備|じゅんび}しておく。","furigana":"{明日|あした}のために{準備|じゅんび}しておく。","note":"準備のニュアンス"}],"followUps":["「〜てある」との違いは？"]}',
    ];

    let streamed = "";
    for (const chunk of chunks) {
      streamed += parser.push(chunk);
    }
    const { remainingText, meta } = parser.finish();
    streamed += remainingText;

    expect(streamed.trim()).toBe("「〜ておく」は事前の準備を表します。");
    expect(streamed).not.toContain(TUTOR_META_DELIMITER);
    expect(streamed).not.toContain("<<<");
    expect(meta.offTopic).toBe(false);
    expect(meta.examples).toHaveLength(1);
    expect(meta.examples[0].jp).toBe("明日のために準備しておく。");
    expect(meta.examples[0].furigana).toBe(
      "{明日|あした}のために{準備|じゅんび}しておく。"
    );
    expect(meta.followUps).toEqual(["「〜てある」との違いは？"]);
  });

  it("handles character-by-character streaming cleanly", () => {
    const parser = createTutorStreamParser();
    const full = `丁寧語は「です・ます」を使います。\n${TUTOR_META_DELIMITER}\n\`\`\`json\n{"offTopic":false,"examples":[],"followUps":["敬語との違いは？"]}\n\`\`\``;

    let streamed = "";
    for (const ch of full) {
      streamed += parser.push(ch);
    }
    const { remainingText, meta } = parser.finish();
    streamed += remainingText;

    expect(streamed.trim()).toBe("丁寧語は「です・ます」を使います。");
    expect(meta.followUps).toEqual(["敬語との違いは？"]);
  });

  it("falls back gracefully when delimiter is missing or meta JSON is malformed", () => {
    const p1 = createTutorStreamParser();
    let s1 = p1.push("こんにちは！") + p1.push("日本語の質問をどうぞ。");
    const f1 = p1.finish();
    s1 += f1.remainingText;
    expect(s1).toBe("こんにちは！日本語の質問をどうぞ。");
    expect(f1.meta).toEqual({ offTopic: false, examples: [], followUps: [] });

    const p2 = createTutorStreamParser();
    let s2 = p2.push(`説明です。\n${TUTOR_META_DELIMITER}\n{not-valid-json`);
    const f2 = p2.finish();
    s2 += f2.remainingText;
    expect(s2.trim()).toBe("説明です。");
    expect(f2.meta).toEqual({ offTopic: false, examples: [], followUps: [] });
  });

  it("strips examples when offTopic is true", () => {
    const parser = createTutorStreamParser();
    parser.push(
      `日本語の質問のみお答えできます。\n${TUTOR_META_DELIMITER}\n{"offTopic":true,"examples":[{"jp":"例文","furigana":"例文","note":"注"}],"followUps":["助詞の違い"]}`
    );
    const { meta } = parser.finish();
    expect(meta.offTopic).toBe(true);
    expect(meta.examples).toEqual([]);
    expect(meta.followUps).toEqual(["助詞の違い"]);
  });
});

describe("Tutor SSE framing", () => {
  it("round-trips chunked SSE frames with Japanese text", () => {
    const wire =
      formatSseEvent({ type: "delta", text: "「〜ておく」" }) +
      formatSseEvent({ type: "delta", text: "の意味です。" }) +
      formatSseEvent({
        type: "done",
        reply: {
          offTopic: false,
          explanation: "「〜ておく」の意味です。",
          examples: [],
          followUps: ["例文をもっと見る"],
        },
      });

    // Split mid-frame to simulate TCP chunking
    const splitAt = Math.floor(wire.length / 2);
    const first = parseSseEvents(wire.slice(0, splitAt));
    const second = parseSseEvents(first.remainder + wire.slice(splitAt));

    const allEvents = [...first.events, ...second.events];
    expect(allEvents).toHaveLength(3);
    expect(allEvents[0]).toEqual({ type: "delta", text: "「〜ておく」" });
    expect(allEvents[1]).toEqual({ type: "delta", text: "の意味です。" });
    expect(allEvents[2].type).toBe("done");
    expect(second.remainder).toBe("");
  });
});
