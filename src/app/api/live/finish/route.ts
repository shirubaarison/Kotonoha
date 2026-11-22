import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  roleplaySessions,
  type RoleplayMessage,
  type RoleplayReviewSummary,
} from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { getLiveModelName, reviewRoleplaySession } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import {
  acquireLockOnce,
  consumeEphemeralJsonOnce,
  deleteEphemeralKey,
  getEphemeralJson,
} from "@/lib/redis";
import { LiveFinishPayloadSchema } from "@/lib/schemas";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  computeServerLiveCostUsd,
  creditLimitErrorResponse,
  isCreditLimitExceededError,
  recordFixedCostUsage,
} from "@/lib/usage";

interface LiveSessionRecord {
  userId: string;
  topicId: string;
  title: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  register: "tameguchi" | "teineigo" | "keigo";
  reservedCostUsd: number;
  startedAtMs: number;
  createdAt: string;
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "live-finish",
      limit: 15,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const body = LiveFinishPayloadSchema.parse(await req.json());
    const sessionKey = `live:session:v1:${body.liveSessionId}`;
    const lockKey = `live:finish:lock:v1:${body.liveSessionId}`;

    // 1. Validate session existence and ownership before invoking Gemini,
    //    without consuming the nonce yet so transient Gemini errors can be retried.
    const liveSession = await getEphemeralJson<LiveSessionRecord>(sessionKey);
    if (!liveSession || liveSession.userId !== user.id) {
      return NextResponse.json(
        { error: "Invalid or already finished live session." },
        { status: 403 }
      );
    }

    // 2. Acquire an atomic in-flight lock (Redis SET NX EX) to block concurrent races.
    const locked = await acquireLockOnce(lockKey, 60);
    if (!locked) {
      return NextResponse.json(
        { error: "This live session is already being finalized." },
        { status: 409 }
      );
    }

    try {
      const messages: RoleplayMessage[] = body.messages
        .filter((m) => m.text.trim().length > 0)
        .map((m) => ({
          role: m.role === "user" ? "user" : "partner",
          text: m.text.trim(),
          createdAt: new Date().toISOString(),
        }));

      const userTurns = messages.filter((m) => m.role === "user");
      const totalUserChars = userTurns.reduce((acc, m) => acc + m.text.length, 0);

      let review: RoleplayReviewSummary | null = null;
      let savedSession = null;

      // 3. Run Gemini review BEFORE consuming the session nonce.
      //    If reviewRoleplaySession throws, the lock is released in finally
      //    and liveSessionId remains valid for retry.
      if (userTurns.length > 0) {
        const rawReview = await reviewRoleplaySession({
          language: "ja",
          register: liveSession.register,
          title: liveSession.title,
          partnerRole: liveSession.partnerRole,
          userGoal: liveSession.userGoal,
          messages,
        });

        review = {
          overallFeedback: rawReview.overallFeedback,
          registerScore: rawReview.registerScore,
          turnHighlights: rawReview.turnHighlights,
          errorTags: rawReview.errorTags,
          extractedGaps: rawReview.extractedGaps.map((g) => ({
            id: crypto.randomUUID(),
            ...g,
          })),
        };
      }

      // 4. Atomically consume the single-use liveSessionId ONLY at the end (GETDEL).
      const consumed = await consumeEphemeralJsonOnce<LiveSessionRecord>(sessionKey);
      if (!consumed || consumed.userId !== user.id) {
        return NextResponse.json(
          { error: "Invalid or already finished live session." },
          { status: 403 }
        );
      }

      // Server-authoritative elapsed-duration billing (never trusts client-reported usage)
      const serverCostUsd = computeServerLiveCostUsd(
        consumed.startedAtMs,
        Date.now()
      );
      const deltaCostUsd = Math.max(
        0,
        serverCostUsd - (consumed.reservedCostUsd ?? 0)
      );
      if (deltaCostUsd > 0) {
        await recordFixedCostUsage({
          userId: user.id,
          model: getLiveModelName(),
          operation: "live_conversation",
          costUsd: deltaCostUsd,
        });
      }

      if (userTurns.length > 0 && review) {
        const [inserted] = await db
          .insert(roleplaySessions)
          .values({
            userId: user.id,
            scenarioId: `live:${consumed.topicId || "free-talk"}`,
            language: "ja",
            register: consumed.register,
            title: consumed.title,
            partnerRole: consumed.partnerRole,
            setting: consumed.setting,
            userGoal: consumed.userGoal,
            messages,
            review,
            completedAt: new Date(),
          })
          .returning();
        savedSession = inserted ?? null;

        await awardXp({
          userId: user.id,
          kind: "roleplay_finish",
          amount: Math.min(60, 15 + userTurns.length * 5),
          label: `Live: ${consumed.title}`,
          charsAdded: totalUserChars,
          roleplayTurnsAdded: userTurns.length,
        });
      }

      if (review) {
        const rev = review;
        after(() =>
          prewarmTtsBatch(
            [
              ...rev.turnHighlights.map((h) => ({
                text: h.nativeLine,
                voice: user.ttsVoice,
              })),
              ...rev.extractedGaps.map((g) => ({
                text: g.naturalExpression,
                voice: user.ttsVoice,
              })),
            ],
            { enabled: user.pregenerateAudio }
          )
        );
      }

      return NextResponse.json({
        review,
        session: savedSession,
        userTurnCount: userTurns.length,
      });
    } finally {
      await deleteEphemeralKey(lockKey);
    }
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      {
        error: safeErrorMessage(err, "振り返りの生成に失敗しました。"),
      },
      { status: err instanceof z.ZodError ? 400 : 500 }
    );
  }
}
