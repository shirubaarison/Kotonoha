import { describe, expect, it } from "vitest";
import { levelFromXp } from "@/lib/progress";

describe("levelFromXp", () => {
  it("starts at level 1 with 0 XP", () => {
    expect(levelFromXp(0)).toEqual({
      level: 1,
      currentLevelXp: 0,
      nextLevelXp: 100,
      pct: 0,
    });
  });

  it("stays at level 1 until 100 XP, then levels up", () => {
    expect(levelFromXp(99)).toEqual({
      level: 1,
      currentLevelXp: 99,
      nextLevelXp: 100,
      pct: 99,
    });
    expect(levelFromXp(100)).toEqual({
      level: 2,
      currentLevelXp: 0,
      nextLevelXp: 100,
      pct: 0,
    });
    expect(levelFromXp(245)).toEqual({
      level: 3,
      currentLevelXp: 45,
      nextLevelXp: 100,
      pct: 45,
    });
  });

  it("clamps negative XP to 0", () => {
    expect(levelFromXp(-50).level).toBe(1);
    expect(levelFromXp(-50).pct).toBe(0);
  });
});
