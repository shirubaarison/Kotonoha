import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CURATED_SCENARIOS } from "@/lib/scenarios";
import { REGISTERS } from "@/lib/schemas";

describe("CURATED_SCENARIOS", () => {
  const validJaRegisters = new Set(REGISTERS.ja.map((r) => r.id));

  it("contains at least 10 curated Japanese scenarios with unique IDs", () => {
    expect(CURATED_SCENARIOS.length).toBeGreaterThanOrEqual(10);
    const ids = CURATED_SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has valid Japanese registers, opening lines, and existing poster images", () => {
    for (const s of CURATED_SCENARIOS) {
      expect(s.language).toBe("ja");
      expect(validJaRegisters.has(s.register)).toBe(true);
      expect(s.openingLine.trim().length).toBeGreaterThan(0);
      expect(s.userGoal.trim().length).toBeGreaterThan(0);

      const diskPath = path.join(process.cwd(), "public", s.image.replace(/^\//, ""));
      expect(fs.existsSync(diskPath), `Missing image: ${diskPath}`).toBe(true);
    }
  });
});
