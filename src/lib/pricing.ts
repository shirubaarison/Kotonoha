interface ModelPricing {
  inputPer1M: number;
  outputPer1M: number;
}

const MODEL_PRICING: Record<string, ModelPricing> = {
  "gemini-3.5-flash-lite": { inputPer1M: 0.1, outputPer1M: 0.4 },
  "gemini-3.1-flash-lite": { inputPer1M: 0.1, outputPer1M: 0.4 },
  "gemini-3.5-transcribe": { inputPer1M: 0.3, outputPer1M: 0.6 },
  "gemini-3.8-live": { inputPer1M: 3.0, outputPer1M: 12.0 },
  "gemini-3.8-flash-lite-tts": { inputPer1M: 0.1, outputPer1M: 5.0 },
  "gemini-3.8-flash-tts": { inputPer1M: 0.5, outputPer1M: 10.0 },
  "gemini-4-hydrogen": { inputPer1M: 0.3, outputPer1M: 2.5 },
  "gemini-4-argon": { inputPer1M: 0.5, outputPer1M: 3.0 },
  "gemini-4-neon": { inputPer1M: 1.25, outputPer1M: 10.0 },
};

const DEFAULT_PRICING: ModelPricing = { inputPer1M: 0.15, outputPer1M: 0.6 };

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_PRICING[model] ?? DEFAULT_PRICING;
  const safeIn = Number.isFinite(inputTokens) && inputTokens > 0 ? inputTokens : 0;
  const safeOut = Number.isFinite(outputTokens) && outputTokens > 0 ? outputTokens : 0;
  const inCost = (safeIn / 1_000_000) * pricing.inputPer1M;
  const outCost = (safeOut / 1_000_000) * pricing.outputPer1M;
  return inCost + outCost;
}

export const DEFAULT_USER_CREDIT_LIMIT_USD = 2;

export function getUserCreditLimitUsd(): number {
  const raw = process.env.USER_CREDIT_LIMIT_USD;
  if (raw === undefined || raw.trim() === "") return DEFAULT_USER_CREDIT_LIMIT_USD;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_USER_CREDIT_LIMIT_USD;
  }
  return parsed;
}

export interface CreditStatus {
  usedUsd: number;
  limitUsd: number;
  remainingUsd: number;
  usedPct: number;
  limitReached: boolean;
}

export function computeCreditStatus(
  usedUsd: number,
  limitUsd: number = DEFAULT_USER_CREDIT_LIMIT_USD
): CreditStatus {
  const safeUsed = Math.max(0, Number.isFinite(usedUsd) ? usedUsd : 0);
  const safeLimit = Math.max(0, Number.isFinite(limitUsd) ? limitUsd : 0);
  const remainingUsd = Math.max(0, safeLimit - safeUsed);
  const usedPct =
    safeLimit > 0 ? Math.min(100, (safeUsed / safeLimit) * 100) : 100;
  const limitReached = safeLimit > 0 ? safeUsed >= safeLimit : true;
  return {
    usedUsd: safeUsed,
    limitUsd: safeLimit,
    remainingUsd,
    usedPct,
    limitReached,
  };
}

export function formatUsd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "$0.0000";
  if (amount < 0.01) return `$${amount.toFixed(5)}`;
  if (amount < 1) return `$${amount.toFixed(4)}`;
  return `$${amount.toFixed(2)}`;
}
