import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { reviewRoleplaySession } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  sessionId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "roleplay-finish",
      limit: 15,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const { sessionId } = RequestSchema.parse(await req.json());

    const [session] = await db
      .select()
      .from(roleplaySessions)
      .where(
        and(eq(roleplaySessions.id, sessionId), eq(roleplaySessions.userId, user.id))
      )
      .limit(1);

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const userTurns = session.messages.filter((m) => m.role === "user");
    if (userTurns.length === 0) {
      return NextResponse.json(
        { error: "Send at least one reply before finishing the roleplay." },
        { status: 400 }
      );
    }

    const rawReview = await reviewRoleplaySession({
      language: session.language,
      register: session.register,
      title: session.title,
      partnerRole: session.partnerRole,
      userGoal: session.userGoal,
      messages: session.messages,
    });

    const review = {
      ...rawReview,
      extractedGaps: rawReview.extractedGaps.map((g) => ({
        id: crypto.randomUUID(),
        ...g,
      })),
    };

    const isFirstCompletion = !session.completedAt;
    const [updated] = await db
      .update(roleplaySessions)
      .set({
        review,
        completedAt: session.completedAt ?? new Date(),
      })
      .where(
        and(eq(roleplaySessions.id, sessionId), eq(roleplaySessions.userId, user.id))
      )
      .returning();

    const xpGained = isFirstCompletion ? 30 : 0;
    if (isFirstCompletion) {
      await awardXp({
        userId: user.id,
        kind: "roleplay_finish",
        amount: xpGained,
        label: `ロールプレイ完了: ${session.title}`,
      });
    }

    if (session.language === "ja") {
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
    }

    return NextResponse.json({ session: updated, xpGained });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to review roleplay") },
      { status: 400 }
    );
  }
}
