import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, xpEvents, type UserRow } from "@/db/schema";
import { awardXp } from "@/lib/progress";

let testUser: UserRow;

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

import { GET as getProfile, PATCH as patchProfile } from "@/app/api/profile/route";

describe("Profile & XP integration (PostgreSQL)", () => {
  beforeAll(async () => {
    const [created] = await db
      .insert(users)
      .values({
        name: "Integration Test User",
        email: `test-profile-${Date.now()}@example.com`,
        showFurigana: true,
        defaultRegister: "teineigo",
        ttsVoice: "Kore",
      })
      .returning();
    testUser = created;
  });

  afterAll(async () => {
    if (testUser?.id) {
      await db.delete(users).where(eq(users.id, testUser.id));
    }
  });

  it("loads and updates Furigana, register, and TTS voice in Postgres", async () => {
    const getRes = await getProfile();
    expect(getRes.status).toBe(200);
    const initial = await getRes.json();
    expect(initial.user.showFurigana).toBe(true);
    expect(initial.levelInfo.level).toBe(1);

    const patchRes = await patchProfile(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          showFurigana: false,
          defaultRegister: "keigo",
          ttsVoice: "Aoede",
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    const updated = await patchRes.json();
    expect(updated.user.showFurigana).toBe(false);
    expect(updated.user.defaultRegister).toBe("keigo");
    expect(updated.user.ttsVoice).toBe("Aoede");

    // Re-read from DB to confirm persistence
    const [row] = await db.select().from(users).where(eq(users.id, testUser.id));
    expect(row.showFurigana).toBe(false);
    expect(row.ttsVoice).toBe("Aoede");
  });

  it("awards XP, tracks streak & chars, and logs xp_events", async () => {
    const afterAward = await awardXp({
      userId: testUser.id,
      kind: "write",
      amount: 120,
      label: "テストライティング",
      charsAdded: 85,
      entriesAdded: 1,
    });

    expect(afterAward?.xp).toBe(120);
    expect(afterAward?.streakDays).toBe(1);
    expect(afterAward?.totalCharsWritten).toBe(85);
    expect(afterAward?.totalEntries).toBe(1);

    const events = await db
      .select()
      .from(xpEvents)
      .where(eq(xpEvents.userId, testUser.id));
    expect(events).toHaveLength(1);
    expect(events[0].amount).toBe(120);

    const profileRes = await getProfile();
    const data = await profileRes.json();
    expect(data.levelInfo.level).toBe(2);
    expect(data.levelInfo.currentLevelXp).toBe(20);
  });
});
