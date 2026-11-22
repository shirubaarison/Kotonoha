import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { srsCards, srsReviews } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { scheduleNextReview } from "@/lib/fsrs";
import { gradeSrsAttempt } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const GradeRequestSchema = z.object({
  action: z.literal("grade"),
  cardId: z.string().uuid(),
  exercisePrompt: z.string().min(1).max(1000),
  userResponse: z.string().trim().min(1).max(1000),
});

const CommitRequestSchema = z.object({
  action: z.literal("commit"),
  cardId: z.string().uuid(),
  exercisePrompt: z.string().max(1000).optional().default("flashcard"),
  userResponse: z.string().max(1000).optional().default(""),
  rating: z.enum(["again", "hard", "good", "easy"]),
  passed: z.boolean(),
  aiFeedback: z.string().max(2000).optional().default(""),
  betterVersion: z.string().max(1000).optional().nullable(),
});

const RequestSchema = z.discriminatedUnion("action", [
  GradeRequestSchema,
  CommitRequestSchema,
]);

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = RequestSchema.parse(await req.json());
    const [card] = await db
      .select()
      .from(srsCards)
      .where(and(eq(srsCards.id, body.cardId), eq(srsCards.userId, user.id)))
      .limit(1);

    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    if (body.action === "grade") {
      const limited = await enforceUserRateLimit({
        userId: user.id,
        bucket: "srs-grade",
        limit: 30,
        windowSeconds: 5 * 60,
        uiLanguage: user.uiLanguage,
      });
      if (limited) return limited;

      const grade = await gradeSrsAttempt({
        card,
        exercisePrompt: body.exercisePrompt,
        userResponse: body.userResponse,
      });
      return NextResponse.json({ grade });
    }

    const { ratingNum, nextState } = scheduleNextReview(card, body.rating);

    const [updatedCard] = await db
      .update(srsCards)
      .set(nextState)
      .where(and(eq(srsCards.id, card.id), eq(srsCards.userId, user.id)))
      .returning();

    await db.insert(srsReviews).values({
      userId: user.id,
      cardId: card.id,
      exercisePrompt: body.exercisePrompt,
      userResponse: body.userResponse,
      rating: ratingNum,
      passed: body.passed,
      aiFeedback: body.aiFeedback,
      betterVersion: body.betterVersion || null,
    });

    const xpGained = body.passed ? 15 : 10;
    const chars = body.userResponse.replace(/\s/g, "").length;
    await awardXp({
      userId: user.id,
      kind: "srs_review",
      amount: xpGained,
      label: `SRS復習: ${card.naturalExpression}`,
      charsAdded: chars,
      srsReviewsAdded: 1,
    });

    return NextResponse.json({ card: updatedCard, xpGained });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Review failed") },
      { status: 400 }
    );
  }
}
