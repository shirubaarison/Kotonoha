# ADR-0007: Per-User AI Credit Limits & Streaming Japanese Tutor

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Kotonoha exposes multiple Gemini-powered endpoints (chat, roleplay, writing analysis, live voice, transcription, TTS) using a shared server-side `GEMINI_API_KEY`. Without per-user spend caps, a single account could generate unbounded API bills. Additionally, the `言の葉 先生` tutor chat needed low-latency token streaming while preserving structured furigana examples, follow-up chips, and strict Japanese-only safeguards.

## Decision

1. **Centralized per-user credit caps (`src/lib/usage.ts`, `src/lib/pricing.ts`):**
   - `USER_CREDIT_LIMIT_USD` sets the default USD cap for new accounts (supports `0` to require manual approval on public deployments, defaulting to `2`).
   - `users.credit_limit_usd` (nullable `real`) overrides the env default for any individual account, managed via `pnpm credits:set <email> <usd>` and `pnpm credits:reset <email>` (`scripts/set-credits.mjs`).
   - `assertUserCreditLimit()` runs before every paid Gemini call in `src/lib/gemini.ts` and before opening the `/api/tutor` SSE stream, **failing closed** on auth failure (`401`) and returning HTTP `402 Payment Required` (`CREDIT_LIMIT_EXCEEDED`) when exhausted.
   - If a Postgres `api_usage_logs` insert fails, `recordApiUsage()` and `recordFixedCostUsage()` atomically increment a Redis micro-USD fallback counter (`credit:fallback_microusd:v1:<userId>` via `INCRBY`), which is summed into `getUserCreditUsageUsd()` and `/api/profile` so spend is never lost during DB errors.
2. **SSE token streaming with trailing metadata delimiter (`src/lib/tutor-stream.ts`):**
   - `streamJapaneseTutor()` streams plain-text explanations immediately from `ai.interactions.create({ stream: true })`, holding back a lookahead buffer so a trailing `<<<META>>>` JSON block (`examples` + `followUps`) never leaks into the UI across chunk boundaries.
   - Pre-LLM guardrails (`src/lib/tutor-guard.ts`, with Unicode NFKD + invisible/combining-character normalization) and fail-closed per-user Redis rate limiting (20 req / 5 min) run before invoking Gemini.

## Consequences

- **Positive:** Hard cost protection across every AI route; instant first-token streaming in the tutor drawer without raw JSON flicker; easy per-user credit grants for beta testers.
- **Negative:** Credit checks aggregate `api_usage_logs` per user per AI request (a lightweight indexed sum) and remain slightly approximate for concurrent in-flight requests.
