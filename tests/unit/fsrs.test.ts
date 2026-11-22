import { describe, expect, it } from "vitest";
import { createInitialFsrsState, scheduleNextReview } from "@/lib/fsrs";
import type { SrsCardRow } from "@/db/schema";

function makeCard(now: Date): SrsCardRow {
  const initial = createInitialFsrsState(now);
  return {
    id: "00000000-0000-0000-0000-000000000001",
    userId: null,
    entryId: null,
    language: "ja",
    register: "teineigo",
    userAttempt: "今日はちょっと行けません",
    naturalExpression: "あいにく今日は予定があって",
    furigana: "あいにく{今日|きょう}は{予定|よてい}があって",
    meaning: "Unfortunately I have plans today",
    usageNote: "Softer way to decline an invite",
    errorTag: "natural-collocation",
    clozeSentence: null,
    clozeHintJa: null,
    exampleSentence: null,
    ...initial,
    createdAt: now,
  };
}

describe("FSRS scheduling wrapper", () => {
  it("creates an initial New card due immediately", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    const state = createInitialFsrsState(now);
    expect(state.reps).toBe(0);
    expect(state.lapses).toBe(0);
    expect(state.state).toBe(0);
    expect(state.due.getTime()).toBe(now.getTime());
    expect(state.lastReview).toBeNull();
  });

  it("schedules longer intervals for Easy than Good and Again", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    const card = makeCard(now);

    const again = scheduleNextReview(card, "again", now);
    const good = scheduleNextReview(card, "good", now);
    const easy = scheduleNextReview(card, "easy", now);

    expect(again.ratingNum).toBe(1);
    expect(good.ratingNum).toBe(3);
    expect(easy.ratingNum).toBe(4);

    expect(good.nextState.reps).toBe(1);
    expect(easy.nextState.due.getTime()).toBeGreaterThan(good.nextState.due.getTime());
    expect(good.nextState.due.getTime()).toBeGreaterThan(again.nextState.due.getTime());
  });
});
