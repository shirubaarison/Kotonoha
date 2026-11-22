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

async function redisGetDel(key: string): Promise<string | null> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<string | null>(["GETDEL", key]);
    return typeof res === "string" ? res : null;
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis.getdel(key);
}

async function redisIncrBy(key: string, delta: number): Promise<number> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<number>(["INCRBY", key, delta]);
    return Number(res);
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  return redis.incrby(key, delta);
}

async function redisSetNxEx(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<boolean> {
  if (getUpstashRestConfig()) {
    const res = await upstashCommand<string | null>([
      "SET",
      key,
      value,
      "NX",
      "EX",
      ttlSeconds,
    ]);
    return res === "OK";
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  const res = await redis.set(key, value, "EX", ttlSeconds, "NX");
  return res === "OK";
}

async function redisDel(key: string): Promise<void> {
  if (getUpstashRestConfig()) {
    await upstashCommand(["DEL", key]);
    return;
  }
  const redis = getRedisClient();
  if (redis.status === "wait") {
    await redis.connect();
  }
  await redis.del(key);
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

const memoryEphemeralStore = new Map<string, { raw: string; expiresAt: number }>();
const memoryLocks = new Map<string, number>();
const memoryCounters = new Map<string, number>();

export async function getEphemeralJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await redisGet(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    const entry = memoryEphemeralStore.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      memoryEphemeralStore.delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.raw) as T;
    } catch {
      return null;
    }
  }
}

export async function acquireLockOnce(
  key: string,
  ttlSeconds: number
): Promise<boolean> {
  try {
    return await redisSetNxEx(key, "1", ttlSeconds);
  } catch {
    const now = Date.now();
    const existing = memoryLocks.get(key);
    if (existing && existing > now) return false;
    memoryLocks.set(key, now + ttlSeconds * 1000);
    return true;
  }
}

export async function deleteEphemeralKey(key: string): Promise<void> {
  try {
    await redisDel(key);
  } catch {
    // Fall through to in-memory cleanup
  }
  memoryEphemeralStore.delete(key);
  memoryLocks.delete(key);
}

/**
 * Atomically increments an integer counter via Redis `INCRBY` (with an
 * in-memory fallback), used for fallback credit-spend accounting when Postgres
 * usage inserts fail.
 */
export async function incrementCounterBy(
  key: string,
  delta: number
): Promise<number> {
  const safeDelta = Math.trunc(Number.isFinite(delta) ? delta : 0);
  if (safeDelta <= 0) {
    return getCounterValue(key);
  }
  try {
    return await redisIncrBy(key, safeDelta);
  } catch {
    const next = (memoryCounters.get(key) ?? 0) + safeDelta;
    memoryCounters.set(key, next);
    return next;
  }
}

/**
 * Reads an integer counter stored via `incrementCounterBy` (Redis + in-memory fallback).
 */
export async function getCounterValue(key: string): Promise<number> {
  try {
    const raw = await redisGet(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return memoryCounters.get(key) ?? 0;
  }
}

/**
 * Stores a short-lived JSON payload in Redis with an in-memory fallback.
 * Used for single-use server-side session nonces (e.g. Live Voice sessions).
 */
export async function setEphemeralJson(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const raw = JSON.stringify(value);
  try {
    await redisSetEx(key, raw, ttlSeconds);
  } catch {
    memoryEphemeralStore.set(key, {
      raw,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }
}

/**
 * Atomically retrieves and deletes a single-use JSON payload via Redis `GETDEL`
 * (or synchronous Map get+delete fallback), preventing replay/race conditions.
 */
export async function consumeEphemeralJsonOnce<T>(key: string): Promise<T | null> {
  try {
    const raw = await redisGetDel(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    const entry = memoryEphemeralStore.get(key);
    memoryEphemeralStore.delete(key);
    if (!entry || entry.expiresAt <= Date.now()) return null;
    try {
      return JSON.parse(entry.raw) as T;
    } catch {
      return null;
    }
  }
}

/**
 * Fixed-window per-key rate limiter backed strictly by Redis (Upstash REST or ioredis).
 * Fails closed if Redis is unavailable instead of falling back to a per-process Map
 * that can be bypassed across serverless instances.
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
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: windowSeconds,
    };
  }
}
