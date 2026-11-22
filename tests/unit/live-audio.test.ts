import { describe, expect, it } from "vitest";
import {
  base64ToPcm16,
  computeRmsLevel,
  downsampleTo16kPcm,
  pcm16ToBase64,
  pcm16ToFloat32,
} from "@/lib/live-audio";
import {
  buildLiveSystemInstruction,
  LIVE_TOPICS,
  LIVE_VOICES,
} from "@/lib/live-topics";

describe("live-audio PCM utilities", () => {
  it("downsamples 48kHz float32 audio to 16kHz Int16 PCM", () => {
    const input = new Float32Array(4800);
    for (let i = 0; i < input.length; i++) {
      input[i] = Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5;
    }
    const pcm = downsampleTo16kPcm(input, 48000);
    expect(pcm.length).toBe(1600);
    // Peak amplitude around 0.5 * 32767 ~= 16383
    const maxAbs = Math.max(...Array.from(pcm, (v) => Math.abs(v)));
    expect(maxAbs).toBeGreaterThan(15000);
    expect(maxAbs).toBeLessThanOrEqual(17000);
  });

  it("round-trips PCM16 <-> base64 <-> float32 accurately", () => {
    const original = new Int16Array([0, 16384, -16384, 32767, -32768, 1234]);
    const b64 = pcm16ToBase64(original);
    const decoded = base64ToPcm16(b64);
    expect(Array.from(decoded)).toEqual(Array.from(original));

    const floats = pcm16ToFloat32(decoded);
    expect(floats[0]).toBe(0);
    expect(floats[1]).toBeCloseTo(0.5, 3);
    expect(floats[2]).toBeCloseTo(-0.5, 3);
  });

  it("computes bounded RMS speech level", () => {
    expect(computeRmsLevel(new Float32Array(0))).toBe(0);
    expect(computeRmsLevel(new Float32Array([0, 0, 0, 0]))).toBe(0);
    const loud = computeRmsLevel(new Float32Array([0.8, -0.8, 0.8, -0.8]));
    expect(loud).toBe(1);
    const quiet = computeRmsLevel(new Float32Array([0.05, -0.05, 0.05, -0.05]));
    expect(quiet).toBeGreaterThan(0.1);
    expect(quiet).toBeLessThan(0.5);
  });
});

describe("live-topics", () => {
  it("exposes curated Japanese topics and valid voices", () => {
    expect(LIVE_TOPICS.length).toBeGreaterThanOrEqual(5);
    expect(LIVE_VOICES.length).toBeGreaterThanOrEqual(4);
    for (const topic of LIVE_TOPICS) {
      expect(topic.title.length).toBeGreaterThan(0);
      expect(topic.partnerRole.length).toBeGreaterThan(0);
    }
  });

  it("builds a Japanese-only system instruction respecting register", () => {
    const prompt = buildLiveSystemInstruction({
      title: "今日の雑談",
      partnerRole: "友達",
      setting: "カフェ",
      userGoal: "楽しく話す",
      register: "keigo",
    });
    expect(prompt).toContain("今日の雑談");
    expect(prompt).toContain("敬語");
    expect(prompt).toContain("Speak ONLY in natural, idiomatic Japanese");
  });
});
