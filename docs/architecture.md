# System Architecture

Kotonoha is a full-stack Next.js 16 (App Router) application built around **active Japanese production** — turning passive comprehension into spoken and written output.

## High-Level Topology

```mermaid
flowchart LR
  Browser["Browser (React 19 / Next.js App)"]
  Proxy["src/proxy.ts (Auth Gate)"]
  Next["Next.js App Router & API Routes"]
  PG[("PostgreSQL / Neon (Drizzle ORM)")]
  Redis[("Redis / Upstash REST (Cache & Rate Limits)")]
  S3[("Private S3 / Cloudflare R2 (Durable TTS)")]
  Gemini["Google Gemini API"]
  Jisho["Jisho / JMdict API"]

  Browser -->|HTTPS / Pages, API & SSE| Proxy
  Proxy --> Next
  Next --> PG
  Next --> Redis
  Next -->|TTS audio read/write| S3
  Next -->|Interactions, STT, TTS, Ephemeral Token| Gemini
  Next -->|Dictionary miss| Jisho
  Browser -.->|WebSocket 16kHz/24kHz PCM via ephemeral token| Gemini
```

## Core Subsystems

### 1. Routing & Authentication Boundary
- **Public routes**: `/` (renders `LandingPage` when signed out, `RoleplayStudio` when signed in), `/welcome`, `/login`, `/blog`, `/blog/[slug]`, `/api/auth/*`, and `/api/dictionary`.
- **Protected routes**: `/live`, `/chat`, `/practice`, `/review`, `/notes`, `/history`, `/profile`, and all personal/AI `/api/*` endpoints.
- Authentication uses **Better Auth with Google OAuth only** (`emailAndPassword.enabled = false`) so every account has a verified email without custom mail infrastructure.
- `src/proxy.ts` checks the Better Auth session cookie at the edge/proxy layer: unauthenticated API requests get `401`, and unauthenticated page requests redirect to `/login?next=<path>`.
- Every protected API route additionally validates the session server-side via `requireUser()` / `getCurrentUser()` (`src/lib/auth.ts`), which maps `auth_user` to the Kotonoha domain `users` row and enforces per-user ownership on all resources.

### 2. AI, Speech & Credit Metering (`src/lib/gemini.ts`, `src/lib/tts.ts`, `src/lib/usage.ts`)
Each workload uses a dedicated Gemini model via the Interactions API with strict Zod + JSON-schema validation, token/cost metering (`api_usage_logs`), and centralized per-user credit enforcement (`assertUserCreditLimit()`, returning HTTP `402` when a user's cap is reached):

| Workload | Default Model | Transport |
| :--- | :--- | :--- |
| Writing analysis, Roleplay, LINE Chat, Cloze generation | `gemini-3.5-flash-lite` | Server-side `interactions.create` with JSON Schema |
| Japanese Tutor (`言の葉 先生`) | `gemini-3.5-flash-lite` | Server-side `interactions.create({ stream: true })` → SSE (`src/lib/tutor-stream.ts`) with pre-LLM guardrails (`src/lib/tutor-guard.ts`) |
| Real-time hands-free voice (`/live`) | `gemini-3.8-live` (`v1alpha`) | Browser WebSocket using server-minted ephemeral tokens (`/api/live/token`) |
| Speech-to-text (Mic & 4/3/2 drill) | `gemini-3.5-transcribe` (`v1beta`) | Server-side `/api/transcribe` (`smart` or `verbatim` mode) |
| Japanese TTS (`SpeakButton`, character voices) | `gemini-3.8-flash-lite-tts` (`v1beta`) | Authenticated `/api/tts` → Redis hot cache → Private S3/R2 durable store → Gemini TTS |

- **Character-matched voices**: Users choose a single personal voice (`users.tts_voice`) for shadowing/SRS/notes/tutor, while Roleplay scenarios and Live Talk topics automatically assign character-appropriate Gemini voices (`src/lib/scenarios.ts`, `src/lib/live-topics.ts`).
- **Background audio pre-generation**: When `users.pregenerate_audio` is enabled (and `S3_BUCKET` is configured), AI routes schedule `prewarmTtsBatch()` via Next.js `after()` so clips are persisted in R2/S3 before playback.

### 3. Spaced Repetition & Study Loop (`src/lib/fsrs.ts`)
- Gaps extracted from roleplay, LINE chat, writing drills, or highlight lookups are saved to `srs_cards`.
- Scheduling uses **FSRS v6** (`ts-fsrs`). Flip-and-rate reviews consume zero LLM tokens, and revealing an answer auto-plays the Japanese TTS audio.
- Optional 100% Japanese cloze context (`clozeSentence`, `clozeHintJa`, `exampleSentence`) is generated once on demand (`/api/srs/cloze`) and persisted on the card.
- Cards can be exported to Anki `.tsv` via `GET /api/anki/export` (with spreadsheet formula sanitization).

### 4. Client Shell, Theming & State
- `RootLayout` (`src/app/layout.tsx`) declares `<meta name="color-scheme" content="light dark">` with a synchronous FOUC-prevention script and passes `initialSignedIn` into `AppShell` so public landing routes render full-bleed with zero sidebar flash.
- **Washi Light & Sumi-ink Dark theme** (`src/app/globals.css`, `src/components/ThemeSelector.tsx`): Uses CSS `color-scheme` + `light-dark()` with system-preference default, a 3-state selector in Profile, and a 2-state sidebar toggle.
- `UserProvider` (`src/components/UserProvider.tsx`) manages user profile, XP/level, `activityHeatmap` (`StreakHeatmap`), `usageSummary` (sidebar credit meter + collapsed hovercard), UI language (`ja`/`en`), and furigana preference.
- `HighlightNotePopover` and `TutorChatDrawer` are mounted globally in `RootLayout` for instant JMdict lookups, Save to SRS/Notes, and streaming Japanese Tutor Q&A on any page.

### 5. Local & Serverless Infrastructure
- **PostgreSQL 16 / Neon** — primary relational store with versioned Drizzle SQL migrations (`drizzle/`). Runtime prefers `DATABASE_URL_POOLED` (`max: 5`, `sslmode=verify-full`); `drizzle-kit` uses direct `DATABASE_URL`.
- **Redis 7 / Upstash REST** — caches TTS audio and JMdict responses, backs **fail-closed** fixed-window rate limiters (no in-memory `Map` fallback), stores single-use Live Voice session nonces (`GETDEL`), and maintains atomic fallback credit-spend counters (`INCRBY` micro-USD); automatically uses Upstash HTTP REST when `UPSTASH_REDIS_REST_URL`/`TOKEN` are set, falling back to `ioredis` (`REDIS_URL`) locally.
- **Private S3 / Cloudflare R2** (`src/lib/s3.ts`, optional Terraform module in `infra/terraform/s3-tts/`) — durable, content-addressed TTS audio storage served exclusively via authenticated `/api/tts`.
- **GitHub Actions CI** (`.github/workflows/ci.yml`) — runs on every push/PR to `main` with PostgreSQL 16 + Redis 7 service containers, executing Drizzle migrations, TypeScript typecheck, unit & security regression suites, PostgreSQL/Redis integration tests, production `next build`, and Playwright Chromium E2E tests.
