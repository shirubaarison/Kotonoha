import { NextResponse, after } from "next/server";
import { z } from "zod";
import { isUnauthorizedError, requireUser } from "@/lib/auth";
import { askJapaneseTutor, streamJapaneseTutor } from "@/lib/gemini";
import { checkRateLimit } from "@/lib/redis";
import { safeErrorMessage } from "@/lib/security";
import { prewarmTtsBatch } from "@/lib/tts";
import { buildGuardrailRefusal, checkTutorInput } from "@/lib/tutor-guard";
import { formatSseEvent } from "@/lib/tutor-stream";
import {
  assertUserCreditLimit,
  creditLimitErrorResponse,
  isCreditLimitExceededError,
} from "@/lib/usage";

const TUTOR_RATE_LIMIT = 20;
const TUTOR_RATE_WINDOW_SEC = 5 * 60;

const TutorRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().min(1).max(600),
        quote: z.string().trim().max(300).optional(),
      })
    )
    .min(1)
    .max(20),
  sourcePath: z.string().trim().max(200).optional(),
  uiLanguage: z.enum(["ja", "en"]).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const json = await req.json();
    const parsed = TutorRequestSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid tutor request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const uiLanguage = parsed.data.uiLanguage ?? user.uiLanguage;

    // 1. Per-user rate limit (20 requests / 5 minutes)
    const rate = await checkRateLimit(
      `tutor:rl:v1:${user.id}`,
      TUTOR_RATE_LIMIT,
      TUTOR_RATE_WINDOW_SEC
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error:
            uiLanguage === "ja"
              ? "質問の送信回数が上限に達しました。数分後にもう一度お試しください。"
              : "Too many tutor requests. Please wait a few minutes and try again.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        }
      );
    }

    const wantsStream =
      req.headers.get("accept")?.includes("text/event-stream") ?? false;

    const sseHeaders = {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    };

    // 2. Fast pre-LLM safeguard (blocks prompt injection & obvious off-topic requests at zero token cost)
    const latestUserMsg = [...parsed.data.messages]
      .reverse()
      .find((m) => m.role === "user");

    if (latestUserMsg) {
      const guard = checkTutorInput(latestUserMsg.text, latestUserMsg.quote);
      if (!guard.allowed && guard.reason) {
        const reply = buildGuardrailRefusal(uiLanguage, guard.reason);
        if (wantsStream) {
          const encoder = new TextEncoder();
          const body = new ReadableStream({
            start(controller) {
              controller.enqueue(
                encoder.encode(
                  formatSseEvent({ type: "delta", text: reply.explanation })
                )
              );
              controller.enqueue(
                encoder.encode(
                  formatSseEvent({ type: "done", reply, guarded: true })
                )
              );
              controller.close();
            },
          });
          return new Response(body, { headers: sseHeaders });
        }
        return NextResponse.json({ reply, guarded: true });
      }
    }

    // 3. Per-user credit cap (checked before opening SSE stream)
    await assertUserCreditLimit({
      userId: user.id,
      uiLanguage,
      creditLimitUsd: user.creditLimitUsd,
    });

    // 4. LLM call with strict Japanese-only system prompt & bounded context window
    const boundedMessages = parsed.data.messages.slice(-10);

    if (wantsStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            for await (const event of streamJapaneseTutor({
              messages: boundedMessages,
              uiLanguage,
              sourcePath: parsed.data.sourcePath,
              signal: req.signal,
            })) {
              if (req.signal.aborted) break;
              controller.enqueue(encoder.encode(formatSseEvent(event)));
              if (event.type === "done" && event.reply.examples.length > 0) {
                void prewarmTtsBatch(
                  event.reply.examples.map((ex) => ({
                    text: ex.jp,
                    voice: user.ttsVoice,
                  })),
                  { enabled: user.pregenerateAudio }
                );
              }
            }
          } catch (err) {
            if (!req.signal.aborted) {
              const message = safeErrorMessage(
                err,
                "Failed to get tutor response"
              );
              controller.enqueue(
                encoder.encode(
                  formatSseEvent({ type: "error", error: message })
                )
              );
            }
          } finally {
            try {
              controller.close();
            } catch {
              // Stream already closed
            }
          }
        },
      });

      return new Response(stream, { headers: sseHeaders });
    }

    const reply = await askJapaneseTutor({
      messages: boundedMessages,
      uiLanguage,
      sourcePath: parsed.data.sourcePath,
    });

    if (reply.examples.length > 0) {
      after(() =>
        prewarmTtsBatch(
          reply.examples.map((ex) => ({
            text: ex.jp,
            voice: user.ttsVoice,
          })),
          { enabled: user.pregenerateAudio }
        )
      );
    }

    return NextResponse.json({ reply });
  } catch (err) {
    if (isUnauthorizedError(err)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (isCreditLimitExceededError(err)) {
      return creditLimitErrorResponse(err);
    }
    return NextResponse.json(
      { error: safeErrorMessage(err, "Failed to get tutor response") },
      { status: 500 }
    );
  }
}
