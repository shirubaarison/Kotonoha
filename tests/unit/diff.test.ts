import { describe, expect, it } from "vitest";
import { computeDiff } from "@/lib/diff";

describe("computeDiff", () => {
  it("returns a single equal token for identical Japanese strings", () => {
    const tokens = computeDiff("今日はいい天気ですね。", "今日はいい天気ですね。", "ja");
    expect(tokens).toEqual([{ type: "equal", text: "今日はいい天気ですね。" }]);
  });

  it("highlights a particle correction cleanly in Japanese", () => {
    const tokens = computeDiff("学校を行きます", "学校へ行きます", "ja");
    expect(tokens).toEqual([
      { type: "equal", text: "学校" },
      { type: "del", text: "を" },
      { type: "ins", text: "へ" },
      { type: "equal", text: "行きます" },
    ]);
  });

  it("handles word-level diffs in English", () => {
    const tokens = computeDiff("I go to store", "I went to the store", "en");
    const rebuiltFixed = tokens
      .filter((t) => t.type !== "del")
      .map((t) => t.text)
      .join("");
    const rebuiltOrig = tokens
      .filter((t) => t.type !== "ins")
      .map((t) => t.text)
      .join("");
    expect(rebuiltFixed).toBe("I went to the store");
    expect(rebuiltOrig).toBe("I go to store");
  });

  it("falls back safely on huge inputs without hanging", () => {
    const a = "あ".repeat(600);
    const b = "い".repeat(600);
    const tokens = computeDiff(a, b, "ja");
    expect(tokens).toEqual([
      { type: "del", text: a },
      { type: "ins", text: b },
    ]);
  });
});
