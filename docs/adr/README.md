# Architecture Decision Records (ADRs)

Key architectural decisions made while building Kotonoha. Each record captures the context, decision, and trade-offs at the time it was made.

| ID | Title | Status |
| :--- | :--- | :--- |
| [ADR-0001](0001-nextjs-app-router-and-proxy-auth.md) | Next.js App Router & Proxy Auth Boundary | Accepted |
| [ADR-0002](0002-better-auth-with-domain-user-sync.md) | Self-Hosted Better Auth with Domain User Sync | Accepted |
| [ADR-0003](0003-gemini-model-routing-and-ephemeral-live-tokens.md) | Specialized Gemini Model Routing & Ephemeral Live Tokens | Accepted |
| [ADR-0004](0004-redis-caching-for-tts-and-jmdict.md) | Redis Caching for TTS Audio & JMdict Lookups | Accepted |
| [ADR-0005](0005-fsrs-v6-zero-token-flashcards-and-cloze.md) | FSRS v6 Zero-Token Flashcards with Persisted Japanese Cloze | Accepted |
| [ADR-0006](0006-safe-furigana-markup-and-highlight-lookup.md) | Safe `{漢字\|かんじ}` Furigana Markup & Highlight-Anywhere Lookup | Accepted |
| [ADR-0007](0007-per-user-ai-credit-limits-and-tutor-streaming.md) | Per-User AI Credit Limits & Streaming Japanese Tutor | Accepted |
| [ADR-0008](0008-durable-s3-r2-tts-storage-and-activity-voices.md) | Private S3/R2 Durable TTS Storage & Activity-Driven Voices | Accepted |
| [ADR-0009](0009-google-oauth-only-and-serverless-deployment.md) | Google OAuth-Only Auth & Serverless Vercel Infrastructure | Accepted |

## Adding a New ADR

1. Create `docs/adr/NNNN-short-kebab-title.md`.
2. Include **Status**, **Context**, **Decision**, and **Consequences**.
3. Add a row to the table above and to `docs/README.md`.
