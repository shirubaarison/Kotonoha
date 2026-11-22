# Kotonoha Documentation

System documentation and Architecture Decision Records (ADRs) for **言の葉 — Kotonoha**.

## System Docs

- [Architecture](architecture.md) — High-level topology, request flows, Gemini model routing, and UI architecture.
- [Data Model](data-model.md) — PostgreSQL (Drizzle ORM) tables, JSONB structures, and Redis cache keys.
- [API Reference](api.md) — Route inventory, authentication boundaries, and response contracts.

## Architecture Decision Records

See [adr/README.md](adr/README.md) for the full ADR index:

- [ADR-0001: Next.js App Router & Proxy Auth Boundary](adr/0001-nextjs-app-router-and-proxy-auth.md)
- [ADR-0002: Self-Hosted Better Auth with Domain User Sync](adr/0002-better-auth-with-domain-user-sync.md)
- [ADR-0003: Specialized Gemini Model Routing & Ephemeral Live Tokens](adr/0003-gemini-model-routing-and-ephemeral-live-tokens.md)
- [ADR-0004: Redis Caching for TTS Audio & JMdict Lookups](adr/0004-redis-caching-for-tts-and-jmdict.md)
- [ADR-0005: FSRS v6 Zero-Token Flashcards with Persisted Japanese Cloze](adr/0005-fsrs-v6-zero-token-flashcards-and-cloze.md)
- [ADR-0006: Safe `{漢字|かんじ}` Furigana Markup & Highlight-Anywhere Lookup](adr/0006-safe-furigana-markup-and-highlight-lookup.md)
- [ADR-0007: Per-User AI Credit Limits & Streaming Japanese Tutor](adr/0007-per-user-ai-credit-limits-and-tutor-streaming.md)
- [ADR-0008: Private S3/R2 Durable TTS Storage & Activity-Driven Voices](adr/0008-durable-s3-r2-tts-storage-and-activity-voices.md)
- [ADR-0009: Google OAuth-Only Auth & Serverless Vercel Infrastructure](adr/0009-google-oauth-only-and-serverless-deployment.md)
