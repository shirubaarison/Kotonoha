import crypto from "node:crypto";
import { NextResponse, after } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { writingEntries } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { analyzeWriting } from "@/lib/gemini";
import { awardXp } from "@/lib/progress";
import { LanguageSchema, WritingModeSchema } from "@/lib/schemas";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsBatch } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  language: LanguageSchema,
  register: z.string().trim().min(1).max(30),
  mode: WritingModeSchema,
  userText: z.string().trim().min(1, "Write something first!").max(4000),
  promptText: z.string().max(1000).optional(),
  sourceInput: z.string().max(4000).optional(),
  targetWords: z.array(z.string().max(80)).max(10).optional().default([]),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "analyze",
      limit: 20,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const body = RequestSchema.parse(await req.json());

    const analysis = await analyzeWriting({
      language: body.language,
      register: body.register,
      userText: body.userText,
      promptText: body.promptText,
      sourceInput: body.sourceInput,
      targetWords: body.targetWords,
    });

    const gapsWithIds = analysis.extractedGaps.map((g) => ({
      id: crypto.randomUUID(),
      ...g,
    }));

    const [entry] = await db
      .insert(writingEntries)
      .values({
        userId: user.id,
        modality: "writing",
        language: body.language,
        register: body.register,
        mode: body.mode,
        promptText: body.promptText || null,
        sourceInput: body.sourceInput || null,
        targetWords: body.targetWords,
        userText: body.userText,
        minimalFix: analysis.minimalFix,
        minimalFixFurigana: analysis.minimalFixFurigana || null,
        nativeRewrite: analysis.nativeRewrite,
        nativeRewriteFurigana: analysis.nativeRewriteFurigana || null,
        altRegisters: analysis.altRegisters,
        notes: analysis.notes,
        errorTags: analysis.errorTags,
        extractedGaps: gapsWithIds,
        recallTarget: analysis.recallTarget || null,
      })
      .returning();

    const chars = body.userText.replace(/\s/g, "").length;
    const xpGained = 25 + Math.min(25, Math.floor(chars / 20) * 5);
    await awardXp({
      userId: user.id,
      kind: "write",
      amount: xpGained,
      label: `日本語ライティング (${chars}文字)`,
      charsAdded: chars,
      entriesAdded: 1,
    });

    if (body.language === "ja") {
      after(() =>
        prewarmTtsBatch(
          [
            { text: analysis.nativeRewrite, voice: user.ttsVoice },
            ...analysis.extractedGaps.map((g) => ({
              text: g.naturalExpression,
              voice: user.ttsVoice,
            })),
          ],
          { enabled: user.pregenerateAudio }
        )
      );
    }

    return NextResponse.json({ entry, xpGained });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Analysis failed") },
      { status: 400 }
    );
  }
}
