import { NextResponse } from "next/server";
import type { Language } from "@/db/schema";
import { checkRateLimit } from "./redis";

/**
 * Shared per-user Redis rate limiter returning a 429 NextResponse when exceeded.
 * Kept in its own server-only module so client components importing `@/lib/security`
 * never pull `ioredis` into the browser bundle.
 */
export async function enforceUserRateLimit(opts: {
  userId: string;
  bucket: string;
  limit: number;
  windowSeconds: number;
  uiLanguage?: Language;
}): Promise<NextResponse | null> {
  const rate = await checkRateLimit(
    `rl:v1:${opts.bucket}:${opts.userId}`,
    opts.limit,
    opts.windowSeconds
  );
  if (rate.allowed) return null;

  return NextResponse.json(
    {
      error:
        opts.uiLanguage === "ja"
          ? "リクエスト回数が上限に達しました。少し待ってからお試しください。"
          : "Too many requests. Please wait a moment and try again.",
    },
    {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSec) },
    }
  );
}
