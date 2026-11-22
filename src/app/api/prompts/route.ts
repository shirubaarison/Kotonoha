import { NextResponse, after } from "next/server";
import { z } from "zod";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { generateWritingPrompt } from "@/lib/gemini";
import { LanguageSchema } from "@/lib/schemas";
import { prewarmTtsAudio } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const RequestSchema = z.object({
  language: LanguageSchema,
  register: z.string().min(1),
  topic: z.string().optional(),
  includeTargetWords: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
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
    const message = err instanceof Error ? err.message : "Failed to generate prompt";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
