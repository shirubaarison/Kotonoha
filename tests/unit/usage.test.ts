import { afterEach, describe, expect, it } from "vitest";
import {
  CreditLimitExceededError,
  DEFAULT_USER_CREDIT_LIMIT_USD,
  computeCreditStatus,
  creditLimitErrorResponse,
  estimateCostUsd,
  formatUsd,
  getUserCreditLimitUsd,
  isCreditLimitExceededError,
} from "@/lib/usage";

describe("token cost estimation", () => {
  it("calculates gemini-3.5-flash-lite cost accurately", () => {
    // 1M input ($0.10) + 1M output ($0.40) = $0.50
    const cost = estimateCostUsd("gemini-3.5-flash-lite", 1_000_000, 1_000_000);
    expect(cost).toBeCloseTo(0.5, 6);
  });

  it("formats small and large USD amounts cleanly", () => {
    expect(formatUsd(0)).toBe("$0.0000");
    expect(formatUsd(0.00042)).toBe("$0.00042");
    expect(formatUsd(0.1234)).toBe("$0.1234");
    expect(formatUsd(2.5)).toBe("$2.50");
  });
});

describe("per-user $2 USD credit limit", () => {
  const originalEnv = process.env.USER_CREDIT_LIMIT_USD;

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.USER_CREDIT_LIMIT_USD;
    } else {
      process.env.USER_CREDIT_LIMIT_USD = originalEnv;
    }
  });

  it("defaults to $2 USD and falls back safely on invalid env values", () => {
    delete process.env.USER_CREDIT_LIMIT_USD;
    expect(DEFAULT_USER_CREDIT_LIMIT_USD).toBe(2);
    expect(getUserCreditLimitUsd()).toBe(2);

    process.env.USER_CREDIT_LIMIT_USD = "0";
    expect(getUserCreditLimitUsd()).toBe(0);

    process.env.USER_CREDIT_LIMIT_USD = "5.5";
    expect(getUserCreditLimitUsd()).toBe(5.5);

    process.env.USER_CREDIT_LIMIT_USD = "-1";
    expect(getUserCreditLimitUsd()).toBe(2);

    process.env.USER_CREDIT_LIMIT_USD = "not-a-number";
    expect(getUserCreditLimitUsd()).toBe(2);
  });

  it("computes remaining balance, percentage, and limit-reached flag accurately", () => {
    expect(computeCreditStatus(0, 0)).toEqual({
      usedUsd: 0,
      limitUsd: 0,
      remainingUsd: 0,
      usedPct: 100,
      limitReached: true,
    });

    expect(computeCreditStatus(0, 2)).toEqual({
      usedUsd: 0,
      limitUsd: 2,
      remainingUsd: 2,
      usedPct: 0,
      limitReached: false,
    });

    expect(computeCreditStatus(1.25, 2)).toEqual({
      usedUsd: 1.25,
      limitUsd: 2,
      remainingUsd: 0.75,
      usedPct: 62.5,
      limitReached: false,
    });

    expect(computeCreditStatus(2, 2)).toEqual({
      usedUsd: 2,
      limitUsd: 2,
      remainingUsd: 0,
      usedPct: 100,
      limitReached: true,
    });

    expect(computeCreditStatus(2.45, 2)).toEqual({
      usedUsd: 2.45,
      limitUsd: 2,
      remainingUsd: 0,
      usedPct: 100,
      limitReached: true,
    });
  });

  it("builds localized 402 CreditLimitExceededError responses", async () => {
    const jaErr = new CreditLimitExceededError({
      usedUsd: 2.01,
      limitUsd: 2,
      uiLanguage: "ja",
    });
    expect(isCreditLimitExceededError(jaErr)).toBe(true);
    expect(jaErr.status).toBe(402);
    expect(jaErr.message).toContain("$2.00");

    const res = creditLimitErrorResponse(jaErr);
    expect(res.status).toBe(402);
    const json = await res.json();
    expect(json).toMatchObject({
      code: "CREDIT_LIMIT_EXCEEDED",
      usedUsd: 2.01,
      limitUsd: 2,
    });

    const enErr = new CreditLimitExceededError({
      usedUsd: 2,
      limitUsd: 2,
      uiLanguage: "en",
    });
    expect(enErr.message).toContain("$2.00 AI credit limit");
  });
});
