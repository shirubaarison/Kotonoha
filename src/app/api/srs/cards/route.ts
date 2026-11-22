import { NextResponse, after } from "next/server";
import { and, asc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { srsCards } from "@/db/schema";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { createInitialFsrsState } from "@/lib/fsrs";
import { LanguageSchema } from "@/lib/schemas";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsAudio } from "@/lib/tts";

const CreateCardSchema = z.object({
  entryId: z.string().uuid().optional().nullable(),
  language: LanguageSchema,
  register: z.string().trim().min(1).max(30),
  userAttempt: z.string().trim().min(1).max(500),
  naturalExpression: z.string().trim().min(1).max(500),
  furigana: z.string().max(1000).optional().nullable(),
  meaning: z.string().trim().min(1).max(500),
  usageNote: z.string().trim().min(1).max(1000),
  errorTag: z.string().trim().min(1).max(80),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    const now = new Date();
    const [dueCards, allCards] = await Promise.all([
      db
        .select()
        .from(srsCards)
        .where(
          and(
            eq(srsCards.userId, user.id),
            eq(srsCards.language, "ja"),
            lte(srsCards.due, now)
          )
        )
        .orderBy(asc(srsCards.due)),
      db
        .select()
        .from(srsCards)
        .where(and(eq(srsCards.userId, user.id), eq(srsCards.language, "ja")))
        .orderBy(asc(srsCards.due))
        .limit(100),
    ]);

    return NextResponse.json({
      dueCount: dueCards.length,
      totalCount: allCards.length,
      dueCards,
      allCards,
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to load SRS cards") },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = CreateCardSchema.parse(await req.json());
    const user = await getCurrentUser();
    const initial = createInitialFsrsState();

    const [card] = await db
      .insert(srsCards)
      .values({
        userId: user.id,
        entryId: body.entryId ?? null,
        language: body.language,
        register: body.register,
        userAttempt: body.userAttempt,
        naturalExpression: body.naturalExpression,
        furigana: body.furigana || null,
        meaning: body.meaning,
        usageNote: body.usageNote,
        errorTag: body.errorTag,
        ...initial,
      })
      .returning();

    after(() =>
      prewarmTtsAudio({
        text: card.naturalExpression,
        voice: user.ttsVoice,
        enabled: user.pregenerateAudio,
      })
    );

    return NextResponse.json({ card }, { status: 201 });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to save SRS card") },
      { status: 400 }
    );
  }
}
