import { describe, expect, it } from "vitest";
import {
  hasFuriganaMarkup,
  normalizeFuriganaPair,
  stripFuriganaMarkup,
} from "@/lib/furigana";

describe("furigana markup utilities", () => {
  it("strips inline {漢字|かんじ} annotations cleanly", () => {
    const raw =
      "そっか、{疲|つか}れてるんだね。{無理|むり}しないで！{来週|らいしゅう}は{行|い}けそうなら{声|こえ}かけてね。";
    expect(stripFuriganaMarkup(raw)).toBe(
      "そっか、疲れてるんだね。無理しないで！来週は行けそうなら声かけてね。"
    );
  });

  it("normalizes when Gemini accidentally places furigana in the plain field", () => {
    const raw = "{無理|むり}しないでね。";
    const { plain, furigana } = normalizeFuriganaPair(raw, "");
    expect(plain).toBe("無理しないでね。");
    expect(furigana).toBe(raw);
    expect(hasFuriganaMarkup(plain)).toBe(false);
    expect(hasFuriganaMarkup(furigana)).toBe(true);
  });
});
