<div align="center">

# 言の葉 — Kotonoha

Active Japanese output studio — real-time voice, LINE chat, roleplay, writing drills, and FSRS flashcards.

[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6)](https://www.typescriptlang.org/)
[![Gemini API](https://img.shields.io/badge/Gemini-Live%20%26%20TTS-4285F4)](https://ai.google.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](#license)

</div>

![Kotonoha Studio](docs/screenshots/roleplay.png)

## Live Demo & AI Credits

Try the hosted app at **[kotonoha-gamma.vercel.app](https://kotonoha-gamma.vercel.app)** (sign in with Google; the Japanese reading blog at `/blog` is public without an account).

> **AI Credits:** New accounts automatically start with **$0.50** in free AI credits so you can try Roleplay, Live Voice, LINE Chat, and the Tutor right away. Want more credits? **DM me** with your account email and I'll top up your account!

## Features

- **Live Voice** (`/live`) — Hands-free Japanese calls via Gemini Live with character-matched voices and post-call upgrades.
- **LINE Chat** (`/chat`) — Multi-bubble Japanese texting with `既読` receipts and naturalness coaching.
- **Roleplay** (`/`) — 14 illustrated everyday scenarios across `ため口`, `丁寧語`, and `敬語` with auto-play partner audio.
- **Practice** (`/practice`) — 3-line diary, register shift, scene description, and 4/3/2 speaking drills.
- **Japanese Tutor** (`言の葉 先生`) — Streaming SSE Q&A drawer with highlight-to-tutor, furigana examples, and off-topic/injection guardrails.
- **SRS & Dictionary** (`/review`) — FSRS v6 flashcards with auto-play answer audio, Anki `.tsv` export, and highlight-anywhere JMdict lookup.
- **Profile & Streaks** (`/profile`) — Study streak heatmap, per-user AI credit metering, Sumi-ink dark theme, and background audio pre-generation toggle.
- **Reading Blog** (`/blog`) — Public Japanese cultural notes with `{漢字|かんじ}` furigana and TTS.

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
