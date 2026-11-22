import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { srsCards, srsReviews, users, type UserRow } from "@/db/schema";

let testUser: UserRow;
const memCache = new Map<string, { mimeType: string; dataBase64: string }>();
const synthesizeMock = vi.fn();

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
    synthesizeSpeech: (...args: unknown[]) => synthesizeMock(...args),
  };
});

vi.mock("@/lib/redis", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/redis")>();
  return {
    ...actual,
    getCachedTts: async (key: string) => memCache.get(key) ?? null,
    setCachedTts: async (
      key: string,
      value: { mimeType: string; dataBase64: string }
    ) => {
      memCache.set(key, value);
    },
  };
});

import { POST as createCard, GET as listCards } from "@/app/api/srs/cards/route";
import { DELETE as deleteCard } from "@/app/api/srs/cards/[id]/route";
import { POST as reviewCard } from "@/app/api/srs/review/route";
import { POST as synthesizeTts } from "@/app/api/tts/route";
import { GET as listSpeakers } from "@/app/api/tts/speakers/route";

describe("SRS & Gemini TTS (with Redis cache) integration", () => {
  beforeAll(async () => {
    const [created] = await db
      .insert(users)
      .values({
        name: "SRS Test User",
        email: `test-srs-${Date.now()}@example.com`,
        ttsVoice: "Kore",
      })
      .returning();
    testUser = created;
  });

  afterEach(() => {
    memCache.clear();
    synthesizeMock.mockReset();
  });

  afterAll(async () => {
    if (testUser?.id) {
      await db.delete(users).where(eq(users.id, testUser.id));
    }
  });

  it("creates, reviews (FSRS commit + XP), and deletes an SRS card in Postgres", async () => {
    const createRes = await createCard(
      new Request("http://localhost/api/srs/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          register: "teineigo",
          userAttempt: "ホームはどこですか",
          naturalExpression: "何番線でしょうか",
          furigana: "{何番線|なんばんせん}でしょうか",
          meaning: "Which platform is it?",
          usageNote: "Polite station phrasing",
          errorTag: "natural-collocation",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { card } = await createRes.json();
    expect(card.reps).toBe(0);

    const listRes = await listCards();
    const listData = await listRes.json();
    expect(listData.allCards.some((c: { id: string }) => c.id === card.id)).toBe(true);

    // Commit FSRS review
    const commitRes = await reviewCard(
      new Request("http://localhost/api/srs/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "commit",
          cardId: card.id,
          exercisePrompt: "Ask a JR attendant which track the Kyoto train leaves from.",
          userResponse: "すみません、京都行きは何番線でしょうか？",
          rating: "good",
          passed: true,
          aiFeedback: "Spot-on natural phrasing!",
          betterVersion: "すみません、京都行きは何番線でしょうか？",
        }),
      })
    );
    expect(commitRes.status).toBe(200);
    const commitData = await commitRes.json();
    expect(commitData.card.reps).toBe(1);
    expect(commitData.xpGained).toBe(15);

    const reviews = await db
      .select()
      .from(srsReviews)
      .where(eq(srsReviews.cardId, card.id));
    expect(reviews).toHaveLength(1);

    // Delete card
    const delRes = await deleteCard(
      new Request(`http://localhost/api/srs/cards/${card.id}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: card.id }) }
    );
    expect(delRes.status).toBe(200);

    const remaining = await db
      .select()
      .from(srsCards)
      .where(eq(srsCards.id, card.id));
    expect(remaining).toHaveLength(0);
  });

  it("lists Gemini voices, synthesizes on cache MISS, and serves instantly on cache HIT", async () => {
    const spRes = await listSpeakers();
    const spData = await spRes.json();
    expect(spData.available).toBe(true);
    expect(spData.speakers.some((s: { id: string }) => s.id === "Kore")).toBe(true);

    const fakeWavBase64 = Buffer.from([82, 73, 70, 70, 1, 2, 3, 4]).toString("base64");
    synthesizeMock.mockResolvedValue({
      mimeType: "audio/wav",
      dataBase64: fakeWavBase64,
    });

    // First call -> MISS, invokes Gemini TTS
    const res1 = await synthesizeTts(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "{日本語|にほんご}のテスト" }),
      })
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get("Content-Type")).toBe("audio/wav");
    expect(res1.headers.get("X-TTS-Cache")).toBe("MISS");
    expect(synthesizeMock).toHaveBeenCalledTimes(1);
    // Furigana markup stripped before sending to Gemini TTS
    expect(synthesizeMock).toHaveBeenCalledWith({
      text: "日本語のテスト",
      voice: "Kore",
    });

    // Second call -> HIT from Redis cache, does NOT call Gemini again
    const res2 = await synthesizeTts(
      new Request("http://localhost/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "日本語のテスト" }),
      })
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get("X-TTS-Cache")).toBe("HIT-REDIS");
    expect(synthesizeMock).toHaveBeenCalledTimes(1);
    const buf = await res2.arrayBuffer();
    expect(buf.byteLength).toBe(8);
  });
});
