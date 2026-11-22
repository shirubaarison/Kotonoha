import { describe, expect, it } from "vitest";
import { SNS_SCENARIOS } from "@/lib/sns-scenarios";

describe("SNS / LINE scenarios", () => {
  it("provides curated Japanese LINE/SNS scenarios with multi-bubble openings", () => {
    expect(SNS_SCENARIOS.length).toBeGreaterThanOrEqual(6);
    const ids = new Set(SNS_SCENARIOS.map((s) => s.id));
    expect(ids.size).toBe(SNS_SCENARIOS.length);

    for (const sc of SNS_SCENARIOS) {
      expect(sc.title.length).toBeGreaterThan(0);
      expect(sc.partnerName.length).toBeGreaterThan(0);
      expect(sc.openingBubbles.length).toBeGreaterThanOrEqual(2);
      expect(sc.quickStamps.length).toBeGreaterThanOrEqual(3);
    }
  });
});
