"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeftRight,
  Eye,
  Lightbulb,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { SrsCardRow } from "@/db/schema";
import { REGISTERS } from "@/lib/schemas";
import { RubyText } from "./RubyText";
import { HankoStamp, ShrineHeroBanner } from "./JapaneseMotifs";
import { SpeakButton } from "./SpeakButton";
import { AnkiSyncBar } from "./AnkiSyncBar";
import { useUser } from "./UserProvider";

type RatingId = "again" | "hard" | "good" | "easy";
type CardDirection = "cloze-ja" | "jp-to-meaning";

const RATINGS: Array<{ id: RatingId; key: string }> = [
  { id: "again", key: "1" },
  { id: "hard", key: "2" },
  { id: "good", key: "3" },
  { id: "easy", key: "4" },
];

function renderClozeSentence(sentence: string) {
  const parts = sentence.split(/＿＿＿＿|____+/);
  if (parts.length === 1) {
    return <span>{sentence}</span>;
  }
  return parts.map((part, idx) => (
    <span key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <span className="mx-1 inline-block rounded-lg border-b-2 border-[var(--brand)] bg-[var(--brand-soft)] px-3 py-0.5 font-bold text-[var(--brand)]">
          ＿＿＿＿
        </span>
      )}
    </span>
  ));
}

function parseDialogueLines(
  text: string
): Array<{ speaker?: string; line: string }> | null {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length < 2) return null;

  return rawLines.map((raw) => {
    const match = raw.match(/^(相手|あなた|A|B|友達|店員|上司)[：:\s]*(.+)$/);
    if (match) {
      return { speaker: match[1], line: match[2].trim() };
    }
    return { line: raw };
  });
}

export function ReviewSession() {
  const { showFurigana, updatePreferences, refreshProfile, uiLanguage, t } =
    useUser();
  const isJa = uiLanguage === "ja";

  const [dueCards, setDueCards] = useState<SrsCardRow[]>([]);
  const [allCards, setAllCards] = useState<SrsCardRow[]>([]);
  const [loadingDeck, setLoadingDeck] = useState(true);

  const [direction, setDirection] = useState<CardDirection>("cloze-ja");
  const [revealed, setRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [loadingCloze, setLoadingCloze] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentCard = dueCards[0] ?? null;

  const fetchDeck = useCallback(async () => {
    setLoadingDeck(true);
    try {
      const res = await fetch("/api/srs/cards", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load SRS deck");
      const jaDue = (data.dueCards ?? []).filter(
        (c: SrsCardRow) => c.language === "ja"
      );
      const jaAll = (data.allCards ?? []).filter(
        (c: SrsCardRow) => c.language === "ja"
      );
      setDueCards(jaDue);
      setAllCards(jaAll);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load SRS deck");
    } finally {
      setLoadingDeck(false);
    }
  }, []);

  useEffect(() => {
    void fetchDeck();
  }, [fetchDeck]);

  // Reset flip state & ensure 100% Japanese cloze context exists (generated once, persisted in DB)
  useEffect(() => {
    setRevealed(false);
    setShowHint(false);
    setError(null);

    if (!currentCard || direction !== "cloze-ja" || currentCard.clozeSentence) {
      setLoadingCloze(false);
      return;
    }

    let cancelled = false;
    setLoadingCloze(true);
    fetch("/api/srs/cloze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardId: currentCard.id }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.clozeSentence) return;
        const patch = {
          clozeSentence: data.clozeSentence as string,
          clozeHintJa: (data.clozeHintJa as string) || "",
          exampleSentence: (data.exampleSentence as string) || "",
        };
        setDueCards((prev) =>
          prev.map((c) => (c.id === currentCard.id ? { ...c, ...patch } : c))
        );
        setAllCards((prev) =>
          prev.map((c) => (c.id === currentCard.id ? { ...c, ...patch } : c))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCloze(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentCard?.id, currentCard?.clozeSentence, direction]);

  const handleCommitRating = useCallback(
    async (rating: RatingId) => {
      if (!currentCard || committing) return;

      setCommitting(true);
      setError(null);
      try {
        const passed = rating !== "again";
        const res = await fetch("/api/srs/review", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "commit",
            cardId: currentCard.id,
            exercisePrompt:
              direction === "cloze-ja"
                ? currentCard.clozeSentence || currentCard.naturalExpression
                : currentCard.naturalExpression,
            userResponse: "(flashcard)",
            rating,
            passed,
            aiFeedback: "",
            betterVersion: currentCard.naturalExpression,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to save review");

        const updatedCard: SrsCardRow = data.card;
        setDueCards((prev) => {
          const rest = prev.slice(1);
          return rating === "again" ? [...rest, updatedCard] : rest;
        });
        setAllCards((prev) =>
          prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
        );
        void refreshProfile();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to save review");
      } finally {
        setCommitting(false);
      }
    },
    [committing, currentCard, direction, refreshProfile]
  );

  // Keyboard shortcuts: Space/Enter to flip, 1-4 to rate
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!currentCard || committing) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (!revealed && (e.code === "Space" || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
        return;
      }

      if (revealed) {
        const match = RATINGS.find((r) => r.key === e.key);
        if (match) {
          e.preventDefault();
          void handleCommitRating(match.id);
        }
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [committing, currentCard, handleCommitRating, revealed]);

  async function handleDeleteCard(id: string) {
    const res = await fetch(`/api/srs/cards/${id}`, { method: "DELETE" });
    if (res.ok) {
      setDueCards((prev) => prev.filter((c) => c.id !== id));
      setAllCards((prev) => prev.filter((c) => c.id !== id));
    }
  }

  async function handleRegenerateCloze(cardId: string) {
    if (loadingCloze) return;
    setLoadingCloze(true);
    setError(null);
    try {
      const res = await fetch("/api/srs/cloze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, force: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to regenerate context");
      }
      const patch = {
        clozeSentence: data.clozeSentence as string,
        clozeHintJa: (data.clozeHintJa as string) || "",
        exampleSentence: (data.exampleSentence as string) || "",
      };
      setDueCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c))
      );
      setAllCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c))
      );
      void refreshProfile();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to regenerate context"
      );
    } finally {
      setLoadingCloze(false);
    }
  }

  const regLabel = currentCard
    ? (REGISTERS.ja.find((r) => r.id === currentCard.register)?.label ??
      currentCard.register)
    : "";

  return (
    <div className="space-y-6 animate-fade-in">
      <ShrineHeroBanner
        jpTitle={t.review.heroTitle}
        enSubtitle={
          isJa
            ? "英語に訳さず、日本語の文脈（穴埋め）からそのまま思い出すFSRSフラッシュカード。"
            : "Recall Japanese directly from 100% Japanese cloze context—no English translation needed."
        }
      />

      {/* Deck Summary & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-medium text-[var(--text-muted)]">
          {t.review.dueSummary(dueCards.length, allCards.length)}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setDirection((prev) =>
                prev === "cloze-ja" ? "jp-to-meaning" : "cloze-ja"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] transition-colors hover:border-[var(--brand)]/50"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--brand)]" />
            {direction === "cloze-ja"
              ? isJa
                ? "穴埋め（日本語のみ）"
                : "Japanese Cloze"
              : isJa
                ? "日本語 → 意味"
                : "Japanese → Meaning"}
          </button>

          <button
            type="button"
            onClick={() => updatePreferences({ showFurigana: !showFurigana })}
            className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{
              borderColor: showFurigana ? "var(--brand)" : "var(--border)",
              backgroundColor: showFurigana
                ? "var(--brand-soft)"
                : "var(--surface)",
              color: showFurigana ? "var(--brand)" : "var(--text-muted)",
            }}
          >
            {t.common.furigana}: {showFurigana ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-4 py-3 text-sm text-[var(--del-text)]">
          {error}
        </div>
      )}

      {/* Active Flashcard */}
      {loadingDeck ? (
        <div className="washi-card flex items-center justify-center rounded-2xl p-12 text-sm text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t.common.loading}
        </div>
      ) : currentCard ? (
        <section className="washi-card overflow-hidden rounded-2xl p-6 sm:p-8">
          {/* Card Meta */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 font-semibold text-[var(--text)]">
                {regLabel}
              </span>
              {currentCard.errorTag && (
                <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px]">
                  #{currentCard.errorTag}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span>{t.review.reps(currentCard.reps)}</span>
              {direction === "cloze-ja" && (
                <button
                  type="button"
                  disabled={loadingCloze || committing}
                  onClick={() => void handleRegenerateCloze(currentCard.id)}
                  title={
                    isJa
                      ? "会話コンテキストを再生成"
                      : "Regenerate Q&A dialogue context"
                  }
                  aria-label={
                    isJa
                      ? "会話コンテキストを再生成"
                      : "Regenerate Q&A dialogue context"
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--brand)]/30 hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] disabled:opacity-40"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loadingCloze ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">
                    {isJa ? "文脈を再生成" : "Refresh context"}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleDeleteCard(currentCard.id)}
                title={isJa ? "このカードを削除" : "Delete this card"}
                aria-label={isJa ? "このカードを削除" : "Delete this card"}
                className="inline-flex items-center gap-1 rounded-lg border border-transparent px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--del-text)]/30 hover:bg-[var(--del-bg)] hover:text-[var(--del-text)] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isJa ? "削除" : "Delete"}</span>
              </button>
            </div>
          </div>

          {/* Card Front */}
          <div className="flex min-h-[195px] flex-col items-center justify-center py-6 text-center">
            {direction === "cloze-ja" ? (
              <>
                {/* Always-visible Japanese occasion cue */}
                {currentCard.clozeHintJa ? (
                  <div
                    className="inline-flex max-w-xl items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold"
                    style={{
                      borderColor: "color-mix(in srgb, var(--brand) 30%, var(--border))",
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    <span>{isJa ? "場面：" : "Occasion: "}</span>
                    <span className="text-[var(--text)]">
                      {currentCard.clozeHintJa}
                    </span>
                  </div>
                ) : (
                  <p className="text-xs font-medium tracking-wider text-[var(--text-muted)]">
                    {isJa
                      ? "文脈に合う自然な日本語を思い出そう"
                      : "Recall the natural Japanese expression from context"}
                  </p>
                )}

                {loadingCloze ? (
                  <div className="mt-5 flex items-center gap-2 text-sm text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {isJa
                        ? "会話シチュエーションを準備中..."
                        : "Preparing Q&A dialogue context..."}
                    </span>
                  </div>
                ) : currentCard.clozeSentence ? (
                  (() => {
                    const dialogue = parseDialogueLines(currentCard.clozeSentence);
                    if (dialogue) {
                      return (
                        <div className="mt-5 w-full max-w-xl space-y-2.5 text-left">
                          {dialogue.map((turn, idx) => {
                            const isReply =
                              idx === dialogue.length - 1 ||
                              turn.speaker === "あなた" ||
                              turn.speaker === "B";
                            return (
                              <div
                                key={idx}
                                className={`flex ${isReply ? "justify-end" : "justify-start"}`}
                              >
                                <div
                                  className={`max-w-[90%] rounded-2xl border px-4 py-2.5 ${
                                    isReply
                                      ? "rounded-br-sm"
                                      : "rounded-bl-sm"
                                  }`}
                                  style={{
                                    borderColor: isReply
                                      ? "color-mix(in srgb, var(--brand) 40%, var(--border))"
                                      : "var(--border)",
                                    backgroundColor: isReply
                                      ? "var(--surface)"
                                      : "var(--bg)",
                                  }}
                                >
                                  <div
                                    className="mb-0.5 text-[10px] font-semibold"
                                    style={{
                                      color: isReply
                                        ? "var(--brand)"
                                        : "var(--text-muted)",
                                    }}
                                  >
                                    {turn.speaker ||
                                      (isReply
                                        ? isJa
                                          ? "あなた"
                                          : "You"
                                        : isJa
                                          ? "相手"
                                          : "Partner")}
                                  </div>
                                  <p
                                    className={`font-jp-serif leading-relaxed ${
                                      isReply
                                        ? "text-lg font-bold text-[var(--text)] sm:text-xl"
                                        : "text-sm font-medium text-[var(--text)] sm:text-base"
                                    }`}
                                  >
                                    {renderClozeSentence(turn.line)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    }
                    return (
                      <p className="font-jp-serif mt-4 max-w-2xl text-xl font-bold leading-loose text-[var(--text)] sm:text-2xl">
                        {renderClozeSentence(currentCard.clozeSentence)}
                      </p>
                    );
                  })()
                ) : (
                  <p className="mt-4 max-w-xl text-xl font-bold leading-relaxed text-[var(--text)]">
                    {currentCard.meaning}
                  </p>
                )}

                {!revealed && (currentCard.userAttempt || currentCard.meaning) && (
                  <div className="mt-4">
                    {showHint ? (
                      <div className="space-y-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
                        {currentCard.meaning && (
                          <p className="font-medium text-[var(--text)]">
                            {isJa ? "意味ヒント：" : "Meaning: "}
                            {currentCard.meaning}
                          </p>
                        )}
                        {currentCard.userAttempt && (
                          <p>
                            {isJa ? "以前の言い方：" : "Previous attempt: "}
                            <span className="line-through">
                              {currentCard.userAttempt}
                            </span>
                          </p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowHint(true)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--brand)]"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {isJa ? "さらにヒントを見る" : "Show extra hint"}
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <>
                <p className="text-xs font-medium tracking-wider text-[var(--text-muted)]">
                  {isJa
                    ? "この表現の意味とニュアンスを思い出そう"
                    : "Recall the meaning & nuance"}
                </p>
                <p className="font-jp-serif mt-3 text-2xl font-bold leading-relaxed text-[var(--text)] sm:text-3xl">
                  <RubyText
                    text={currentCard.naturalExpression}
                    furigana={currentCard.furigana}
                    showFurigana={showFurigana}
                  />
                </p>
                <div className="mt-3">
                  <SpeakButton text={currentCard.naturalExpression} />
                </div>
              </>
            )}
          </div>

          {/* Flip Button OR Answer + FSRS Ratings */}
          {!revealed ? (
            <div className="flex flex-col items-center gap-2 border-t border-[var(--border)] pt-5">
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-6 py-3 text-sm font-semibold text-[var(--brand-text)] shadow-sm transition-opacity hover:opacity-90"
              >
                <Eye className="h-4 w-4" />
                {isJa ? "答えを見る" : "Show Answer"}
              </button>
              <span className="text-[11px] text-[var(--text-muted)]">
                {isJa
                  ? "Space / Enter キーでも表示できます"
                  : "Press Space or Enter to flip"}
              </span>
            </div>
          ) : (
            <div className="space-y-5 border-t border-[var(--border)] pt-5 animate-fade-in">
              {/* Answer Panel */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-5 text-center">
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <p className="font-jp-serif text-2xl font-bold text-[var(--text)] sm:text-3xl">
                    <RubyText
                      text={currentCard.naturalExpression}
                      furigana={currentCard.furigana}
                      showFurigana={showFurigana}
                    />
                  </p>
                  <SpeakButton
                    key={`ans-${currentCard.id}`}
                    text={currentCard.naturalExpression}
                    autoPlay
                  />
                </div>

                {currentCard.exampleSentence && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-[var(--surface)] px-3.5 py-2.5">
                    <p className="font-jp-serif whitespace-pre-line text-left text-sm font-medium leading-relaxed text-[var(--text)]">
                      {currentCard.exampleSentence}
                    </p>
                    <SpeakButton text={currentCard.exampleSentence} />
                  </div>
                )}

                {currentCard.clozeHintJa && (
                  <p className="mt-2.5 text-xs font-medium text-[var(--text)]">
                    {currentCard.clozeHintJa}
                  </p>
                )}

                <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                  {currentCard.meaning}
                  {currentCard.usageNote ? ` · ${currentCard.usageNote}` : ""}
                </p>
              </div>

              {/* 4 FSRS Rating Buttons */}
              <div className="space-y-2">
                <p className="text-center text-xs text-[var(--text-muted)]">
                  {isJa
                    ? "記憶の定着度を選んでください（キー 1〜4）"
                    : "Rate how well you recalled it (keys 1–4)"}
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {RATINGS.map((r) => {
                    const labelInfo = t.review.ratings[r.id];
                    const isGood = r.id === "good";
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={committing}
                        onClick={() => handleCommitRating(r.id)}
                        className="rounded-xl border px-3 py-2.5 text-left transition-all hover:border-[var(--brand)] disabled:opacity-50"
                        style={{
                          borderColor: isGood
                            ? "var(--brand)"
                            : "var(--border)",
                          backgroundColor: isGood
                            ? "var(--brand)"
                            : "var(--surface)",
                          color: isGood
                            ? "var(--brand-text)"
                            : "var(--text)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-jp-serif text-sm font-bold">
                            {labelInfo.label}
                          </span>
                          <span className="rounded border border-current/25 px-1.5 py-0.2 text-[10px] opacity-75">
                            {r.key}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] opacity-80">
                          {labelInfo.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="washi-card rounded-2xl p-8 text-center">
          <div className="mb-2 flex justify-center">
            <HankoStamp char="済" size="md" title="All caught up" />
          </div>
          <p className="font-jp-serif text-base font-bold">
            {t.review.allDoneTitle}
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {allCards.length === 0 ? t.review.emptyDeck : t.review.noDueCards}
          </p>
        </section>
      )}

      {/* Saved Deck Overview */}
      {allCards.length > 0 && (
        <section className="washi-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {t.review.savedCardsTitle(allCards.length)}
            </h2>
            <AnkiSyncBar source="srs" />
          </div>
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {allCards.map((card) => {
              const dueDate = new Date(card.due);
              const isDue = dueDate <= new Date();
              const regLabel =
                REGISTERS.ja.find((r) => r.id === card.register)?.label ??
                card.register;

              return (
                <div
                  key={card.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-jp-serif font-bold">
                        <RubyText
                          text={card.naturalExpression}
                          furigana={card.furigana}
                          showFurigana={showFurigana}
                        />
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        ({regLabel})
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--text-muted)]">
                      {card.clozeHintJa || card.meaning} · {t.review.nextPrefix}:{" "}
                      {isDue ? t.review.dueNow : dueDate.toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <SpeakButton text={card.naturalExpression} />
                    <button
                      type="button"
                      onClick={() => handleDeleteCard(card.id)}
                      aria-label="Delete card"
                      className="rounded p-1.5 text-[var(--text-muted)] opacity-60 hover:opacity-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
