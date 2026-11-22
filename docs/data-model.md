# Data Model

Kotonoha uses **PostgreSQL 16** with **Drizzle ORM** (`src/db/schema.ts`) for persistent data and **Redis 7** (`src/lib/redis.ts`) for ephemeral/recomputable caches.

## Entity Relationship Overview

```mermaid
erDiagram
  auth_user ||--o| users : "auth_user_id"
  auth_user ||--o{ auth_session : "user_id"
  auth_user ||--o{ auth_account : "user_id"

  users ||--o{ writing_entries : "user_id"
  users ||--o{ srs_cards : "user_id"
  users ||--o{ srs_reviews : "user_id"
  users ||--o{ roleplay_sessions : "user_id"
  users ||--o{ notes : "user_id"
  users ||--o{ xp_events : "user_id"
  users ||--o{ api_usage_logs : "user_id"

  writing_entries ||--o{ srs_cards : "entry_id"
  srs_cards ||--o{ srs_reviews : "card_id"
```

## PostgreSQL Tables

### Domain Tables
| Table | Purpose | Key Columns |
| :--- | :--- | :--- |
| `users` | Learner profile, preferences, credit cap, XP & counters | `id`, `auth_user_id`, `email`, `avatar_url`, `ui_language`, `show_furigana`, `default_register`, `tts_voice`, `pregenerate_audio`, `credit_limit_usd` (nullable override), `xp`, `streak_days` |
| `writing_entries` | Practice studio submissions & AI analysis | `modality` (`writing`/`speaking`), `register`, `mode` (`prompt`/`react`/`free`), `user_text`, `minimal_fix`, `native_rewrite`, `alt_registers` (JSONB), `notes` (JSONB), `extracted_gaps` (JSONB) |
| `roleplay_sessions` | Persisted Roleplay, LINE Chat & Free Talk sessions | `scenario_id`, `register`, `title`, `partner_role`, `setting`, `user_goal`, `messages` (JSONB `RoleplayMessage[]`), `review` (JSONB `RoleplayReviewSummary`), `completed_at` |
| `srs_cards` | FSRS v6 flashcards | `natural_expression`, `furigana`, `meaning`, `usage_note`, `cloze_sentence`, `cloze_hint_ja`, `example_sentence`, `due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `state`, `last_review` |
| `srs_reviews` | Individual SRS review logs | `card_id`, `rating` (`1..4`), `passed`, `ai_feedback`, `better_version`, `reviewed_at` |
| `notes` | Highlighted phrases & personal study memos | `quote`, `body`, `source_path`, `created_at`, `updated_at` |
| `xp_events` | Audit trail of XP awards (also aggregated for the streak heatmap) | `kind` (`write`, `recall`, `roleplay_turn`, `roleplay_finish`, `srs_review`), `amount`, `label` |
| `api_usage_logs` | Per-request Gemini token & USD cost metering (enforces credit cap) | `model`, `operation`, `input_tokens`, `output_tokens`, `cached_tokens`, `total_tokens`, `estimated_cost_usd` |

Schema changes are versioned as SQL migrations in `drizzle/` (`pnpm db:generate`, `pnpm db:migrate`).

### Better Auth Tables
Managed by Better Auth's Drizzle PostgreSQL adapter (`src/lib/better-auth.ts`):
- `auth_user`
- `auth_session`
- `auth_account`
- `auth_verification`

## Redis Cache & Rate-Limit Keys

Backed by **Upstash Redis REST** in serverless production or **Redis 7** (`256mb` `allkeys-lru`) locally:

| Key Pattern | Value | TTL | Source |
| :--- | :--- | :--- | :--- |
| `tts:v1:<sha256(model:voice:text)>` | Synthesized audio (`mimeType` + base64 payload) | 30 days | `src/lib/tts.ts` |
| `dict:jmdict:v1:<sha256(query)>` | Parsed `JmdictEntry[]` JSON | 30 days | `src/lib/jmdict.ts` |
| `rl:v1:<bucket>:<userId>` | Per-user fixed-window API rate-limit counters | 5–10 minutes | `src/lib/rate-limit.ts` |
| `tutor:rl:v1:<userId>` | Fixed-window tutor counter (20 / 5 min) | 5 minutes | `src/app/api/tutor/route.ts` |
| `tts:rl:v1:<userId>` | Fixed-window TTS counter (60 / 5 min) | 5 minutes | `src/app/api/tts/route.ts` |
| `dict:rl:v1:<ip>` | Public dictionary IP rate-limit counter (60 / 60s) | 60 seconds | `src/app/api/dictionary/route.ts` |
| `live:session:v1:<liveSessionId>` | Single-use Live Voice session metadata (`GETDEL`) | 10 minutes | `src/app/api/live/token/route.ts` |
| `credit:fallback_microusd:v1:<userId>` | Atomic fallback spend counter (`INCRBY` micro-USD) when DB usage insert fails | Persistent | `src/lib/usage.ts` |

Cache helpers (`tts`, `dict`) degrade gracefully on miss if Redis is unreachable. Rate limiting (`checkRateLimit`) **fails closed** (`allowed: false`) with no in-memory `Map` fallback so distributed limits cannot be bypassed across serverless instances.

## Private S3 / Cloudflare R2 Object Keys

Durable TTS audio is stored in a private bucket (`S3_BUCKET`) and served exclusively through authenticated `POST /api/tts`:

| Key Pattern | Content-Type | Source |
| :--- | :--- | :--- |
| `<S3_TTS_PREFIX>/<model>/<voice>/<sha256(cleanText)>.wav` | `audio/wav` (immutable, encrypted at rest) | `src/lib/s3.ts` |
