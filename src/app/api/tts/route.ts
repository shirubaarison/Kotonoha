import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isUnauthorizedError } from "@/lib/auth";
import { checkRateLimit } from "@/lib/redis";
import { safeErrorMessage } from "@/lib/security";
import { getOrSynthesizeTts, resolveSafeTtsVoice } from "@/lib/tts";
import {
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const TTS_RATE_LIMIT = 60;
const TTS_RATE_WINDOW_SEC = 5 * 60;

const RequestSchema = z.object({
  text: z.string().trim().min(1).max(600),
  voice: z.string().trim().min(1).max(60).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = RequestSchema.parse(await req.json());

    // Per-user rate limit to protect S3 storage & Gemini TTS quota from spam
    const rate = await checkRateLimit(
      `tts:rl:v1:${user.id}`,
      TTS_RATE_LIMIT,
      TTS_RATE_WINDOW_SEC
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error:
            user.uiLanguage === "ja"
              ? "音声再生のリクエスト回数が上限に達しました。少し待ってからお試しください。"
              : "Too many audio requests. Please wait a moment and try again.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        }
      );
    }

    const voice = resolveSafeTtsVoice(body.voice || user.ttsVoice);
    const result = await getOrSynthesizeTts({ text: body.text, voice });
    const bytes = Buffer.from(result.dataBase64, "base64");

    const cacheHeader =
      result.cacheSource === "redis"
        ? "HIT-REDIS"
        : result.cacheSource === "s3"
          ? "HIT-S3"
          : "MISS";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Cache-Control": "private, max-age=86400",
        "X-TTS-Cache": cacheHeader,
      },
    });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Audio synthesis failed") },
      { status: err instanceof z.ZodError ? 400 : 500 }
    );
  }
}
