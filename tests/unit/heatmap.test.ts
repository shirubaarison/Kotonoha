import { describe, expect, it } from "vitest";
import { buildHeatmapGrid, computeIntensityLevel } from "@/lib/heatmap";

describe("streak heatmap", () => {
  it("maps XP amounts to 0-4 intensity levels", () => {
    expect(computeIntensityLevel(0)).toBe(0);
    expect(computeIntensityLevel(15)).toBe(1);
    expect(computeIntensityLevel(45)).toBe(2);
    expect(computeIntensityLevel(120)).toBe(3);
    expect(computeIntensityLevel(200)).toBe(4);
  });

  it("computes active days, current streak, and longest streak accurately", () => {
    const today = new Date("2026-11-22T12:00:00Z");
    const grid = buildHeatmapGrid(
      [
        // Older 4-day streak
        { date: "2026-11-01", xp: 20, count: 1 },
        { date: "2026-11-02", xp: 50, count: 2 },
        { date: "2026-11-03", xp: 90, count: 3 },
        { date: "2026-11-04", xp: 180, count: 5 },
        // Current 3-day streak ending today
        { date: "2026-11-20", xp: 30, count: 1 },
        { date: "2026-11-21", xp: 40, count: 2 },
        { date: "2026-11-22", xp: 60, count: 2 },
      ],
      26,
      today
    );

    expect(grid.columns).toHaveLength(26);
    expect(grid.columns[0]).toHaveLength(7);
    expect(grid.activeDays).toBe(7);
    expect(grid.longestStreak).toBe(4);
    expect(grid.currentStreak).toBe(3);
    expect(grid.totalXp).toBe(470);
  });

  it("keeps current streak alive when user was active yesterday but not yet today", () => {
    const today = new Date("2026-11-22T12:00:00Z");
    const grid = buildHeatmapGrid(
      [
        { date: "2026-11-20", xp: 25, count: 1 },
        { date: "2026-11-21", xp: 35, count: 1 },
      ],
      12,
      today
    );

    expect(grid.currentStreak).toBe(2);
    expect(grid.longestStreak).toBe(2);
  });
});
