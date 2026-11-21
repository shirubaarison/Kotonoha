import crypto from "node:crypto";
import Redis from "ioredis";

export interface CachedTtsAudio {
  mimeType: string;
  dataBase64: string;
}

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

function getUpstashRestConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

async function upstashCommand<T = unknown>(
  args: Array<string | number>
): Promise<T> {
  const cfg = getUpstashRestConfig();
  if (!cfg) {
    throw new Error("Upstash REST not configured");
  }
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Upstash REST error: ${res.status}`);
  }
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  return data.result as T;
}

function getRedisClient(): Redis {
  if (!globalForRedis.redis) {
    const url = process.env.REDIS_URL || "redis://127.0.0.1:6379";
    const client = new Redis(url, {
      lazyConnect: true,
      connectTimeout: 1500,
      commandTimeout: 2000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    // Suppress unhandled error events so app degrades gracefully if Redis is down
    client.on("error", () => {});
    globalForRedis.redis = client;
  }
  return globalForRedis.redis;
}

async function redisGet(key: string): Promise<string | null> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<string | null>(["GET", key]);
    return typeof res === "string" ? res : null;
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis.get(key);
}

async function redisSetEx(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  if (getUpstashRestConfig()) {
    await upstashCommand(["SET", key, value, "EX", ttlSeconds]);
    return;
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  await redis.set(key, value, "EX", ttlSeconds);
}

async function redisIncr(key: string): Promise<number> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<number>(["INCR", key]);
    return Number(res);
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis.incr(key);
}

async function redisExpire(key: string, seconds: number): Promise<void> {
  if (getUpstashRestConfig()) {
    await upstashCommand(["EXPIRE", key, seconds]);
    return;
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  await redis.expire(key, seconds);
}

async function redisTtl(key: string): Promise<number> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<number>(["TTL", key]);
    return Number(res);
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis.ttl(key);
}

export function buildTtsCacheKey(
  model: string,
  voice: string,
  text: string
): string {
  const hash = crypto
    .createHash("sha256")
    .update(`${model}:${voice}:${text}`)
    .digest("hex");
  return `tts:v1:${hash}`;
}

export async function getCachedTts(key: string): Promise<CachedTtsAudio | null> {
  try {
    const raw = await redisGet(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedTtsAudio;
    if (parsed?.dataBase64 && parsed?.mimeType) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function setCachedTts(
  key: string,
  value: CachedTtsAudio,
  ttlSeconds = 60 * 60 * 24 * 30 // 30 days
): Promise<void> {
  try {
    await redisSetEx(key, JSON.stringify(value), ttlSeconds);
  } catch {
    // Graceful degradation if Redis is unavailable
  }
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await redisGet(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds = 60 * 60 * 24 * 30
): Promise<void> {
  try {
    await redisSetEx(key, JSON.stringify(value), ttlSeconds);
  } catch {
    // Graceful degradation if Redis is unavailable
  }
}

const memoryRateLimits = new Map<string, { count: number; resetAt: number }>();

/**
 * Fixed-window per-key rate limiter backed by Redis (Upstash REST or ioredis)
 * with an in-memory fallback.
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSec: number }> {
  try {
    const count = await redisIncr(key);
    if (count === 1) {
      await redisExpire(key, windowSeconds);
    }
    const ttl = await redisTtl(key);
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSec: ttl > 0 ? ttl : windowSeconds,
    };
  } catch {
    const now = Date.now();
    const existing = memoryRateLimits.get(key);
    if (!existing || existing.resetAt <= now) {
      memoryRateLimits.set(key, {
        count: 1,
        resetAt: now + windowSeconds * 1000,
      });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        retryAfterSec: windowSeconds,
      };
    }
    existing.count += 1;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000)
    );
    return {
      allowed: existing.count <= limit,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSec,
    };
  }
}
