import { afterEach, describe, expect, it } from "vitest";
import { buildTtsS3Key, isS3Configured } from "@/lib/s3";
import { resolveSafeTtsVoice } from "@/lib/tts";

describe("S3 TTS storage helpers", () => {
  const originalBucket = process.env.S3_BUCKET;
  const originalPrefix = process.env.S3_TTS_PREFIX;

  afterEach(() => {
    if (originalBucket === undefined) {
      delete process.env.S3_BUCKET;
    } else {
      process.env.S3_BUCKET = originalBucket;
    }
    if (originalPrefix === undefined) {
      delete process.env.S3_TTS_PREFIX;
    } else {
      process.env.S3_TTS_PREFIX = originalPrefix;
    }
  });

  it("detects S3 configuration from S3_BUCKET", () => {
    delete process.env.S3_BUCKET;
    expect(isS3Configured()).toBe(false);

    process.env.S3_BUCKET = "kotonoha-tts-prod";
    expect(isS3Configured()).toBe(true);
  });

  it("builds deterministic, traversal-proof content-addressed S3 keys", () => {
    delete process.env.S3_TTS_PREFIX;
    const key1 = buildTtsS3Key({
      model: "gemini-3.8-flash-lite-tts",
      voice: "Kore",
      text: "おはようございます",
    });
    const key2 = buildTtsS3Key({
      model: "gemini-3.8-flash-lite-tts",
      voice: "Kore",
      text: "  おはようございます  ",
    });

    expect(key1).toBe(key2);
    expect(key1).toMatch(
      /^tts\/v1\/gemini-3\.8-flash-lite-tts\/Kore\/[a-f0-9]{64}\.wav$/
    );

    const malicious = buildTtsS3Key({
      model: "../../etc/passwd",
      voice: "../admin/secret",
      text: "テスト",
    });
    expect(malicious).not.toContain("..");
    expect(malicious.startsWith("tts/v1/")).toBe(true);
    expect(malicious.split("/")).toHaveLength(5);
  });

  it("restricts TTS voices to the GEMINI_VOICES allowlist", () => {
    expect(resolveSafeTtsVoice("Kore")).toBe("Kore");
    expect(resolveSafeTtsVoice("Aoede")).toBe("Aoede");
    expect(resolveSafeTtsVoice("../evil")).toBe("Kore");
    expect(resolveSafeTtsVoice("unknown-voice")).toBe("Kore");
    expect(resolveSafeTtsVoice(undefined)).toBe("Kore");
  });
});
