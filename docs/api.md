# API Reference

All routes live under `src/app/api/`. Unless marked **Public**, routes require a valid Better Auth session (`401 Unauthorized`), enforce strict per-user row ownership (`eq(table.userId, user.id)`), redact internal error details (`safeErrorMessage`), and enforce fail-closed Redis rate limits (`429 Too Many Requests` + `Retry-After`). All Gemini-backed routes also enforce each user's AI credit cap (`assertUserCreditLimit`, failing closed) and return `402 Payment Required` (`code: "CREDIT_LIMIT_EXCEEDED"`) once reached.

## Authentication & Profile
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `* /api/auth/[...all]` | Public | Better Auth handler (Google OAuth sign-in, sign-out, session; email/password disabled). |
| `GET /api/profile` | Required | Returns domain `user`, `levelInfo`, `recentEvents`, `activityHeatmap`, `usageSummary` (with credit cap/remaining), and `googleOAuthEnabled`. |
| `PATCH /api/profile` | Required | Updates preferences (`uiLanguage`, `showFurigana`, `defaultRegister`, `ttsVoice`, `pregenerateAudio`, `avatarUrl`). |

## Roleplay, LINE Chat & Live Voice
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/roleplay/sessions` | Required | Lists persisted roleplay / live / LINE sessions for the signed-in user. |
| `POST /api/roleplay/sessions` | Required | Creates a new roleplay session from a curated scenario. |
| `GET / DELETE /api/roleplay/sessions/[id]` | Required | Fetches or deletes a specific session. |
| `POST /api/roleplay/turn` | Required | Sends a learner turn; returns partner reply, inline naturalness coaching, and wrap-up signal. |
| `POST /api/roleplay/finish` | Required | Completes a roleplay and generates a full post-mortem (`RoleplayReviewSummary`). |
| `GET / POST /api/sns/sessions` | Required | Lists or starts a LINE-style SNS chat session. |
| `POST /api/sns/turn` | Required | Sends a LINE message; returns multi-bubble partner replies and bubble-level texting coaching. |
| `POST /api/sns/review` | Required | Generates an end-of-chat review for a LINE session. |
| `POST /api/live/token` | Required | Mints a 5-minute Gemini Live (`v1alpha`) ephemeral token (`liveConnectConstraints`), stores a single-use `liveSessionId` in Redis, charges a `$0.05` upfront reserve, and enforces a 3 req / 10 min rate limit. |
| `POST /api/live/finish` | Required | Atomically consumes `liveSessionId` (`GETDEL`), bills strictly from server elapsed duration (`$0.05/min` delta above reserve, ignoring client usage), uses server-stored scenario metadata, and generates post-call native upgrades. |

## Writing Drills, Speech & Dictionary
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/prompts` | Required | Generates a register-aware writing or reaction prompt. |
| `POST /api/analyze` | Required | Evaluates writing/speaking output (`minimalFix`, `nativeRewrite`, `altRegisters`, `extractedGaps`). |
| `GET /api/entries` | Required | Lists past writing & speaking drill entries. |
| `GET / PATCH / DELETE /api/entries/[id]` | Required | Reads, updates recall attempt, or deletes an entry. |
| `POST /api/transcribe` | Required | Transcribes audio via Gemini (`smart` mode for roleplay, `verbatim` mode for 4/3/2 fluency drill). |
| `POST /api/tts` | Required | Synthesizes Japanese speech via Gemini TTS with two-tier Redis → S3/R2 caching (`X-TTS-Cache: HIT-REDIS \| HIT-S3 \| MISS`), `Cache-Control: private`, and per-user rate limiting (60 req / 5 min). |
| `GET /api/tts/speakers` | Required | Lists available Gemini TTS voices. |
| `GET /api/dictionary?q=...` | Public | Looks up JMdict entries via Jisho API (cached 30 days in Redis) with `{漢字|かんじ}` furigana. |
| `POST /api/tutor` | Required | Multi-turn Japanese tutor Q&A (grammar, nuance, examples with furigana, follow-ups); streams tokens over SSE when `Accept: text/event-stream` is sent, with pre-LLM guardrails and per-user rate limiting (20 req / 5 min). |

## SRS Flashcards, Notes & Export
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET / POST /api/srs/cards` | Required | Lists SRS cards + `dueCount`, or creates a new card. |
| `PATCH / DELETE /api/srs/cards/[id]` | Required | Updates or deletes an SRS card. |
| `POST /api/srs/review` | Required | Applies an FSRS v6 rating (`1` Again, `2` Hard, `3` Good, `4` Easy) and logs the review. |
| `POST /api/srs/cloze` | Required | Generates and persists a 100% Japanese cloze sentence/hint for a card (cached on the row). |
| `POST /api/srs/exercise` | Required | Generates an interactive output exercise for a card. |
| `GET /api/anki/export` | Required | Exports SRS cards or Notes as an Anki-compatible `.tsv` file. |
| `GET / POST /api/notes` | Required | Lists or creates personal study notes. |
| `PATCH / DELETE /api/notes/[id]` | Required | Updates or deletes a note. |
