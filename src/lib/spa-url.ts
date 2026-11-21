/**
 * Lightweight SPA URL synchronization helpers.
 * Uses History API directly so URL updates are instant with zero Next.js page reload,
 * while supporting browser Back/Forward (popstate) and direct bookmark/refresh URLs.
 */

export function getUrlParam(key: string): string | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get(key);
}

function buildNextUrl(params: Record<string, string | null | undefined>): string {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, value);
    }
  }
  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
}

export function pushUrlParams(
  params: Record<string, string | null | undefined>
): void {
  if (typeof window === "undefined") return;
  const next = buildNextUrl(params);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.pushState(null, "", next);
  }
}

export function replaceUrlParams(
  params: Record<string, string | null | undefined>
): void {
  if (typeof window === "undefined") return;
  const next = buildNextUrl(params);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState(null, "", next);
  }
}
