import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { apiUsageLogs, users, type Language } from "@/db/schema";
import { getCurrentUser } from "./auth";
import { getCounterValue, incrementCounterBy } from "./redis";
import {
  DEFAULT_USER_CREDIT_LIMIT_USD,
  computeCreditStatus,
  estimateCostUsd,
  formatUsd,
  getUserCreditLimitUsd,
} from "./pricing";

export {
  DEFAULT_USER_CREDIT_LIMIT_USD,
  computeCreditStatus,
  estimateCostUsd,
  formatUsd,
  getUserCreditLimitUsd,
};

export interface InteractionUsageLike {
  total_input_tokens?: number | null;
  total_output_tokens?: number | null;
  total_thought_tokens?: number | null;
  total_cached_tokens?: number | null;
  total_tokens?: number | null;
}

export class CreditLimitExceededError extends Error {
  readonly status = 402;
  readonly code = "CREDIT_LIMIT_EXCEEDED" as const;
  readonly usedUsd: number;
  readonly limitUsd: number;

  constructor(opts: {
    usedUsd: number;
    limitUsd: number;
    uiLanguage?: Language;
  }) {
    const limitLabel = `$${opts.limitUsd.toFixed(2)}`;
    const message =
      opts.uiLanguage === "en"
        ? `You have reached your ${limitLabel} AI credit limit. Check your usage on the Profile page.`
        : `AIクレジットの上限（${limitLabel}）に達しました。プロフィール画面で使用量を確認できます。`;
    super(message);
    this.name = "CreditLimitExceededError";
    this.usedUsd = opts.usedUsd;
    this.limitUsd = opts.limitUsd;
  }
}

export function isCreditLimitExceededError(
  err: unknown
): err is CreditLimitExceededError {
  return (
    err instanceof CreditLimitExceededError ||
    (typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: unknown }).code === "CREDIT_LIMIT_EXCEEDED")
  );
}

export function creditLimitErrorResponse(
  err: CreditLimitExceededError
): NextResponse {
  return NextResponse.json(
    {
      error: err.message,
      code: err.code,
      usedUsd: err.usedUsd,
      limitUsd: err.limitUsd,
    },
    { status: 402 }
  );
}

function fallbackSpendKey(userId: string): string {
  return `credit:fallback_microusd:v1:${userId}`;
}

async function recordFallbackSpendUsd(
  userId: string,
  costUsd: number
): Promise<void> {
  const safeCost = Number.isFinite(costUsd) && costUsd > 0 ? costUsd : 0;
  if (safeCost <= 0) return;
  const microUsd = Math.max(1, Math.ceil(safeCost * 1_000_000));
  await incrementCounterBy(fallbackSpendKey(userId), microUsd);
}

export async function getFallbackSpendUsd(userId: string): Promise<number> {
  const microUsd = await getCounterValue(fallbackSpendKey(userId));
  return microUsd > 0 ? microUsd / 1_000_000 : 0;
}

export async function getUserCreditUsageUsd(userId: string): Promise<number> {
  const [[row], fallbackUsd] = await Promise.all([
    db
      .select({
        totalCostUsd: sql<number>`coalesce(sum(${apiUsageLogs.estimatedCostUsd}), 0)`,
      })
      .from(apiUsageLogs)
      .where(eq(apiUsageLogs.userId, userId)),
    getFallbackSpendUsd(userId),
  ]);

  const dbCost = Number(row?.totalCostUsd ?? 0);
  const safeDbCost = Number.isFinite(dbCost) ? Math.max(0, dbCost) : 0;
  return safeDbCost + fallbackUsd;
}

export function resolveUserCreditLimitUsd(
  userCreditLimitUsd?: number | null
): number {
  if (
    typeof userCreditLimitUsd === "number" &&
    Number.isFinite(userCreditLimitUsd) &&
    userCreditLimitUsd >= 0
  ) {
    return userCreditLimitUsd;
  }
  return getUserCreditLimitUsd();
}

export async function assertUserCreditLimit(opts?: {
  userId?: string;
  uiLanguage?: Language;
  creditLimitUsd?: number | null;
}): Promise<void> {
  let userId = opts?.userId;
  let uiLanguage = opts?.uiLanguage;
  let userCreditLimitUsd = opts?.creditLimitUsd;

  if (!userId) {
    // Fail closed: never allow unauthenticated callers to bypass credit limits
    const user = await getCurrentUser();
    userId = user.id;
    uiLanguage = uiLanguage ?? user.uiLanguage;
    if (userCreditLimitUsd === undefined) {
      userCreditLimitUsd = user.creditLimitUsd;
    }
  } else if (userCreditLimitUsd === undefined) {
    const [row] = await db
      .select({ creditLimitUsd: users.creditLimitUsd })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    userCreditLimitUsd = row?.creditLimitUsd ?? null;
  }

  const limitUsd = resolveUserCreditLimitUsd(userCreditLimitUsd);
  const usedUsd = await getUserCreditUsageUsd(userId);

  if (usedUsd >= limitUsd) {
    throw new CreditLimitExceededError({ usedUsd, limitUsd, uiLanguage });
  }
}

export const LIVE_SESSION_TTL_SECONDS = 5 * 60;
export const LIVE_SESSION_RESERVE_USD = 0.05;
export const LIVE_COST_PER_MINUTE_USD = 0.05;

/**
 * Computes server-authoritative Live Voice session cost strictly from
 * server-recorded timestamps (never from untrusted client-reported token counts).
 */
export function computeServerLiveCostUsd(
  startedAtMs: number,
  endedAtMs: number = Date.now()
): number {
  const rawElapsedSec =
    Number.isFinite(startedAtMs) && Number.isFinite(endedAtMs)
      ? (endedAtMs - startedAtMs) / 1000
      : 0;
  const clampedSec = Math.min(
    LIVE_SESSION_TTL_SECONDS,
    Math.max(0, rawElapsedSec)
  );
  const durationCost = (clampedSec / 60) * LIVE_COST_PER_MINUTE_USD;
  return Math.max(LIVE_SESSION_RESERVE_USD, durationCost);
}

export async function recordFixedCostUsage(opts: {
  userId: string;
  model: string;
  operation: string;
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}): Promise<void> {
  try {
    const safeCost = Number.isFinite(opts.costUsd) ? Math.max(0, opts.costUsd) : 0;
    if (safeCost <= 0) return;

    const inputTokens = Math.max(0, Math.floor(opts.inputTokens ?? 0));
    const outputTokens = Math.max(0, Math.floor(opts.outputTokens ?? 0));
    const totalTokens = Math.max(
      inputTokens + outputTokens,
      Math.floor(opts.totalTokens ?? 0)
    );

    await db.insert(apiUsageLogs).values({
      userId: opts.userId,
      model: opts.model,
      operation: opts.operation,
      inputTokens,
      outputTokens,
      cachedTokens: 0,
      totalTokens,
      estimatedCostUsd: safeCost,
    });
  } catch {
    // Even if Postgres insert fails, atomically record spend in Redis fallback
    // so credit limits cannot be bypassed during DB errors.
    await recordFallbackSpendUsd(opts.userId, opts.costUsd).catch(() => {});
  }
}

export async function recordApiUsage(opts: {
  model: string;
  operation: string;
  usage?: InteractionUsageLike | null;
  userId?: string;
}): Promise<void> {
  const u = opts.usage;
  const inputTokens = u?.total_input_tokens ?? 0;
  const outputTokens =
    (u?.total_output_tokens ?? 0) + (u?.total_thought_tokens ?? 0);
  const cachedTokens = u?.total_cached_tokens ?? 0;
  const totalTokens = u?.total_tokens ?? inputTokens + outputTokens;

  if (totalTokens === 0 && inputTokens === 0 && outputTokens === 0) {
    return;
  }

  const estimatedCostUsd = estimateCostUsd(
    opts.model,
    inputTokens,
    outputTokens
  );

  let userId: string | null = opts.userId ?? null;
  if (!userId) {
    try {
      const user = await getCurrentUser();
      userId = user.id;
    } catch {
      userId = null;
    }
  }

  try {
    await db.insert(apiUsageLogs).values({
      userId,
      model: opts.model,
      operation: opts.operation,
      inputTokens,
      outputTokens,
      cachedTokens,
      totalTokens,
      estimatedCostUsd,
    });
  } catch {
    // Even if Postgres insert fails, atomically charge the fallback spend ledger
    // so the user's credit limit is still strictly enforced.
    if (userId) {
      await recordFallbackSpendUsd(userId, estimatedCostUsd).catch(() => {});
    }
  }
}
