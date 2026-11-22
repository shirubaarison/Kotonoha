# ADR-0009: Google OAuth-Only Auth & Serverless Vercel Infrastructure

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Deploying Kotonoha publicly on Vercel without a custom email domain made transactional email verification (Resend/SES) impractical for arbitrary user signups, while local Docker PostgreSQL and TCP Redis needed serverless-friendly cloud equivalents.

## Decision

1. **Google OAuth only (`src/lib/better-auth.ts`, `src/components/AuthForm.tsx`):**
   - Disabled email/password auth (`emailAndPassword.enabled = false`) and simplified `/login` to Google Sign-In only, leveraging Google's verified email identities with zero mail infrastructure or password reset flows.
2. **Serverless-ready database & cache (`src/db/index.ts`, `src/lib/redis.ts`):**
   - Runtime PostgreSQL prefers `DATABASE_URL_POOLED` (Neon pgbouncer, `max: 5` pooled connections reused across warm invocations, normalizing `sslmode=require` to `verify-full`), while `drizzle.config.ts` uses direct `DATABASE_URL` with versioned SQL migrations in `drizzle/` (`pnpm db:generate` / `pnpm db:migrate`).
   - Redis automatically uses **Upstash Redis REST** over HTTP `fetch()` when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, falling back to `ioredis` (`REDIS_URL`) for local Docker development.

## Consequences

- **Positive:** Zero-friction verified sign-in without maintaining a custom email domain; cold-start-friendly HTTP Redis and pooled Postgres on Vercel Hobby; reproducible schema history in Git.
- **Negative:** Users without a Google account cannot sign in (though `/blog` remains publicly readable without an account).
