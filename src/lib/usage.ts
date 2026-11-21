import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { apiUsageLogs, users, type Language } from "@/db/schema";
import { getCurrentUser } from "./auth";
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

export async function getUserCreditUsageUsd(userId: string): Promise<number> {
  const [row] = await db
    .select({
      totalCostUsd: sql<number>`coalesce(sum(${apiUsageLogs.estimatedCostUsd}), 0)`,
    })
    .from(apiUsageLogs)
    .where(eq(apiUsageLogs.userId, userId));

  const value = Number(row?.totalCostUsd ?? 0);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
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
    try {
      const user = await getCurrentUser();
      userId = user.id;
      uiLanguage = uiLanguage ?? user.uiLanguage;
      if (userCreditLimitUsd === undefined) {
        userCreditLimitUsd = user.creditLimitUsd;
      }
    } catch {
      return;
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

export async function recordApiUsage(opts: {
  model: string;
  operation: string;
  usage?: InteractionUsageLike | null;
}): Promise<void> {
  try {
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

    let userId: string | null = null;
    try {
      const user = await getCurrentUser();
      userId = user.id;
    } catch {
      userId = null;
    }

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
    // Non-fatal: never break user requests if usage logging fails
  }
}
