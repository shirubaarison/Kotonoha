import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { srsCards } from "@/db/schema";
import { isUnauthorizedError, requireUser } from "@/lib/auth";
import { generateSrsExercise } from "@/lib/gemini";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  cardId: z.string().uuid(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "srs-exercise",
      limit: 30,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const { cardId } = RequestSchema.parse(await req.json());
    const [card] = await db
      .select()
      .from(srsCards)
      .where(and(eq(srsCards.id, cardId), eq(srsCards.userId, user.id)))
      .limit(1);

    if (!card) {
      return NextResponse.json({ error: "Card not found" }, { status: 404 });
    }

    const exercise = await generateSrsExercise(card);
    return NextResponse.json({ exercise });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to generate exercise") },
      { status: 400 }
    );
  }
}
