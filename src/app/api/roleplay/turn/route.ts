import { NextResponse, after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { roleplaySessions, type RoleplayMessage } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { runRoleplayTurn } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { resolveRoleplayPartnerVoice } from "@/lib/scenarios";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  sessionId: z.string().uuid(),
  message: z.string().trim().min(1, "Type your reply first.").max(1000),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "roleplay-turn",
      limit: 30,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const { sessionId, message } = RequestSchema.parse(await req.json());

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

    if (session.messages.length >= 80) {
      return NextResponse.json(
        { error: "This roleplay session has reached the maximum length. Please finish and review." },
        { status: 400 }
      );
    }

    const turn = await runRoleplayTurn({
      language: session.language,
      register: session.register,
      partnerRole: session.partnerRole,
      setting: session.setting,
      userGoal: session.userGoal,
      history: session.messages,
      latestUserMessage: message,
    });

    const now = new Date().toISOString();
    const userMsg: RoleplayMessage = {
      role: "user",
      text: message,
      coaching: {
        isNatural: turn.isNatural,
        naturalAlternative: turn.naturalAlternative,
        naturalAlternativeFurigana: turn.naturalAlternativeFurigana || undefined,
        quickTip: turn.quickTip,
      },
      createdAt: now,
    };

    const partnerMsg: RoleplayMessage = {
      role: "partner",
      text: turn.characterReply,
      furigana: turn.characterReplyFurigana || undefined,
      createdAt: new Date().toISOString(),
    };

    const updatedMessages = [...session.messages, userMsg, partnerMsg];

    const [updated] = await db
      .update(roleplaySessions)
      .set({ messages: updatedMessages })
      .where(
        and(eq(roleplaySessions.id, sessionId), eq(roleplaySessions.userId, user.id))
      )
      .returning();

    const chars = message.replace(/\s/g, "").length;
    await awardXp({
      userId: user.id,
      kind: "roleplay_turn",
      amount: 10,
      label: `ロールプレイ: ${session.title}`,
      charsAdded: chars,
      roleplayTurnsAdded: 1,
    });

    if (session.language === "ja") {
      const partnerVoice = resolveRoleplayPartnerVoice({
        scenarioId: session.scenarioId,
        partnerRole: session.partnerRole,
        register: session.register,
      });
      after(() =>
        prewarmTtsBatch(
          [
            { text: turn.characterReply, voice: partnerVoice },
            { text: turn.naturalAlternative, voice: user.ttsVoice },
          ],
          { enabled: user.pregenerateAudio }
        )
      );
    }

    return NextResponse.json({
      session: updated,
      readyToWrapUp: turn.readyToWrapUp,
      xpGained: 10,
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Roleplay turn failed") },
      { status: 400 }
    );
  }
}
