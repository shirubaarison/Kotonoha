import { describe, expect, it } from "vitest";
import {
  AnalysisResultSchema,
  PromptResultSchema,
  RoleplayReviewSchema,
  RoleplayTurnSchema,
  SrsGradeSchema,
} from "@/lib/schemas";

describe("Gemini structured output Zod schemas", () => {
  it("parses PromptResultSchema with defaults", () => {
    const parsed = PromptResultSchema.parse({
      prompt: "最近見た映画の感想を書いてみてください。",
      targetWords: ["印象的", "展開"],
    });
    expect(parsed.furigana).toBe("");
    expect(parsed.targetWords).toHaveLength(2);
  });

  it("parses AnalysisResultSchema", () => {
    const parsed = AnalysisResultSchema.parse({
      minimalFix: "昨日友達とカフェに行きました。",
      nativeRewrite: "昨日、友達とカフェに行ってきました。",
      altRegisters: [
        {
          register: "tameguchi",
          label: "タメ口",
          text: "昨日友達とカフェ行ってきたよ。",
        },
      ],
      notes: [
        {
          title: "〜てきました",
          explanation: "Sounds more natural when recounting a completed outing.",
        },
      ],
      errorTags: ["natural-collocation"],
      extractedGaps: [
        {
          userAttempt: "行きました",
          naturalExpression: "行ってきました",
          meaning: "went and came back",
          usageNote: "Use when reporting back from an outing.",
          errorTag: "verb-form",
        },
      ],
      recallTarget: "昨日、友達とカフェに行ってきました。",
    });
    expect(parsed.extractedGaps).toHaveLength(1);
    expect(parsed.altRegisters[0].furigana).toBe("");
  });

  it("parses RoleplayTurnSchema & RoleplayReviewSchema", () => {
    const turn = RoleplayTurnSchema.parse({
      characterReply: "そうなんですね！いつ頃になりそうですか？",
      isNatural: true,
      naturalAlternative: "承知いたしました。",
      quickTip: "Nice polite tone!",
    });
    expect(turn.readyToWrapUp).toBe(false);

    const review = RoleplayReviewSchema.parse({
      overallFeedback: "Great politeness and clear explanation.",
      registerScore: "Spot-on",
    });
    expect(review.turnHighlights).toEqual([]);
    expect(review.extractedGaps).toEqual([]);
  });

  it("rejects invalid suggestedRating in SrsGradeSchema", () => {
    expect(() =>
      SrsGradeSchema.parse({
        passed: true,
        suggestedRating: "perfect",
        feedback: "ok",
        betterVersion: "test",
      })
    ).toThrow();
  });
});
