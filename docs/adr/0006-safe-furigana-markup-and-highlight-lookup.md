# ADR-0006: Safe `{漢字|かんじ}` Furigana Markup & Highlight-Anywhere Lookup

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Learners at intermediate and advanced levels want to toggle furigana on or off across the entire app (including on the public `/blog` without signing in), while still being able to highlight any unfamiliar kanji word to inspect its reading and definition.

Raw HTML `<ruby>` strings from LLMs or JSON content pose XSS risks and break plain-text operations (copying, TTS synthesis, JMdict queries, and diffing).

## Decision

1. Represent furigana across content, LLM responses, and JMdict entries using plain-text bracket notation: `{漢字|かんじ}`.
2. Render furigana exclusively through the React `<RubyText>` component (`src/components/RubyText.tsx`), which parses `{base|reading}` into React `<ruby>/<rt>` elements when enabled and strips braces via `stripFuriganaMarkup()` when disabled or before sending text to TTS/diffs.
3. Persist the furigana preference in PostgreSQL (`users.show_furigana`) for signed-in users and in `localStorage` (`kotonoha_guest_furigana`) for guests browsing `/blog`.
4. Mount `HighlightNotePopover` globally in `RootLayout`:
   - Strip `<rt>`/`<rp>` nodes when extracting the clean query for JMdict, notes, and SRS.
   - Always render `<ruby>` furigana inside the popover (from the DOM selection or JMdict response) even when page-level furigana is toggled off.

## Consequences

- **Positive:** Zero `dangerouslySetInnerHTML`; clean plain text for TTS, diffs, and search; seamless reading experience for both signed-in learners and public blog readers.
- **Negative:** Requires consistent use of `RubyText` and `stripFuriganaMarkup` wherever furigana-annotated text is displayed or sent to external APIs.
