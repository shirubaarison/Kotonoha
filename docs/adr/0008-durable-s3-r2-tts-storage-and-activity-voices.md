# ADR-0008: Private S3/R2 Durable TTS Storage & Activity-Driven Voices

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Redis LRU caching avoids repeated Gemini TTS calls in the short term, but audio is lost on Redis eviction or restart and consumes Redis RAM. In addition, asking learners to configure both a personal voice and a separate "partner voice" in Profile made every roleplay character (boss, friend, izakaya staff, doctor) sound identical.

## Decision

1. **Two-tier TTS cache (`src/lib/tts.ts`, `src/lib/s3.ts`):**
   - Lookup order: **Redis (hot)** → **Private S3 / Cloudflare R2 (durable)** → **Gemini TTS (write-through to both)**.
   - Object keys are deterministic, content-addressed, and traversal-proof: `tts/v1/<model>/<voice>/<sha256(cleanText)>.wav`.
   - Buckets stay strictly private (Block Public Access ON, HTTPS-only, encrypted at rest); audio is served only through authenticated `POST /api/tts` with `Cache-Control: private`, a `GEMINI_VOICES` allowlist, and a 60 req / 5 min per-user rate limit.
   - Optional Terraform IaC for AWS S3 + least-privilege IAM lives in `infra/terraform/s3-tts/`.
2. **Opt-out background pre-generation (`users.pregenerate_audio`):**
   - AI routes schedule `prewarmTtsBatch()` via Next.js `after()` when `S3_BUCKET` is configured and `users.pregenerate_audio` is `true`, toggleable in Profile's Token & Cost Usage card.
3. **Activity-driven character voices (`src/lib/scenarios.ts`, `src/lib/live-topics.ts`):**
   - Users configure only one personal voice (`users.tts_voice`) for shadowing/SRS/notes/tutor.
   - Every curated roleplay scenario and live topic specifies a character-matched Gemini voice (with `resolveRoleplayPartnerVoice()` inferring an appropriate voice for custom scenarios).

## Consequences

- **Positive:** Synthesized Japanese audio is persisted permanently at minimal storage cost (and \$0 egress on Cloudflare R2); conversations feel far more lifelike with distinct character voices; users can disable pre-generation to minimize TTS spend.
- **Negative:** Requires configuring S3/R2 env vars for durable persistence (gracefully falls back to Redis-only when `S3_BUCKET` is unset).
