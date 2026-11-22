import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  roleplaySessions,
  type RoleplayMessage,
  type RoleplayReviewSummary,
} from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { reviewRoleplaySession } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { SNS_SCENARIOS } from "@/lib/sns-scenarios";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const ReviewBodySchema = z.object({
  scenarioId: z.string().trim().min(1).max(100),
  sessionId: z.string().uuid().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["partner", "user"]),
        text: z.string().max(1000),
      })
    )
    .max(80)
    .default([]),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "sns-review",
      limit: 15,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const body = ReviewBodySchema.parse(await req.json());
    const scenario = SNS_SCENARIOS.find((s) => s.id === body.scenarioId);
    if (!scenario) {
      return NextResponse.json(
        { error: "SNSシナリオが見つかりませんでした。" },
        { status: 404 }
      );
    }

    const existingSession = body.sessionId
      ? (
          await db
            .select()
            .from(roleplaySessions)
            .where(
              and(
                eq(roleplaySessions.id, body.sessionId),
                eq(roleplaySessions.userId, user.id)
              )
            )
            .limit(1)
        )[0] ?? null
      : null;

    const messages: RoleplayMessage[] = existingSession
      ? existingSession.messages
      : body.messages
          .filter((m) => m.text.trim().length > 0)
          .map((m) => ({
            role: m.role,
            text: m.text.trim(),
            createdAt: new Date().toISOString(),
          }));

    if (!messages.some((m) => m.role === "user")) {
      return NextResponse.json(
        { error: "Send at least one reply before requesting a review." },
        { status: 400 }
      );
    }

    const rawReview = await reviewRoleplaySession({
      language: "ja",
      register: scenario.register,
      title: `[LINE/SNSチャット: ${scenario.toneLabel}] ${scenario.title}`,
      partnerRole: scenario.partnerRole,
      userGoal: `${scenario.userGoal} (Evaluate specifically for authentic Japanese LINE/SNS texting naturalness, softness, and brevity — not formal email or textbook speech.)`,
      messages,
    });

    const review: RoleplayReviewSummary = {
      overallFeedback: rawReview.overallFeedback,
      registerScore: rawReview.registerScore,
      turnHighlights: rawReview.turnHighlights,
      errorTags: rawReview.errorTags,
      extractedGaps: rawReview.extractedGaps.map((g) => ({
        id: crypto.randomUUID(),
        ...g,
      })),
    };

    const isFirstCompletion = !existingSession?.completedAt;
    let updatedSession = existingSession;
    if (existingSession) {
      const [saved] = await db
        .update(roleplaySessions)
        .set({
          review,
          completedAt: existingSession.completedAt ?? new Date(),
        })
        .where(
          and(
            eq(roleplaySessions.id, existingSession.id),
            eq(roleplaySessions.userId, user.id)
          )
        )
        .returning();
      updatedSession = saved ?? existingSession;
    }

    if (isFirstCompletion) {
      await awardXp({
        userId: user.id,
        kind: "roleplay_finish",
        amount: 25,
        label: `LINE完了: ${scenario.title}`,
      });
    }

    after(() =>
      prewarmTtsBatch(
        [
          ...review.turnHighlights.map((h) => ({
            text: h.nativeLine,
            voice: user.ttsVoice,
          })),
          ...review.extractedGaps.map((g) => ({
            text: g.naturalExpression,
            voice: user.ttsVoice,
          })),
        ],
        { enabled: user.pregenerateAudio }
      )
    );

    return NextResponse.json({ review, session: updatedSession });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "振り返りの作成に失敗しました。") },
      { status: err instanceof z.ZodError ? 400 : 500 }
    );
  }
}
