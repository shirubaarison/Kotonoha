"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  BookmarkPlus,
  Check,
  GraduationCap,
  Loader2,
  StickyNote,
  X,
} from "lucide-react";
import type { JmdictEntry } from "@/lib/jmdict";
import { RubyText } from "./RubyText";
import { useUser } from "./UserProvider";

interface SelectionPopup {
  quote: string;
  quoteFurigana: string;
  x: number;
  y: number;
  placement: "above" | "below";
}

function extractCleanSelectionText(selection: Selection): string {
  if (selection.rangeCount === 0) return "";
  const range = selection.getRangeAt(0);
  const fragment = range.cloneContents();
  // Remove ruby furigana readings so highlighted Japanese stays clean
  fragment.querySelectorAll("rt, rp").forEach((el) => el.remove());
  return (fragment.textContent ?? "").replace(/\s+/g, " ").trim();
}

function extractFuriganaFromSelection(selection: Selection): string {
  if (selection.rangeCount === 0) return "";
  const range = selection.getRangeAt(0);
  const fragment = range.cloneContents();
  const rubies = fragment.querySelectorAll("ruby");
  if (rubies.length === 0) return "";

  rubies.forEach((ruby) => {
    const rt = ruby.querySelector("rt");
    const reading = (rt?.textContent ?? "").trim();
    const clone = ruby.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("rt, rp").forEach((el) => el.remove());
    const base = (clone.textContent ?? "").trim();
    const replacement =
      base && reading && base !== reading ? `{${base}|${reading}}` : base;
    ruby.replaceWith(document.createTextNode(replacement));
  });

  return (fragment.textContent ?? "").replace(/\s+/g, " ").trim();
}

function isEditableNode(node: Node | null): boolean {
  const el =
    node instanceof HTMLElement ? node : node?.parentElement ?? null;
  if (!el) return false;
  return Boolean(
    el.closest("input, textarea, [contenteditable='true'], [data-note-popover]")
  );
}

function shouldLookupJmdict(text: string): boolean {
  if (!text || text.length > 40) return false;
  // Look up if it contains Japanese characters or short single/two-word phrases
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(text) || text.length <= 24;
}

export function HighlightNotePopover() {
  const pathname = usePathname();
  const { user, uiLanguage, t } = useUser();
  const isJa = uiLanguage === "ja";

  const [popup, setPopup] = useState<SelectionPopup | null>(null);
  const [composingNote, setComposingNote] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  const [savingSrs, setSavingSrs] = useState(false);
  const [savedSrs, setSavedSrs] = useState(false);
  const [srsError, setSrsError] = useState<string | null>(null);

  const [dictLoading, setDictLoading] = useState(false);
  const [dictEntries, setDictEntries] = useState<JmdictEntry[]>([]);
  const [showMoreEntries, setShowMoreEntries] = useState(false);

  const popoverRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dictAbortRef = useRef<AbortController | null>(null);

  function closePopover() {
    dictAbortRef.current?.abort();
    setComposingNote(false);
    setPopup(null);
    setNoteBody("");
    setSavedNote(false);
    setSavedSrs(false);
    setSrsError(null);
    setDictEntries([]);
    setShowMoreEntries(false);
  }

  useEffect(() => {
    function handleSelectionEnd() {
      if (composingNote) return;

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        return;
      }

      if (
        isEditableNode(selection.anchorNode) ||
        isEditableNode(selection.focusNode)
      ) {
        return;
      }

      const quote = extractCleanSelectionText(selection);
      if (quote.length < 1 || quote.length > 500) {
        setPopup(null);
        return;
      }
      const quoteFurigana = extractFuriganaFromSelection(selection);

      const rect = selection.getRangeAt(0).getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setPopup(null);
        return;
      }

      const halfWidth = Math.min(176, (window.innerWidth - 24) / 2);
      const centerX = rect.left + rect.width / 2;
      const clampedX = Math.max(
        halfWidth + 12,
        Math.min(window.innerWidth - halfWidth - 12, centerX)
      );
      const placement: "above" | "below" = rect.top < 240 ? "below" : "above";
      const y = placement === "above" ? rect.top - 10 : rect.bottom + 10;

      setSavedNote(false);
      setSavedSrs(false);
      setSrsError(null);
      setShowMoreEntries(false);
      setPopup({ quote, quoteFurigana, x: clampedX, y, placement });
    }

    function handleMouseDown(e: MouseEvent) {
      if (
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      closePopover();
    }

    function handleKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        closePopover();
      }
    }

    function handleTouchEnd() {
      setTimeout(handleSelectionEnd, 120);
    }

    document.addEventListener("mouseup", handleSelectionEnd);
    document.addEventListener("touchend", handleTouchEnd);
    document.addEventListener("keyup", handleSelectionEnd);
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mouseup", handleSelectionEnd);
      document.removeEventListener("touchend", handleTouchEnd);
      document.removeEventListener("keyup", handleSelectionEnd);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [composingNote]);

  // Fetch JMdict definition automatically when a short word/phrase is highlighted
  useEffect(() => {
    dictAbortRef.current?.abort();
    if (!popup || !shouldLookupJmdict(popup.quote)) {
      setDictEntries([]);
      setDictLoading(false);
      return;
    }

    const controller = new AbortController();
    dictAbortRef.current = controller;
    setDictLoading(true);
    setDictEntries([]);

    fetch(`/api/dictionary?q=${encodeURIComponent(popup.quote)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && data?.entries) {
          setDictEntries(data.entries);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setDictLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [popup?.quote]);

  async function handleAddToSrs() {
    if (!popup || savingSrs || savedSrs) return;
    setSavingSrs(true);
    setSrsError(null);
    try {
      const top = dictEntries[0];
      const meaning =
        top?.senses?.[0]?.definitions?.join("; ") ||
        (isJa ? "ハイライトから登録した表現" : "Saved from highlight");
      const pos = top?.senses?.[0]?.partsOfSpeech?.join(", ");
      const usageNote = pos
        ? `JMdict (${pos})${top?.reading && top.reading !== top.word ? ` · 読み: ${top.reading}` : ""}`
        : `Saved from ${pathname}`;

      const res = await fetch("/api/srs/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          register: user?.defaultRegister || "teineigo",
          userAttempt: "",
          naturalExpression: popup.quote,
          furigana: top?.furigana || "",
          meaning,
          usageNote,
          errorTag: "vocab-highlight",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "SRSへの登録に失敗しました。");
      }
      setSavedSrs(true);
    } catch (err) {
      setSrsError(
        err instanceof Error ? err.message : "SRSへの登録に失敗しました。"
      );
    } finally {
      setSavingSrs(false);
    }
  }

  function handleAskTutor() {
    if (!popup) return;
    const quote = popup.quote;
    window.dispatchEvent(
      new CustomEvent("kotonoha:ask-tutor", {
        detail: { quote, sourcePath: pathname },
      })
    );
    closePopover();
  }

  function openNoteComposer() {
    const top = dictEntries[0];
    if (!noteBody && top) {
      const def = top.senses[0]?.definitions.join("; ") || "";
      const readingPart =
        top.reading && top.reading !== top.word ? `【${top.reading}】 ` : "";
      setNoteBody(`${readingPart}${def}`.trim());
    }
    setComposingNote(true);
  }

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (!popup || savingNote) return;

    setSavingNote(true);
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote: popup.quote,
          body: noteBody.trim(),
          sourcePath: pathname,
        }),
      });
      if (res.ok) {
        setSavedNote(true);
        window.dispatchEvent(new CustomEvent("kotonoha:note-created"));
        setTimeout(() => {
          closePopover();
        }, 850);
      }
    } finally {
      setSavingNote(false);
    }
  }

  function handleNoteKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  if (!popup) return null;

  const translateY = popup.placement === "above" ? "-100%" : "0%";
  const topEntry = dictEntries[0];
  const extraEntries = dictEntries.slice(1);
  const headerFurigana =
    popup.quoteFurigana ||
    (topEntry?.furigana &&
    (topEntry.word === popup.quote || topEntry.reading === popup.quote)
      ? topEntry.furigana
      : "");

  return (
    <div
      ref={popoverRef}
      data-note-popover
      style={{
        position: "fixed",
        left: `${popup.x}px`,
        top: `${popup.y}px`,
        transform: `translate(-50%, ${translateY})`,
        zIndex: 50,
      }}
    >
      <div
        className="animate-pop-in w-[min(22rem,calc(100dvw-1.5rem))] rounded-2xl border p-3.5 shadow-xl"
        style={{
          backgroundColor: "var(--surface)",
          borderColor: "var(--border)",
        }}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
              <BookOpen className="h-3 w-3 text-[var(--brand)]" />
              <span>JMdict</span>
            </div>
            <p className="font-jp-serif mt-1 max-h-20 overflow-y-auto pt-0.5 text-sm font-bold leading-[1.9] text-[var(--text)]">
              <RubyText
                text={popup.quote}
                furigana={headerFurigana}
                showFurigana={Boolean(headerFurigana)}
              />
            </p>
          </div>
          <button
            type="button"
            onClick={closePopover}
            aria-label="Close highlight popover"
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* JMdict Definition Panel */}
        {shouldLookupJmdict(popup.quote) && (
          <div
            className="mt-2.5 rounded-xl border px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--bg)",
              borderColor: "var(--border)",
            }}
          >
            {dictLoading ? (
              <div className="flex items-center gap-1.5 py-1 text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{isJa ? "辞書を検索中..." : "Looking up JMdict..."}</span>
              </div>
            ) : topEntry ? (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-1.5 pt-1">
                  <span className="font-jp-serif text-base font-bold leading-[1.9] text-[var(--text)]">
                    <RubyText
                      text={topEntry.word}
                      furigana={topEntry.furigana}
                      showFurigana={true}
                    />
                  </span>
                  {topEntry.reading && topEntry.reading !== topEntry.word && (
                    <span className="text-xs text-[var(--text-muted)]">
                      （{topEntry.reading}）
                    </span>
                  )}
                  {topEntry.isCommon && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: "var(--ins-bg)",
                        color: "var(--ins-text)",
                      }}
                    >
                      {isJa ? "常用" : "Common"}
                    </span>
                  )}
                  {topEntry.jlpt.map((lvl) => (
                    <span
                      key={lvl}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]"
                    >
                      {lvl}
                    </span>
                  ))}
                </div>

                <ol className="space-y-1 text-xs leading-snug text-[var(--text)]">
                  {topEntry.senses.slice(0, 2).map((sense, i) => (
                    <li key={i}>
                      <span className="mr-1 font-semibold text-[var(--text-muted)]">
                        {i + 1}.
                      </span>
                      <span>{sense.definitions.join("; ")}</span>
                      {sense.partsOfSpeech.length > 0 && (
                        <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                          ({sense.partsOfSpeech[0]})
                        </span>
                      )}
                    </li>
                  ))}
                </ol>

                {extraEntries.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowMoreEntries((prev) => !prev)}
                      className="text-[11px] font-medium text-[var(--brand)] hover:underline"
                    >
                      {showMoreEntries
                        ? isJa
                          ? "候補を閉じる"
                          : "Hide other matches"
                        : isJa
                          ? `他の候補を見る (+${extraEntries.length})`
                          : `Show ${extraEntries.length} more`}
                    </button>

                    {showMoreEntries && (
                      <div className="mt-1.5 space-y-1.5 border-t border-[var(--border)] pt-1.5">
                        {extraEntries.map((entry, idx) => (
                          <div key={idx} className="text-[11px] leading-[1.9]">
                            <span className="font-semibold text-[var(--text)]">
                              <RubyText
                                text={entry.word}
                                furigana={entry.furigana}
                                showFurigana={true}
                              />
                            </span>
                            <span className="ml-1.5 text-[var(--text-muted)]">
                              {entry.senses[0]?.definitions.join("; ")}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--text-muted)]">
                {isJa
                  ? "JMdictに一致する見出し語が見つかりませんでした。"
                  : "No JMdict entry found for this selection."}
              </p>
            )}
          </div>
        )}

        {srsError && (
          <p className="mt-2 text-[11px] text-[var(--del-text)]">{srsError}</p>
        )}

        {/* Action Buttons */}
        {!composingNote ? (
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={handleAskTutor}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)]/50 hover:text-[var(--brand)]"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                  }}
                >
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isJa ? "先生に聞く" : "Ask Tutor"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddToSrs}
                  disabled={savingSrs || savedSrs}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-70"
                  style={{
                    backgroundColor: savedSrs
                      ? "var(--ins-bg)"
                      : "var(--brand)",
                    color: savedSrs ? "var(--ins-text)" : "var(--brand-text)",
                  }}
                >
                  {savingSrs ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : savedSrs ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {savedSrs ? t.common.savedToSrs : t.common.saveToSrs}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={openNoteComposer}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors hover:border-[var(--brand)]/50"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                    color: "var(--text)",
                  }}
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  <span>{t.common.saveToNotes}</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={closePopover}
                className="text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                {isJa
                  ? "ログインしてSRS・メモに保存 →"
                  : "Sign in to save to SRS or Notes →"}
              </Link>
            )}
          </div>
        ) : (
          <form
            ref={formRef}
            onSubmit={handleSaveNote}
            className="mt-3 space-y-2.5 border-t border-[var(--border)] pt-2.5"
          >
            <label htmlFor="highlight-note-input" className="sr-only">
              Optional personal note
            </label>
            <textarea
              id="highlight-note-input"
              autoFocus
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              onKeyDown={handleNoteKeyDown}
              placeholder={t.notes.popoverPlaceholder}
              className="auto-grow-textarea-sm w-full rounded-lg border p-2 text-xs outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            />

            <div className="flex items-center justify-end gap-2">
              {savedNote ? (
                <span
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: "var(--ins-text)" }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {t.common.savedToNotes}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setComposingNote(false)}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={savingNote}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: "var(--brand)",
                      color: "var(--brand-text)",
                    }}
                  >
                    {savingNote && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    {t.common.save}
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
