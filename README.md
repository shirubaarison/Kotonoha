<div align="center">

# 言の葉 — Kotonoha

Active Japanese output studio — real-time voice, LINE chat, roleplay, writing drills, and FSRS flashcards.

[![CI](https://github.com/shirubaarison/kotonoha/actions/workflows/ci.yml/badge.svg)](https://github.com/shirubaarison/kotonoha/actions/workflows/ci.yml)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6)](https://www.typescriptlang.org/)
[![Gemini API](https://img.shields.io/badge/Gemini-Live%20%26%20TTS-4285F4)](https://ai.google.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](#license)

</div>

![Kotonoha Studio Demo](docs/screenshots/demo.gif)

## Live Demo & AI Credits

Try the hosted app at **[kotonoha-gamma.vercel.app](https://kotonoha-gamma.vercel.app)** (sign in with Google; the Japanese reading blog at `/blog` is public without an account).

> **AI Credits:** New accounts automatically start with **$0.50** in free AI credits so you can try Roleplay, Live Voice, LINE Chat, and the Tutor right away. Want more credits? **DM me** with your account email and I'll top up your account!

## Features

- **Live Voice** (`/live`) — Hands-free Japanese calls via Gemini Live with character-matched voices and post-call upgrades.
- **LINE Chat** (`/chat`) — Multi-bubble Japanese texting with `既読` receipts and naturalness coaching.
- **Roleplay** (`/roleplay`) — 14 illustrated everyday scenarios across `ため口`, `丁寧語`, and `敬語` with auto-play partner audio.
- **Practice** (`/practice`) — 3-line diary, register shift, scene description, and 4/3/2 speaking drills.
- **Japanese Tutor** (`言の葉 先生`) — Streaming SSE Q&A drawer with highlight-to-tutor, furigana examples, and off-topic/injection guardrails.
- **SRS & Dictionary** (`/review`) — FSRS v6 flashcards with auto-play answer audio, Anki `.tsv` export, and highlight-anywhere JMdict lookup.
- **Profile & Streaks** (`/profile`) — Study streak heatmap, per-user AI credit metering, Sumi-ink dark theme, and background audio pre-generation toggle.
- **Reading Blog** (`/blog`) — Public Japanese cultural notes with `{漢字|かんじ}` furigana and TTS.

## Engineering Decisions & Tradeoffs

| Decision | Why | Tradeoff |
| :--- | :--- | :--- |
| **Ephemeral Live Tokens + Server Duration Billing** ([ADR-0003](docs/adr/0003-gemini-model-routing-and-ephemeral-live-tokens.md)) | Browser connects directly to Gemini Live WebSockets (`uses: 1`, 5-min TTL, `liveConnectConstraints`) so `GEMINI_API_KEY` never leaves the server and voice barge-in stays low-latency. Upfront `$0.05` reserve + server-measured elapsed duration (`$0.05/min`) + atomic `GETDEL` session nonces eliminate client cost spoofing and replay XP farming. | Duration-based billing approximates token spend rather than exact per-token WebSocket metering, and calls cap at 5 minutes per token. |
| **Two-Tier Redis → Private R2/S3 TTS Cache** ([ADR-0008](docs/adr/0008-durable-s3-r2-tts-storage-and-activity-voices.md)) | Content-addressed `sha256(text)` audio avoids paying Gemini TTS twice for repeated phrases while keeping buckets strictly private behind authenticated `/api/tts`. | Extra storage/IAM setup (automated via `infra/terraform/s3-tts/`) and a small cache-miss synthesis latency on first play. |
| **Fail-Closed Redis Rate Limits & Atomic Fallback Spend** ([ADR-0007](docs/adr/0007-per-user-ai-credit-limits-and-tutor-streaming.md)) | Per-user Redis rate limits fail closed (no per-instance `Map` fallback) and DB usage insert failures fall back to an atomic Redis `INCRBY` micro-USD ledger, protecting shared API quota across serverless lambdas. | A Redis outage temporarily blocks rate-limited AI endpoints (`429`) instead of allowing unchecked traffic through. |
| **FSRS v6 Zero-Token Reviews & Cached Cloze** ([ADR-0005](docs/adr/0005-fsrs-v6-zero-token-flashcards-and-cloze.md)) | Standard 2-turn Q&A flashcard reviews run purely on local FSRS v6 scheduling (`0` LLM tokens); Japanese cloze sentences are generated once and persisted on the card row. | Less dynamic phrasing per review compared to calling an LLM on every card, traded for instant zero-cost reviews. |
| **Google OAuth-Only & Domain User Sync** ([ADR-0002](docs/adr/0002-better-auth-with-domain-user-sync.md), [ADR-0009](docs/adr/0009-google-oauth-only-and-serverless-deployment.md)) | Eliminates password storage, credential-stuffing, and email-verification infra while keeping Better Auth tables decoupled from Kotonoha's `users` domain table. | Requires a Google account to sign in (the `/blog` reading section remains public without login). |

See [docs/](docs/README.md) for full architecture diagrams, data model, API reference, and all 9 ADRs.

## Limitations

- **Live Voice duration & approximate metering** — Ephemeral Gemini Live sessions cap at 5 minutes per token and are billed server-side by elapsed duration (`$0.05` reserve + `$0.05/min`) rather than exact per-token WebSocket accounting.
- **Manual credit top-ups** — New accounts start with `$0.50` in AI credits; there is no self-serve Stripe checkout yet (top-ups are granted via `pnpm credits:set`).
- **Google OAuth only** — Full studio access requires a Google account (only `/` landing and `/blog` are public without signing in).
- **Redis availability required for AI routes** — Per-user rate limiters fail closed (`429`) if Redis/Upstash is unavailable instead of falling back to per-instance memory.
- **Browser & language scope** — Built specifically for Japanese output practice; Live Voice and speaking drills require a browser supporting `AudioWorklet` and microphone permissions.

## Stack

Next.js 16 · React 19 · Tailwind CSS v4 · Better Auth (Google OAuth) · PostgreSQL 16 / Neon (Drizzle ORM) · Redis / Upstash REST · Cloudflare R2 / AWS S3 · Gemini API

See [docs/](docs/README.md) for system architecture, data model, API reference, and ADRs.

## Quick Start

Requires Node.js 22+, `pnpm`, Docker (or Neon + Upstash), Google OAuth credentials, and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
pnpm install
cp .env.example .env.local   # Set GEMINI_API_KEY, BETTER_AUTH_SECRET & Google OAuth
pnpm services:up             # Local PostgreSQL 16 + Redis 7 (optional if using Neon/Upstash)
pnpm db:migrate              # Apply Drizzle SQL migrations (or pnpm db:push)
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Commands

```bash
pnpm typecheck                     # TypeScript check
pnpm build                         # Production build
pnpm test:all                      # Unit, integration & Playwright E2E
pnpm db:generate --name <change>   # Generate Drizzle SQL migration
pnpm db:migrate                    # Apply pending SQL migrations
pnpm credits:set --list            # Inspect user AI spend & credit caps
pnpm credits:set <email> <usd>     # Grant per-user AI credit cap
pnpm credits:reset <email>         # Reset a user's used AI credits to $0
```

## License

MIT
