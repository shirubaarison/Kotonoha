import { describe, expect, it } from "vitest";
import {
  buildFuriganaNotation,
  formatJlptTag,
  parseJishoResponse,
} from "@/lib/jmdict";

describe("jmdict dictionary parser", () => {
  it("formats JLPT tags and furigana pairs cleanly", () => {
    expect(formatJlptTag("jlpt-n3")).toBe("N3");
    expect(formatJlptTag("jlpt-n1")).toBe("N1");
    expect(buildFuriganaNotation("図書館", "としょかん")).toBe("{図書館|としょかん}");
    expect(buildFuriganaNotation("ありがとう", "ありがとう")).toBe("ありがとう");
  });

  it("parses JMdict/Jisho API payloads into normalized entries", () => {
    const entries = parseJishoResponse({
      data: [
        {
          is_common: true,
          jlpt: ["jlpt-n3"],
          japanese: [{ word: "雰囲気", reading: "ふんいき" }],
          senses: [
            {
              english_definitions: ["atmosphere", "mood", "ambience"],
              parts_of_speech: ["Noun", "Wikipedia definition"],
            },
          ],
        },
      ],
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toEqual({
      word: "雰囲気",
      reading: "ふんいき",
      furigana: "{雰囲気|ふんいき}",
      isCommon: true,
      jlpt: ["N3"],
      senses: [
        {
          definitions: ["atmosphere", "mood", "ambience"],
          partsOfSpeech: ["Noun"],
        },
      ],
    });
  });
});
