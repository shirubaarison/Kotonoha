import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { generateWritingPrompt } from "@/lib/gemini";
import { LanguageSchema } from "@/lib/schemas";
import { enforceUserRateLimit } from "@/lib/rate-limit";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsAudio } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  language: LanguageSchema,
  register: z.string().trim().min(1).max(30),
  topic: z.string().trim().max(200).optional(),
  includeTargetWords: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const limited = await enforceUserRateLimit({
      userId: user.id,
      bucket: "prompts",
      limit: 30,
      windowSeconds: 5 * 60,
      uiLanguage: user.uiLanguage,
    });
    if (limited) return limited;

    const body = RequestSchema.parse(await req.json());
    const result = await generateWritingPrompt(body);

    if (body.language === "ja") {
      after(() =>
        prewarmTtsAudio({
          text: result.prompt,
          voice: user.ttsVoice,
          enabled: user.pregenerateAudio,
        })
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to generate prompt") },
      { status: 400 }
    );
  }
}
