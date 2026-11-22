import { describe, expect, it } from "vitest";
import {
  FLUENCY_PROMPTS,
  calcCharsPerMinute,
  countJapaneseFillers,
} from "@/lib/fluency";

describe("Japanese speaking fluency utilities", () => {
  it("counts Japanese filler words accurately", () => {
    const res = countJapaneseFillers(
      "えーと、昨日あのー友達とカフェに行って、うーん、すごく楽しかったです。"
    );
    expect(res.count).toBe(3);
    expect(res.matches).toEqual(["えーと", "あのー", "うーん"]);
  });

  it("calculates speaking speed in characters per minute", () => {
    // 30 Japanese chars in 30 seconds => 60 chars/min
    const text = "あ".repeat(30);
    expect(calcCharsPerMinute(text, 30)).toBe(60);
    expect(calcCharsPerMinute("", 30)).toBe(0);
  });

  it("provides curated Japanese fluency prompts", () => {
    expect(FLUENCY_PROMPTS.length).toBeGreaterThanOrEqual(5);
    for (const p of FLUENCY_PROMPTS) {
      expect(p.title.length).toBeGreaterThan(0);
      expect(p.hints.length).toBeGreaterThanOrEqual(2);
    }
  });
});
