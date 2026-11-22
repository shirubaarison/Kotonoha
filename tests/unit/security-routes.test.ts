import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/auth";
import { CreditLimitExceededError } from "@/lib/usage";

const mockUser = {
  id: "11111111-1111-4111-8111-111111111111",
  authUserId: "auth-secret-id",
  googleId: "google-secret-sub",
  email: "learner@example.com",
  name: "Learner",
  avatarUrl: "avatar:kitsune",
  isLocalDefault: false,
  uiLanguage: "en" as const,
  showFurigana: true,
  defaultRegister: "teineigo" as const,
  ttsVoice: "Kore",
  partnerVoice: "Aoede",
  pregenerateAudio: true,
  xp: 120,
  streakCount: 3,
  lastActiveDate: "2026-11-22",
  totalCharsWritten: 500,
  totalEntries: 5,
  totalSrsReviews: 10,
  totalRoleplayTurns: 4,
  creditLimitUsd: 0.5,
  createdAt: new Date("2026-01-01T00:00:00Z"),
};

const authMock = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  requireUser: vi.fn(),
  isGoogleOAuthConfigured: vi.fn(() => true),
}));

const redisMock = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
}));

const ttsMock = vi.hoisted(() => ({
  getOrSynthesizeTts: vi.fn(),
  resolveSafeTtsVoice: vi.fn((v?: string | null) => v || "Kore"),
  prewarmTtsBatch: vi.fn(),
}));

const dbMock = vi.hoisted(() => ({
  selectResult: [] as unknown[],
  updateSetSpy: vi.fn(),
  updateResult: [] as unknown[],
}));

const awardXpMock = vi.hoisted(() => vi.fn());
const geminiMock = vi.hoisted(() => ({
  reviewRoleplaySession: vi.fn(),
  runRoleplayTurn: vi.fn(),
}));

vi.mock("next/server", async () => {
  const actual = await vi.importActual<typeof import("next/server")>("next/server");
  return {
    ...actual,
    after: vi.fn(),
  };
});

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getCurrentUser: authMock.getCurrentUser,
    requireUser: authMock.requireUser,
    isGoogleOAuthConfigured: authMock.isGoogleOAuthConfigured,
  };
});

vi.mock("@/lib/redis", () => ({
  checkRateLimit: redisMock.checkRateLimit,
}));

vi.mock("@/lib/tts", () => ({
  getOrSynthesizeTts: ttsMock.getOrSynthesizeTts,
  resolveSafeTtsVoice: ttsMock.resolveSafeTtsVoice,
  prewarmTtsBatch: ttsMock.prewarmTtsBatch,
}));

vi.mock("@/lib/progress", async () => {
  const actual = await vi.importActual<typeof import("@/lib/progress")>("@/lib/progress");
  return {
    ...actual,
    awardXp: awardXpMock,
  };
});

vi.mock("@/lib/gemini", async () => {
  const actual = await vi.importActual<typeof import("@/lib/gemini")>("@/lib/gemini");
  return {
    ...actual,
    reviewRoleplaySession: geminiMock.reviewRoleplaySession,
    runRoleplayTurn: geminiMock.runRoleplayTurn,
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve(dbMock.selectResult),
        }),
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        dbMock.updateSetSpy(values);
        return {
          where: () => ({
            returning: () => Promise.resolve(dbMock.updateResult),
          }),
        };
      },
    }),
  },
}));

describe("API route behavioral security tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.getCurrentUser.mockResolvedValue(mockUser);
    authMock.requireUser.mockResolvedValue(mockUser);
    redisMock.checkRateLimit.mockResolvedValue({ allowed: true, retryAfterSec: 0 });
    dbMock.selectResult = [];
    dbMock.updateResult = [mockUser];
  });

  it("POST /api/tts returns 401 before body validation when unauthenticated", async () => {
    authMock.getCurrentUser.mockRejectedValueOnce(new UnauthorizedError());
    const { POST } = await import("@/app/api/tts/route");

    const req = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("POST /api/tts returns 429 with Retry-After when rate limited", async () => {
    redisMock.checkRateLimit.mockResolvedValueOnce({
      allowed: false,
      retryAfterSec: 42,
    });
    const { POST } = await import("@/app/api/tts/route");

    const req = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "こんにちは" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
  });

  it("POST /api/tts returns 402 when credit limit is exceeded", async () => {
    ttsMock.getOrSynthesizeTts.mockRejectedValueOnce(
      new CreditLimitExceededError({ usedUsd: 0.5, limitUsd: 0.5, uiLanguage: "en" })
    );
    const { POST } = await import("@/app/api/tts/route");

    const req = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "こんにちは" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(402);
  });

  it("PATCH /api/profile rejects invalid voices and blocks mass assignment", async () => {
    const { PATCH } = await import("@/app/api/profile/route");

    const badVoiceReq = new Request("http://localhost/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ttsVoice: "../../etc/passwd" }),
    });
    const badRes = await PATCH(badVoiceReq);
    expect(badRes.status).toBe(400);

    const massAssignReq = new Request("http://localhost/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        uiLanguage: "ja",
        creditLimitUsd: 99999,
        xp: 999999,
        isLocalDefault: true,
        authUserId: "hijacked",
      }),
    });
    const okRes = await PATCH(massAssignReq);
    expect(okRes.status).toBe(200);
    expect(dbMock.updateSetSpy).toHaveBeenCalledWith({ uiLanguage: "ja" });

    const json = await okRes.json();
    expect(json.user.authUserId).toBeUndefined();
    expect(json.user.googleId).toBeUndefined();
    expect(json.user.isLocalDefault).toBeUndefined();
  });

  it("POST /api/roleplay/turn rejects sessions at the 80-message cap", async () => {
    const sessionId = "22222222-2222-4222-8222-222222222222";
    dbMock.selectResult = [
      {
        id: sessionId,
        userId: mockUser.id,
        language: "ja",
        register: "teineigo",
        title: "Cafe",
        partnerRole: "Barista",
        setting: "Cafe",
        userGoal: "Order coffee",
        messages: Array.from({ length: 80 }, () => ({
          role: "user",
          text: "こんにちは",
          createdAt: "2026-01-01T00:00:00Z",
        })),
      },
    ];
    const { POST } = await import("@/app/api/roleplay/turn/route");

    const req = new Request("http://localhost/api/roleplay/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, message: "もう一杯お願いします" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(geminiMock.runRoleplayTurn).not.toHaveBeenCalled();
  });

  it("POST /api/roleplay/finish does not award XP twice for already completed sessions", async () => {
    const sessionId = "33333333-3333-4333-8333-333333333333";
    const completedSession = {
      id: sessionId,
      userId: mockUser.id,
      language: "ja",
      register: "teineigo",
      title: "Cafe",
      partnerRole: "Barista",
      setting: "Cafe",
      userGoal: "Order coffee",
      completedAt: new Date("2026-11-22T00:00:00Z"),
      messages: [
        { role: "user", text: "コーヒーをください", createdAt: "2026-11-22T00:00:00Z" },
      ],
    };
    dbMock.selectResult = [completedSession];
    dbMock.updateResult = [completedSession];
    geminiMock.reviewRoleplaySession.mockResolvedValueOnce({
      overallFeedback: "Good job",
      registerScore: 90,
      turnHighlights: [],
      errorTags: [],
      extractedGaps: [],
    });

    const { POST } = await import("@/app/api/roleplay/finish/route");
    const req = new Request("http://localhost/api/roleplay/finish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.xpGained).toBe(0);
    expect(awardXpMock).not.toHaveBeenCalled();
  });

  it("POST /api/sns/review rejects empty messages without awarding XP", async () => {
    const { SNS_SCENARIOS } = await import("@/lib/sns-scenarios");
    const { POST } = await import("@/app/api/sns/review/route");
    const req = new Request("http://localhost/api/sns/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: SNS_SCENARIOS[0].id,
        messages: [],
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(awardXpMock).not.toHaveBeenCalled();
    expect(geminiMock.reviewRoleplaySession).not.toHaveBeenCalled();
  });
});
