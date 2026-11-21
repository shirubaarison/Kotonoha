import crypto from "node:crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export interface S3TtsPayload {
  mimeType: string;
  dataBase64: string;
}

const DEFAULT_TTS_PREFIX = "tts/v1";
const ALLOWED_MIME_TYPES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/webm",
  "audio/pcm",
]);

let cachedClient: S3Client | null | undefined;
let cachedConfigKey: string | null = null;

function sanitizeSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

function sanitizePrefix(raw: string | undefined): string {
  const parts = (raw || DEFAULT_TTS_PREFIX)
    .split("/")
    .map((seg) => sanitizeSegment(seg, ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join("/") : DEFAULT_TTS_PREFIX;
}

function validateEndpoint(raw: string | undefined): string | undefined {
  if (!raw?.trim()) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new Error("Invalid S3_ENDPOINT URL");
  }

  const isLocal =
    parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "::1";

  if (parsed.protocol !== "https:" && !(isLocal && parsed.protocol === "http:")) {
    throw new Error("S3_ENDPOINT must use https:// (or http://localhost for dev)");
  }

  return parsed.toString().replace(/\/$/, "");
}

export function getS3Bucket(): string | null {
  const bucket = process.env.S3_BUCKET?.trim();
  return bucket ? bucket : null;
}

export function isS3Configured(): boolean {
  return Boolean(getS3Bucket());
}

/**
 * Deterministic, traversal-proof, content-addressed S3 object key:
 * `tts/v1/<model>/<voice>/<sha256(text)>.wav`
 */
export function buildTtsS3Key(opts: {
  model: string;
  voice: string;
  text: string;
}): string {
  const prefix = sanitizePrefix(process.env.S3_TTS_PREFIX);
  const safeModel = sanitizeSegment(opts.model, "tts-model");
  const safeVoice = sanitizeSegment(opts.voice, "Kore");
  const hash = crypto
    .createHash("sha256")
    .update(opts.text.trim())
    .digest("hex");
  return `${prefix}/${safeModel}/${safeVoice}/${hash}.wav`;
}

function getS3Client(): S3Client | null {
  const bucket = getS3Bucket();
  if (!bucket) return null;

  const region = process.env.S3_REGION?.trim() || "us-east-1";
  const endpoint = validateEndpoint(process.env.S3_ENDPOINT);
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  const configKey = `${bucket}|${region}|${endpoint ?? ""}|${forcePathStyle}|${accessKeyId ?? ""}`;
  if (cachedClient && cachedConfigKey === configKey) {
    return cachedClient;
  }

  cachedClient = new S3Client({
    region,
    ...(endpoint
      ? {
          endpoint,
          // Compatibility with Cloudflare R2 & S3-compatible providers on AWS SDK v3.729+
          requestChecksumCalculation: "WHEN_REQUIRED",
          responseChecksumValidation: "WHEN_REQUIRED",
        }
      : {}),
    forcePathStyle,
    ...(accessKeyId && secretAccessKey
      ? { credentials: { accessKeyId, secretAccessKey } }
      : {}),
  });
  cachedConfigKey = configKey;
  return cachedClient;
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.Code === "NoSuchKey" ||
    e.$metadata?.httpStatusCode === 404
  );
}

export async function getTtsFromS3(key: string): Promise<S3TtsPayload | null> {
  const bucket = getS3Bucket();
  const client = getS3Client();
  if (!bucket || !client) return null;

  try {
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
    if (!res.Body) return null;

    const bytes = await res.Body.transformToByteArray();
    if (!bytes.byteLength) return null;

    const rawMime = (res.ContentType || "audio/wav").split(";")[0].trim().toLowerCase();
    const mimeType = ALLOWED_MIME_TYPES.has(rawMime) ? rawMime : "audio/wav";

    return {
      mimeType,
      dataBase64: Buffer.from(bytes).toString("base64"),
    };
  } catch (err) {
    if (isNotFoundError(err)) {
      return null;
    }
    // Non-fatal: fall through to Gemini TTS if S3 is temporarily unreachable
    return null;
  }
}

export async function putTtsToS3(
  key: string,
  payload: S3TtsPayload
): Promise<boolean> {
  const bucket = getS3Bucket();
  const client = getS3Client();
  if (!bucket || !client) return false;

  try {
    const rawMime = payload.mimeType.split(";")[0].trim().toLowerCase();
    const contentType = ALLOWED_MIME_TYPES.has(rawMime) ? rawMime : "audio/wav";
    const body = Buffer.from(payload.dataBase64, "base64");

    const isR2 = Boolean(
      process.env.S3_ENDPOINT?.includes(".r2.cloudflarestorage.com")
    );

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: "private, max-age=31536000, immutable",
        // AWS S3: enforce SSE-S3 (AES256). Cloudflare R2 encrypts at rest automatically.
        ...(process.env.S3_DISABLE_SSE === "true" || isR2
          ? {}
          : { ServerSideEncryption: "AES256" }),
      })
    );
    return true;
  } catch {
    // Non-fatal: still return synthesized audio to the user
    return false;
  }
}
