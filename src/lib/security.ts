const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  // Must start with "/" and never "//", "/\", or contain control characters / backslashes
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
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
  const cleaned = value.replace(/\t/g, " ").replace(/\r?\n/g, " ");
  if (/^[=+\-@]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

/**
 * Extracts a best-effort client IP for rate limiting public endpoints.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}
