import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { roleplaySessions, users, type UserRow } from "@/db/schema";

let testUser: UserRow;

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, after: vi.fn() };
});

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  const getFresh = async () => {
    const [fresh] = await db
      .select()
      .from(users)
      .where(eq(users.id, testUser.id))
      .limit(1);
    return fresh;
  };
  return {
    ...actual,
    getCurrentUser: getFresh,
    requireUser: getFresh,
  };
});

vi.mock("@/lib/gemini", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/gemini")>();
  return {
    ...actual,
    runRoleplayTurn: vi.fn().mockResolvedValue({
    characterReply: "次の京都行きは16番線から10分後に出ますよ。指定席もまだ空いています。",
    characterReplyFurigana:
      "{次|つぎ}の{京都行|きょうとい}きは16{番線|ばんせん}から10{分後|ふんご}に{出|で}ますよ。",
    isNatural: true,
    naturalAlternative: "次の京都行きの新幹線は何番線ですか？指定席に変更できますか？",
    naturalAlternativeFurigana:
      "{次|つぎ}の{京都行|きょうとい}きの{新幹線|しんかんせん}は{何番線|なんばんせん}ですか？",
    quickTip: "Clear and polite phrasing!",
    readyToWrapUp: true,
  }),
  reviewRoleplaySession: vi.fn().mockResolvedValue({
    overallFeedback: "Very natural polite Japanese at the station.",
    registerScore: "Spot-on",
    turnHighlights: [
      {
        userLine: "京都に行きたいです。ホームはどこですか？",
        nativeLine: "京都行きの新幹線は何番線でしょうか？",
        nativeLineFurigana: "{京都行|きょうとい}きの{新幹線|しんかんせん}は{何番線|なんばんせん}でしょうか？",
        note: "Using 〜行き and 何番線 sounds much more natural at JR stations.",
      },
    ],
    errorTags: ["natural-collocation"],
    extractedGaps: [
      {
        userAttempt: "ホームはどこですか",
        naturalExpression: "何番線でしょうか",
        furigana: "{何番線|なんばんせん}でしょうか",
        meaning: "Which platform/track number is it?",
        usageNote: "Standard phrase at Japanese train stations.",
        errorTag: "natural-collocation",
      },
    ],
  }),
  };
});

import { POST as startSession } from "@/app/api/roleplay/sessions/route";
import { POST as sendTurn } from "@/app/api/roleplay/turn/route";
import { POST as finishSession } from "@/app/api/roleplay/finish/route";

describe("Roleplay API integration (PostgreSQL + mocked Gemini)", () => {
  beforeAll(async () => {
    const [created] = await db
      .insert(users)
      .values({
        name: "Roleplay Test User",
        email: `test-rp-${Date.now()}@example.com`,
      })
      .returning();
    testUser = created;
  });

  afterAll(async () => {
    if (testUser?.id) {
      await db.delete(users).where(eq(users.id, testUser.id));
    }
  });

  it("rejects unknown or custom scenarios with 404", async () => {
    const res = await startSession(
      new Request("http://localhost/api/roleplay/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: "non-existent-custom-scenario" }),
      })
    );
    expect(res.status).toBe(404);
  });

  it("runs a full curated roleplay lifecycle and awards XP", async () => {
    // 1. Start curated scenario
    const startRes = await startSession(
      new Request("http://localhost/api/roleplay/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: "ja-shinkansen-transfer" }),
      })
    );
    expect(startRes.status).toBe(201);
    const { session } = await startRes.json();
    expect(session.scenarioId).toBe("ja-shinkansen-transfer");
    expect(session.messages).toHaveLength(1);

    // 2. Send a turn
    const turnRes = await sendTurn(
      new Request("http://localhost/api/roleplay/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          message: "京都に行きたいです。ホームはどこですか？",
        }),
      })
    );
    expect(turnRes.status).toBe(200);
    const turnData = await turnRes.json();
    expect(turnData.session.messages).toHaveLength(3);
    expect(turnData.xpGained).toBe(10);

    // 3. Finish & generate post-mortem
    const finishRes = await finishSession(
      new Request("http://localhost/api/roleplay/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      })
    );
    expect(finishRes.status).toBe(200);
    const finishData = await finishRes.json();
    expect(finishData.xpGained).toBe(30);
    expect(finishData.session.review.extractedGaps).toHaveLength(1);

    // 4. Verify XP and persisted session in Postgres
    const [updatedUser] = await db
      .select()
      .from(users)
      .where(eq(users.id, testUser.id));
    expect(updatedUser.xp).toBe(40);
    expect(updatedUser.totalRoleplayTurns).toBe(1);

    const [persisted] = await db
      .select()
      .from(roleplaySessions)
      .where(eq(roleplaySessions.id, session.id));
    expect(persisted.completedAt).not.toBeNull();
  });
});
