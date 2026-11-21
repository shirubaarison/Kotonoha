import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { db } from "@/db";
import {
  roleplaySessions,
  type RoleplayMessage,
  type RoleplayReviewSummary,
} from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { getLiveModelName, reviewRoleplaySession } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
  recordApiUsage,
} from "@/lib/usage";

interface FinishPayload {
  topicId?: string;
  title?: string;
  partnerRole?: string;
  setting?: string;
  userGoal?: string;
  register?: string;
  messages?: Array<{ role: "partner" | "user"; text: string }>;
  usage?: {
    promptTokenCount?: number;
    responseTokenCount?: number;
    totalTokenCount?: number;
  };
}

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = (await req.json()) as FinishPayload;
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages: RoleplayMessage[] = rawMessages
      .filter((m) => m && typeof m.text === "string" && m.text.trim().length > 0)
      .map((m) => ({
        role: m.role === "user" ? "user" : "partner",
        text: m.text.trim(),
        createdAt: new Date().toISOString(),
      }));

    if (body.usage) {
      await recordApiUsage({
        model: getLiveModelName(),
        operation: "live_conversation",
        usage: {
          total_input_tokens: body.usage.promptTokenCount ?? 0,
          total_output_tokens: body.usage.responseTokenCount ?? 0,
          total_tokens:
            body.usage.totalTokenCount ??
            (body.usage.promptTokenCount ?? 0) +
              (body.usage.responseTokenCount ?? 0),
        },
      });
    }

    const userTurns = messages.filter((m) => m.role === "user");
    const totalUserChars = userTurns.reduce((acc, m) => acc + m.text.length, 0);

    let review: RoleplayReviewSummary | null = null;
    let savedSession = null;

    if (userTurns.length > 0) {
      const rawReview = await reviewRoleplaySession({
        language: "ja",
        register: body.register || "teineigo",
        title: body.title || "フリートーク",
        partnerRole: body.partnerRole || "会話パートナー",
        userGoal: body.userGoal || "自然な日本語で会話する",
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

      const [inserted] = await db
        .insert(roleplaySessions)
        .values({
          userId: user.id,
          scenarioId: `live:${body.topicId || "free-talk"}`,
          language: "ja",
          register: body.register || "teineigo",
          title: body.title || "フリートーク",
          partnerRole: body.partnerRole || "会話パートナー",
          setting: body.setting || "リアルタイム音声フリートーク",
          userGoal: body.userGoal || "自然な日本語で会話する",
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
        label: `Live: ${body.title || "フリートーク"}`,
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
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    const message =
      err instanceof Error ? err.message : "振り返りの生成に失敗しました。";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
