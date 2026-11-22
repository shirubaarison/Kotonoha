# ADR-0001: Next.js App Router & Proxy Auth Boundary

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Kotonoha combines public, SEO-friendly pages (the landing page at `/` and `/welcome`, and the Japanese reading blog at `/blog`) with private, AI-backed study studios (`/live`, `/chat`, `/practice`, `/review`, `/notes`, `/history`, `/profile`) that incur Gemini API costs and store user data in PostgreSQL.

We needed a single full-stack framework with server-rendered pages, colocated API routes, and a fast authentication boundary that prevents unauthenticated access to protected studios without causing UI layout flashes on public pages.

## Decision

1. Use **Next.js 16 App Router** with React 19 and Tailwind CSS v4.
2. Enforce coarse-grained route protection in `src/proxy.ts` using Better Auth's `getSessionCookie(request)`:
   - Allowlist public paths (`/`, `/welcome`, `/login`, `/blog`, `/api/auth/*`, `/api/dictionary`, static assets).
   - Redirect unauthenticated page requests to `/login?next=<path>` and return `401` for protected `/api/*` routes.
3. Perform authoritative session verification inside Server Components (`src/app/layout.tsx`, `src/app/page.tsx`) and API route handlers (`requireUser()` in `src/lib/auth.ts`).
4. Render `LandingPage` at `/` for signed-out visitors and `RoleplayStudio` at `/` for signed-in users, passing `initialSignedIn` from `RootLayout` to `AppShell` to prevent sidebar hydration flashes.

## Consequences

- **Positive:** Single deployable unit; zero sidebar flash on the landing page; unauthenticated requests to paid AI routes are rejected before hitting Gemini.
- **Negative:** `RootLayout` reads request headers to resolve `initialSignedIn`, making layout rendering dynamic per request rather than statically cached at the CDN edge.
