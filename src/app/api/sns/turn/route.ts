import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions, type RoleplayMessage } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { runSnsChatTurn } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { SNS_SCENARIOS } from "@/lib/sns-scenarios";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const TurnBodySchema = z.object({
  scenarioId: z.string().trim().min(1).max(100),
  sessionId: z.string().uuid().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["partner", "user"]),
        text: z.string().max(1000),
      })
    )
    .max(40)
    .default([]),
  userMessage: z.string().trim().min(1).max(600),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "sns-turn",
      limit: 30,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const body = TurnBodySchema.parse(await req.json());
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

    const historyForModel = existingSession
      ? existingSession.messages.map((m) => ({ role: m.role, text: m.text }))
      : body.history;

    const result = await runSnsChatTurn({
      title: scenario.title,
      relationship: scenario.relationship,
      toneLabel: scenario.toneLabel,
      partnerName: scenario.partnerName,
      partnerRole: scenario.partnerRole,
      setting: scenario.setting,
      userGoal: scenario.userGoal,
      history: historyForModel,
      userMessage: body.userMessage,
    });

    let updatedSession = existingSession;
    if (existingSession) {
      const now = new Date().toISOString();
      const userMsg: RoleplayMessage = {
        role: "user",
        text: body.userMessage,
        createdAt: now,
        coaching: {
          isNatural: result.userMessageNatural,
          quickTip: result.snsTip,
          naturalAlternative: result.naturalLineAlternative || "",
        },
      };
      const partnerMsgs: RoleplayMessage[] = result.partnerBubbles.map((text) => ({
        role: "partner",
        text,
        createdAt: new Date().toISOString(),
      }));

      const nextMessages = [...existingSession.messages, userMsg, ...partnerMsgs];
      const [saved] = await db
        .update(roleplaySessions)
        .set({ messages: nextMessages })
        .where(
          and(
            eq(roleplaySessions.id, existingSession.id),
            eq(roleplaySessions.userId, user.id)
          )
        )
        .returning();
      updatedSession = saved ?? existingSession;
    }

    await awardXp({
      userId: user.id,
      kind: "roleplay_turn",
      amount: 10,
      label: `LINE: ${scenario.title}`,
      charsAdded: body.userMessage.length,
      roleplayTurnsAdded: 1,
    });

    return NextResponse.json({
      ...result,
      session: updatedSession,
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "返信の生成に失敗しました。") },
      { status: err instanceof z.ZodError ? 400 : 500 }
    );
  }
}
