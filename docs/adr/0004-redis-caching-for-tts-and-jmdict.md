# ADR-0004: Redis Caching for TTS Audio & JMdict Lookups

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Two read-heavy operations repeat frequently across sessions and users:
1. **TTS playback**: Replaying the same Japanese phrase, flashcard, or roleplay line repeatedly calls Gemini TTS if uncached, adding both latency and token/audio cost.
2. **JMdict lookups**: Highlighting common Japanese words hits the external Jisho API (`https://jisho.org/api/v1/search/words`), which adds network latency and risks rate limiting.

## Decision

1. Run **Redis 7** (`256mb`, `allkeys-lru`, AOF enabled) alongside PostgreSQL via Docker Compose.
2. Cache synthesized TTS payloads under `tts:v1:<sha256(model:voice:text)>` and parsed JMdict entries under `dict:jmdict:v1:<sha256(query)>` with a **30-day TTL**.
3. Send an explicit `User-Agent` header on Jisho API requests (`src/lib/jmdict.ts`) to avoid `403` blocks.
4. Make all Redis helpers in `src/lib/redis.ts` **fail open**: if Redis is unavailable, requests transparently fall back to live synthesis/lookup without crashing the app.

## Consequences

- **Positive:** Instant replay for repeated phrases and dictionary lookups; substantial TTS cost savings; resilient local dev and CI without hard Redis availability requirements.
- **Negative:** Adds one lightweight container to local/production deployments; cached audio/dictionary entries reflect the content at cache time until the 30-day TTL or LRU eviction.
