# ADR-0002: Self-Hosted Better Auth with Domain User Sync

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Kotonoha is designed to be easy to self-host with Docker Compose (PostgreSQL + Redis) without depending on a paid third-party authentication SaaS, while still supporting both Email + Password and Google OAuth.

At the same time, the Kotonoha domain model (`users`) stores learner-specific state (XP, streaks, UI language, furigana toggle, dual TTS voices, Japanese avatar choice) referenced by foreign keys across all study tables.

## Decision

1. Adopt **Better Auth** (`better-auth`) backed by the Drizzle PostgreSQL adapter (`src/lib/better-auth.ts`) with standard `auth_user`, `auth_session`, `auth_account`, and `auth_verification` tables.
2. Keep the Kotonoha `users` table separate and link it via `users.auth_user_id` (unique).
3. Provision or link the domain `users` row lazily in `syncAppUser()` (`src/lib/auth.ts`) on first authenticated request:
   - Look up by `auth_user_id`.
   - Fall back to matching by `email` so existing local/OAuth progress is preserved seamlessly.
   - Otherwise insert a new learner profile with default Japanese preferences (`uiLanguage: "ja"`, `showFurigana: true`, `defaultRegister: "teineigo"`, `ttsVoice: "Kore"`, `partnerVoice: "Aoede"`).

## Consequences

- **Positive:** Zero external auth vendor lock-in; full data ownership in PostgreSQL; clean separation between auth credentials and learner preferences/gamification.
- **Negative:** Requires maintaining a thin `syncAppUser` bridge between `auth_user` and `users`.
