# ADR-0003: Specialized Gemini Model Routing & Ephemeral Live Tokens

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Kotonoha has four distinct AI workloads with very different latency, modality, and cost profiles:
1. Structured JSON evaluation (writing diffs, roleplay turns, LINE chat bursts, cloze generation).
2. Real-time bidirectional voice calls with barge-in (`/live`).
3. Speech-to-text transcription (both clean `smart` transcription and `verbatim` transcription that preserves Japanese fillers like `えーと`, `あのー` for the 4/3/2 fluency drill).
4. Natural Japanese text-to-speech with distinct learner and partner voices.

Sending browser audio through a Node.js relay would add latency and server complexity, whereas exposing `GEMINI_API_KEY` to the browser would be a critical security flaw.

## Decision

1. Route each workload to a specialized default model (overridable via env vars) in `src/lib/gemini.ts`:
   - Structured text/JSON: `gemini-3.5-flash-lite` validated against Zod schemas (`src/lib/schemas.ts`).
   - Real-time voice: `gemini-3.8-live` (`v1alpha`).
   - Transcription: `gemini-3.5-transcribe` (`v1beta`).
   - TTS: `gemini-3.8-flash-lite-tts` (`v1beta`).
2. For `/live`, mint 5-minute **ephemeral tokens** (`newSessionExpireTime`: 60s, `uses: 1`) server-side in `POST /api/live/token` (`v1alpha`) with `liveConnectConstraints` locking the model, voice, audio modality, and server-built `systemInstruction` so the browser connects directly to Gemini Live over WebSockets without ever seeing `GEMINI_API_KEY` or overriding prompts.
3. Pair each Live token with a single-use server-side `liveSessionId` stored in Redis (consumed atomically via `GETDEL` in `POST /api/live/finish`), charge an upfront `$0.05` reserve on mint, and bill any additional cost strictly from server-measured elapsed duration (`$0.05/min`, capped at 5 min) — never trusting client-reported token counts.
4. Log every server-side Gemini call's token counts and estimated USD cost to `api_usage_logs` (`src/lib/usage.ts`) so learners can monitor spend in `/profile`.

## Consequences

- **Positive:** Low-latency hands-free voice with barge-in; API key stays strictly server-side; predictable cost visibility per model.
- **Negative:** Multiple model identifiers and API versions (`v1beta` / `v1alpha`) must be kept aligned as Gemini SDK versions evolve.
