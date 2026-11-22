import { NextResponse, after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { srsCards } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { generateJapaneseCloze } from "@/lib/gemini";
import { prewarmTtsAudio } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const ClozeRequestSchema = z.object({
  cardId: z.string().uuid(),
  force: z.boolean().optional().default(false),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const { cardId, force } = ClozeRequestSchema.parse(await req.json());

    const [card] = await db
      .select()
      .from(srsCards)
      .where(and(eq(srsCards.id, cardId), eq(srsCards.userId, user.id)))
      .limit(1);

    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    // Return persisted Japanese cloze with 0 Gemini tokens unless regenerating
    if (!force && card.clozeSentence && card.exampleSentence) {
      return NextResponse.json({
        clozeSentence: card.clozeSentence,
        clozeHintJa: card.clozeHintJa || "",
        exampleSentence: card.exampleSentence,
        cached: true,
      });
    }

    const generated = await generateJapaneseCloze(card);

    await db
      .update(srsCards)
      .set({
        clozeSentence: generated.clozeSentence,
        clozeHintJa: generated.clozeHintJa,
        exampleSentence: generated.exampleSentence,
      })
      .where(and(eq(srsCards.id, card.id), eq(srsCards.userId, user.id)));

    after(() =>
      prewarmTtsAudio({
        text: generated.exampleSentence,
        voice: user.ttsVoice,
        enabled: user.pregenerateAudio,
      })
    );

    return NextResponse.json({
      ...generated,
      cached: false,
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    const message =
      err instanceof Error ? err.message : "穴埋め文の生成に失敗しました。";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
