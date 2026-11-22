import { z } from "zod";
import type { UserRow } from "@/db/schema";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/flac",
  "audio/aac",
  "audio/m4a",
  "audio/x-m4a",
]);

const INTERNAL_ERROR_LEAK_RE =
  /(postgres|postgresql:\/\/|rediss?:\/\/|drizzle|relation\s+"|column\s+"|duplicate key|violates\s+|syntax error at|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|sslmode|neondb|upstash|r2\.cloudflarestorage|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|Bearer\s+\S+|x-goog-api-key|\/(?:home|var|etc|app|Users)\/|[A-Za-z]:\\|\bat\s+\S+\s+\(|SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+.+\s+SET|DELETE\s+FROM)/i;

/**
 * Validates that a route parameter is a strict RFC 4122 UUID.
 */
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Prevents Open Redirect (OWASP A01 / CWE-601) by allowing only safe same-origin
 * relative paths starting with a single `/`.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "http://kotonoha.local");
    if (parsed.origin !== "http://kotonoha.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Neutralizes spreadsheet/CSV/TSV formula injection (OWASP A03 / CWE-1236)
 * by prefixing leading formula trigger characters (`=`, `+`, `-`, `@`) with `'`.
 */
export function neutralizeFormulaCell(value: string): string {
  const cleaned = value
    .replace(/\t/g, " ")
    .replace(/\r\n|\r|\n|\u2028|\u2029/g, " ");
  if (/^[\s\u00a0\u200b-\u200f\ufeff]*[=+\-@|]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

/**
 * Allowlists the Anki export `source` parameter to prevent Content-Disposition
 * header/filename injection.
 */
export function sanitizeAnkiSource(
  raw: string | null | undefined
): "all" | "srs" | "notes" {
  if (raw === "srs" || raw === "notes" || raw === "all") {
    return raw;
  }
  return "all";
}

/**
 * Validates uploaded audio MIME types (stripping codec parameters like `;codecs=opus`).
 */
export function isAllowedAudioMime(rawMime: string | null | undefined): boolean {
  if (!rawMime) return false;
  const base = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  return ALLOWED_AUDIO_MIMES.has(base);
}

/**
 * Strips internal auth/system columns before returning a user object to the client.
 */
export function serializePublicUser(
  user: UserRow
): Omit<UserRow, "authUserId" | "googleId" | "isLocalDefault"> {
  const { authUserId: _a, googleId: _g, isLocalDefault: _l, ...safe } = user;
  return safe;
}

/**
 * Prevents leaking internal database, connection, credential, or SQL details
 * in API error responses while keeping user-facing Zod validation feedback.
 */
export function safeErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof z.ZodError) {
    const first = err.issues[0];
    return first?.message ? `Invalid input: ${first.message}` : "Invalid request payload";
  }
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (!msg || msg.length > 240 || INTERNAL_ERROR_LEAK_RE.test(msg)) {
      return fallback;
    }
    return msg;
  }
  return fallback;
}

const SAFE_IP_RE = /^[0-9a-fA-F.:]{1,64}$/;

function isSafeIpLiteral(value: string | undefined): value is string {
  if (!value || !SAFE_IP_RE.test(value)) return false;
  if (!/[0-9a-fA-F]/.test(value)) return false;
  if (value.includes("..") || value.includes(":::")) return false;
  return true;
}

/**
 * Extracts a sanitized client IP for rate limiting public endpoints,
 * preventing oversized or malformed X-Forwarded-For values from polluting Redis keys.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (isSafeIpLiteral(first)) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (isSafeIpLiteral(realIp)) return realIp;
  return "unknown";
}
