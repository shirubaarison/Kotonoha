import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/auth";
import { CreditLimitExceededError } from "@/lib/usage";

const mockUser = {
  id: "11111111-1111-4111-8111-111111111111",
  uiLanguage: "en" as const,
  creditLimitUsd: 0.5,
};

const authMock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
}));

const redisCounters = vi.hoisted(() => new Map<string, number>());
const redisMock = vi.hoisted(() => ({
  incrementCounterBy: vi.fn(async (key: string, delta: number) => {
    const next = (redisCounters.get(key) ?? 0) + delta;
    redisCounters.set(key, next);
    return next;
  }),
  getCounterValue: vi.fn(async (key: string) => redisCounters.get(key) ?? 0),
}));

const dbState = vi.hoisted(() => ({
  dbTotalCostUsd: 0,
  shouldFailInsert: false,
}));

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getCurrentUser: authMock.getCurrentUser,
  };
});

vi.mock("@/lib/redis", async () => {
  const actual = await vi.importActual<typeof import("@/lib/redis")>("@/lib/redis");
  return {
    ...actual,
    incrementCounterBy: redisMock.incrementCounterBy,
    getCounterValue: redisMock.getCounterValue,
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => Promise.resolve([{ totalCostUsd: dbState.dbTotalCostUsd }]),
      }),
    }),
    insert: () => ({
      values: () => {
        if (dbState.shouldFailInsert) {
          return Promise.reject(new Error("Postgres connection lost"));
        }
        return Promise.resolve([]);
      },
    }),
  },
}));

describe("Usage & Credit Limit TDD Security Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redisCounters.clear();
    authMock.getCurrentUser.mockResolvedValue(mockUser);
    dbState.dbTotalCostUsd = 0;
    dbState.shouldFailInsert = false;
  });

  it("assertUserCreditLimit fails closed (throws UnauthorizedError) instead of returning silently when unauthenticated", async () => {
    authMock.getCurrentUser.mockRejectedValueOnce(new UnauthorizedError());
    const { assertUserCreditLimit } = await import("@/lib/usage");

    await expect(assertUserCreditLimit()).rejects.toThrow(UnauthorizedError);
  });

  it("still counts spend via atomic Redis fallback even when recordApiUsage DB insert fails", async () => {
    dbState.shouldFailInsert = true;
    dbState.dbTotalCostUsd = 0;

    const { recordApiUsage, getUserCreditUsageUsd, assertUserCreditLimit } =
      await import("@/lib/usage");

    // 1M input ($0.10) + 1M output ($0.40) = $0.50 on gemini-3.5-flash-lite
    await recordApiUsage({
      model: "gemini-3.5-flash-lite",
      operation: "analyze_writing",
      usage: {
        total_input_tokens: 1_000_000,
        total_output_tokens: 1_000_000,
        total_tokens: 2_000_000,
      },
    });

    // DB insert failed, but atomic fallback ledger still recorded $0.50!
    const used = await getUserCreditUsageUsd(mockUser.id);
    expect(used).toBeCloseTo(0.5, 4);

    // Subsequent credit check MUST block the user with 402 CreditLimitExceededError
    await expect(
      assertUserCreditLimit({
        userId: mockUser.id,
        creditLimitUsd: 0.5,
        uiLanguage: "en",
      })
    ).rejects.toThrow(CreditLimitExceededError);
  });

  it("still counts spend via atomic Redis fallback even when recordFixedCostUsage DB insert fails", async () => {
    dbState.shouldFailInsert = true;
    dbState.dbTotalCostUsd = 0.46;

    const { recordFixedCostUsage, assertUserCreditLimit } = await import(
      "@/lib/usage"
    );

    await recordFixedCostUsage({
      userId: mockUser.id,
      model: "gemini-3.8-live",
      operation: "live_session_reserve",
      costUsd: 0.05,
    });

    // $0.46 (DB) + $0.05 (fallback) = $0.51 >= $0.50 -> blocked!
    await expect(
      assertUserCreditLimit({
        userId: mockUser.id,
        creditLimitUsd: 0.5,
        uiLanguage: "en",
      })
    ).rejects.toThrow(CreditLimitExceededError);
  });
});
