# ADR-0005: FSRS v6 Zero-Token Flashcards with Persisted Japanese Cloze

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Early SRS designs that generated a fresh LLM exercise and graded every single flashcard review on the fly were slow, expensive, and broke the snappy review rhythm learners expect from Anki-like tools. At the same time, learners benefit from seeing target expressions inside natural 100% Japanese cloze sentences rather than isolated English translations.

## Decision

1. Schedule all flashcards with **FSRS v6** (`ts-fsrs`) stored directly on `srs_cards` (`due`, `stability`, `difficulty`, `scheduled_days`, `learning_steps`, `reps`, `lapses`, `state`, `last_review`).
2. Make the default `/review` experience fast **flip-and-rate flashcards** (`Space`/`Enter` to flip, keys `1`–`4` to rate) that spend **zero LLM tokens** during review.
3. Support 100% Japanese cloze context (`cloze_sentence`, `cloze_hint_ja`, `example_sentence`) generated **once** via `POST /api/srs/cloze` and persisted on the `srs_cards` row for reuse on all future reviews.
4. Provide public-friendly Anki `.tsv` export (`GET /api/anki/export`) so learners are never locked into Kotonoha's review UI.

## Consequences

- **Positive:** Sub-50ms card flips; zero ongoing LLM cost for daily reviews; portable decks via Anki `.tsv`.
- **Negative:** Self-rated flips rely on learner honesty compared to AI-graded free-form recall (which remains available via Practice drills and `/api/srs/exercise`).
