import { createEmptyCard, fsrs, Rating, State, type Card, type Grade } from "ts-fsrs";
import type { SrsCardRow } from "@/db/schema";

const scheduler = fsrs();

export type RatingName = "again" | "hard" | "good" | "easy";

export const RATING_MAP: Record<RatingName, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export function createInitialFsrsState(now = new Date()) {
  const card = createEmptyCard(now);
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as number,
    lastReview: card.last_review ?? null,
  };
}

export function rowToFsrsCard(row: SrsCardRow): Card {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    scheduled_days: row.scheduledDays,
    learning_steps: row.learningSteps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state as State,
    last_review: row.lastReview ? new Date(row.lastReview) : undefined,
  };
}

export function scheduleNextReview(
  row: SrsCardRow,
  ratingName: RatingName,
  now = new Date()
) {
  const card = rowToFsrsCard(row);
  const grade = RATING_MAP[ratingName];
  const result = scheduler.next(card, now, grade);
  const next = result.card;

  return {
    ratingNum: grade as number,
    nextState: {
      due: next.due,
      stability: next.stability,
      difficulty: next.difficulty,
      scheduledDays: next.scheduled_days,
      learningSteps: next.learning_steps,
      reps: next.reps,
      lapses: next.lapses,
      state: next.state as number,
      lastReview: next.last_review ?? now,
    },
  };
}
