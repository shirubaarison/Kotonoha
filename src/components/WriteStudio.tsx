"use client";

import { useState, useRef, useEffect, type FormEvent, type KeyboardEvent } from "react";
import {
  Loader2,
  BookmarkPlus,
  Eye,
  EyeOff,
  RefreshCw,
  Send,
} from "lucide-react";
import { REGISTERS } from "@/lib/schemas";
import type { WritingEntryRow, WritingMode } from "@/db/schema";
import { RubyText } from "./RubyText";
import { DiffView } from "./DiffView";
import { HankoStamp, ShrineHeroBanner } from "./JapaneseMotifs";
import { SpeakButton } from "./SpeakButton";
import { useUser } from "./UserProvider";

interface GeneratedPrompt {
  prompt: string;
  furigana: string;
  targetWords: string[];
  hint: string;
}

const JA_REGISTERS = REGISTERS.ja;

export function WriteStudio() {
  const { user, showFurigana, updatePreferences, refreshProfile } = useUser();
  const [register, setRegister] = useState<string>("teineigo");
  const [mode, setMode] = useState<WritingMode>("prompt");
  const [lastXpNotice, setLastXpNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user?.defaultRegister) {
      setRegister(user.defaultRegister);
    }
  }, [user?.defaultRegister]);

  // Prompt mode state
  const [topic, setTopic] = useState("");
  const [includeTargetWords, setIncludeTargetWords] = useState(true);
  const [generatedPrompt, setGeneratedPrompt] = useState<GeneratedPrompt | null>(null);
  const [loadingPrompt, setLoadingPrompt] = useState(false);

  // React mode state
  const [sourceInput, setSourceInput] = useState("");

  // Main editor state
  const [userText, setUserText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Analysis result state
  const [entry, setEntry] = useState<WritingEntryRow | null>(null);
  const [activeRegisterTab, setActiveRegisterTab] = useState<string>("primary");
  const [savedGapIds, setSavedGapIds] = useState<Record<string, boolean>>({});
  const [savingGapId, setSavingGapId] = useState<string | null>(null);

  // Immediate recall state
  const [hideRewriteForRecall, setHideRewriteForRecall] = useState(false);
  const [recallText, setRecallText] = useState("");
  const [recallSaved, setRecallSaved] = useState(false);
  const [savingRecall, setSavingRecall] = useState(false);

  const mainFormRef = useRef<HTMLFormElement>(null);
  const recallFormRef = useRef<HTMLFormElement>(null);

  async function handleGeneratePrompt() {
    setLoadingPrompt(true);
    setError(null);
    try {
      const res = await fetch("/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          register,
          topic: topic.trim() || undefined,
          includeTargetWords,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate prompt");
      setGeneratedPrompt(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate prompt");
    } finally {
      setLoadingPrompt(false);
    }
  }

  async function handleAnalyze(e: FormEvent) {
    e.preventDefault();
    if (!userText.trim() || analyzing) return;

    setAnalyzing(true);
    setError(null);
    setSavedGapIds({});
    setRecallText("");
    setRecallSaved(false);
    setHideRewriteForRecall(false);
    setActiveRegisterTab("primary");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          register,
          mode,
          userText: userText.trim(),
          promptText: mode === "prompt" ? generatedPrompt?.prompt : undefined,
          sourceInput: mode === "react" ? sourceInput.trim() || undefined : undefined,
          targetWords: mode === "prompt" ? generatedPrompt?.targetWords ?? [] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      setEntry(data.entry);
      if (data.xpGained) {
        setLastXpNotice(`+${data.xpGained} XP`);
        refreshProfile();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleMainKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      mainFormRef.current?.requestSubmit();
    }
  }

  function handleRecallKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      e.preventDefault();
      recallFormRef.current?.requestSubmit();
    }
  }

  async function handleSaveGap(gapIndex: number) {
    if (!entry) return;
    const gap = entry.extractedGaps[gapIndex];
    if (!gap || savedGapIds[gap.id]) return;

    setSavingGapId(gap.id);
    try {
      const res = await fetch("/api/srs/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: entry.id,
          language: "ja",
          register: entry.register,
          userAttempt: gap.userAttempt,
          naturalExpression: gap.naturalExpression,
          furigana: gap.furigana || null,
          meaning: gap.meaning,
          usageNote: gap.usageNote,
          errorTag: gap.errorTag,
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Failed to save card");
      }
      setSavedGapIds((prev) => ({ ...prev, [gap.id]: true }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save card");
    } finally {
      setSavingGapId(null);
    }
  }

  async function handleSaveRecall(e: FormEvent) {
    e.preventDefault();
    if (!entry || !recallText.trim() || savingRecall) return;
    setSavingRecall(true);
    try {
      const res = await fetch(`/api/entries/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recallAttempt: recallText.trim() }),
      });
      if (res.ok) {
        const d = await res.json();
        setRecallSaved(true);
        setHideRewriteForRecall(false);
        if (d.xpGained) {
          setLastXpNotice(`+${d.xpGained} XP`);
          refreshProfile();
        }
      }
    } finally {
      setSavingRecall(false);
    }
  }

  const charCount = userText.replace(/\s/g, "").length;

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle="書く — 日本語アウトプット"
        enSubtitle="Turn your passive Japanese into natural writing. Pick a register, write a few sentences, and lock in your gaps with FSRS."
      />

      {/* Register, Furigana & Mode Controls */}
      <section className="washi-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Japanese Register Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              文体 Register
            </span>
            {JA_REGISTERS.map((r) => {
              const active = register === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRegister(r.id)}
                  title={r.hint}
                  className="rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors"
                  style={{
                    borderColor: active ? "var(--brand)" : "var(--border)",
                    backgroundColor: active ? "var(--brand)" : "var(--bg)",
                    color: active ? "var(--brand-text)" : "var(--text)",
                  }}
                >
                  {r.label}
                  <span className="ml-1 text-[10px] opacity-75">
                    {r.id === "tameguchi"
                      ? "Casual"
                      : r.id === "teineigo"
                        ? "Polite"
                        : "Business"}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Furigana toggle (persisted to Profile) */}
          <label
            className="flex cursor-pointer items-center gap-2 text-xs font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            <input
              type="checkbox"
              checked={showFurigana}
              onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
            />
            <span>ふりがな (Furigana)</span>
          </label>
        </div>

        {/* Mode Tabs */}
        <div
          className="mt-4 flex flex-wrap gap-1.5 border-t pt-3"
          style={{ borderColor: "var(--border)" }}
          role="tablist"
          aria-label="Writing mode"
        >
          {(
            [
              { id: "prompt", jp: "お題", label: "Guided Prompt" },
              { id: "react", jp: "感想", label: "React to Input" },
              { id: "free", jp: "自由", label: "Free Write" },
            ] as const
          ).map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(m.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors"
                style={{
                  borderColor: active ? "var(--brand)" : "transparent",
                  backgroundColor: active ? "var(--brand-soft)" : "transparent",
                  color: active ? "var(--brand)" : "var(--text-muted)",
                }}
              >
                <span className="font-jp-serif text-xs font-bold">{m.jp}</span>
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Mode-Specific Panel */}
        {mode === "prompt" && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="topic-input" className="sr-only">
                Optional topic
              </label>
              <input
                id="topic-input"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="テーマ（例：旅行、仕事、アニメ、食べ物、最近のニュース）..."
                className="min-w-48 flex-1 rounded-lg border px-3 py-1.5 text-sm outline-none"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
              <label
                className="flex cursor-pointer items-center gap-1.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <input
                  type="checkbox"
                  checked={includeTargetWords}
                  onChange={(e) => setIncludeTargetWords(e.target.checked)}
                />
                使いたい表現 (Target words)
              </label>
              <button
                type="button"
                onClick={handleGeneratePrompt}
                disabled={loadingPrompt}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-opacity disabled:opacity-60"
                style={{
                  backgroundColor: "var(--brand)",
                  color: "var(--brand-text)",
                }}
              >
                {loadingPrompt ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>{generatedPrompt ? "別のお題" : "お題を出す"}</span>
              </button>
            </div>

            {generatedPrompt && (
              <div
                className="rounded-xl border p-4"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-jp-serif text-base font-medium leading-relaxed">
                    <RubyText
                      text={generatedPrompt.prompt}
                      furigana={generatedPrompt.furigana}
                      showFurigana={showFurigana}
                    />
                  </p>
                  <SpeakButton text={generatedPrompt.prompt} />
                </div>
                {generatedPrompt.hint && (
                  <p className="mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                    Tip: {generatedPrompt.hint}
                  </p>
                )}
                {generatedPrompt.targetWords.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-xs font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      使ってみよう:
                    </span>
                    {generatedPrompt.targetWords.map((w) => {
                      const used = userText.includes(w);
                      return (
                        <span
                          key={w}
                          className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                          style={{
                            borderColor: used ? "var(--ins-text)" : "var(--border)",
                            backgroundColor: used ? "var(--ins-bg)" : "var(--surface)",
                            color: used ? "var(--ins-text)" : "var(--text)",
                          }}
                        >
                          {used ? "✓ " : ""}
                          {w}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {mode === "react" && (
          <div className="mt-3">
            <label
              htmlFor="source-input"
              className="mb-1 block text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              読んだ記事・ツイート・セリフを貼り付けて、下で感想や要約を書こう
            </label>
            <textarea
              id="source-input"
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              lang="ja"
              placeholder="ここに日本語の文章やニュースの一部を貼り付け..."
              className="auto-grow-textarea-sm rounded-lg border p-3 text-sm outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            />
          </div>
        )}
      </section>

      {/* Main Writing Form */}
      <form
        ref={mainFormRef}
        onSubmit={handleAnalyze}
        className="washi-card rounded-2xl p-4 sm:p-5"
      >
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="writing-editor" className="font-jp-serif text-sm font-bold">
            あなたの文章
          </label>
          <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
            {charCount}文字
          </span>
        </div>

        <textarea
          id="writing-editor"
          value={userText}
          onChange={(e) => setUserText(e.target.value)}
          onKeyDown={handleMainKeyDown}
          lang="ja"
          placeholder="ここに2〜5文ほど日本語で書いてみてください。完璧じゃなくて大丈夫——まずは思いついたまま出してみよう。"
          className="auto-grow-textarea rounded-xl border p-3.5 text-base leading-relaxed outline-none"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--bg)",
          }}
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            <kbd
              className="rounded border px-1 py-0.5 text-[11px]"
              style={{ borderColor: "var(--border)" }}
            >
              Ctrl/Cmd + Enter
            </kbd>{" "}
            で添削する
          </span>
          <button
            type="submit"
            disabled={analyzing || !userText.trim()}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-50"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-text)",
            }}
          >
            {analyzing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{analyzing ? "添削中..." : "添削＆ネイティブ表現を見る"}</span>
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border px-3 py-2 text-sm"
            style={{
              backgroundColor: "var(--del-bg)",
              color: "var(--del-text)",
              borderColor: "var(--del-text)",
            }}
          >
            {error}
          </p>
        )}
      </form>

      {/* 3-Tier Feedback Results */}
      {entry && (
        <section className="space-y-4">
          {/* Tier 1: Minimal Fix Diff */}
          <div className="washi-card rounded-2xl p-4 sm:p-5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                一. 最小修正 Minimal Fix
              </h2>
              <div className="flex flex-wrap gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                {entry.errorTags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
            </div>
            <DiffView
              original={entry.userText}
              fixed={entry.minimalFix}
              language="ja"
            />
          </div>

          {/* Tier 2: Native Rewrite + Register Switcher */}
          <div className="washi-card rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                二. 自然な日本語 Native Rewrite
              </h2>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveRegisterTab("primary")}
                  className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                  style={{
                    borderColor:
                      activeRegisterTab === "primary" ? "var(--brand)" : "var(--border)",
                    backgroundColor:
                      activeRegisterTab === "primary" ? "var(--brand)" : "transparent",
                    color:
                      activeRegisterTab === "primary"
                        ? "var(--brand-text)"
                        : "var(--text-muted)",
                  }}
                >
                  {JA_REGISTERS.find((r) => r.id === entry.register)?.label ??
                    entry.register}
                </button>
                {entry.altRegisters.map((alt) => (
                  <button
                    key={alt.register}
                    type="button"
                    onClick={() => setActiveRegisterTab(alt.register)}
                    className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                    style={{
                      borderColor:
                        activeRegisterTab === alt.register
                          ? "var(--brand)"
                          : "var(--border)",
                      backgroundColor:
                        activeRegisterTab === alt.register
                          ? "var(--brand)"
                          : "transparent",
                      color:
                        activeRegisterTab === alt.register
                          ? "var(--brand-text)"
                          : "var(--text-muted)",
                    }}
                  >
                    {alt.label}
                  </button>
                ))}
              </div>
            </div>

            {hideRewriteForRecall ? (
              <div
                className="rounded-xl border border-dashed p-4 text-center text-sm"
                style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
              >
                下の「記憶から書き直す」練習のため隠しています。
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-jp-serif whitespace-pre-wrap text-base leading-loose">
                  {activeRegisterTab === "primary" ? (
                    <RubyText
                      text={entry.nativeRewrite}
                      furigana={entry.nativeRewriteFurigana}
                      showFurigana={showFurigana}
                    />
                  ) : (
                    (() => {
                      const alt = entry.altRegisters.find(
                        (a) => a.register === activeRegisterTab
                      );
                      return alt ? (
                        <RubyText
                          text={alt.text}
                          furigana={alt.furigana}
                          showFurigana={showFurigana}
                        />
                      ) : null;
                    })()
                  )}
                </p>
                <div className="flex items-center justify-between gap-2">
                  <SpeakButton
                    text={
                      activeRegisterTab === "primary"
                        ? entry.nativeRewrite
                        : entry.altRegisters.find(
                            (a) => a.register === activeRegisterTab
                          )?.text || entry.nativeRewrite
                    }
                    label="音声で聴く"
                  />
                  {lastXpNotice && (
                    <span className="text-xs font-bold" style={{ color: "var(--brand)" }}>
                      {lastXpNotice}
                    </span>
                  )}
                </div>
              </div>
            )}

            {entry.notes.length > 0 && (
              <div
                className="mt-4 space-y-2 border-t pt-3"
                style={{ borderColor: "var(--border)" }}
              >
                <h3
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  ポイント · Why it sounds more natural
                </h3>
                <ul className="space-y-1.5 text-sm">
                  {entry.notes.map((n, i) => (
                    <li key={i} className="leading-relaxed">
                      <span className="font-semibold">{n.title}:</span>{" "}
                      <span style={{ color: "var(--text-muted)" }}>{n.explanation}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Tier 3: Extracted Gaps -> Save to Output SRS */}
          {entry.extractedGaps.length > 0 && (
            <div className="washi-card rounded-2xl p-4 sm:p-5">
              <h2
                className="mb-3 text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                三. 表現ギャップ → SRSへ登録
              </h2>
              <div className="space-y-2.5">
                {entry.extractedGaps.map((gap, idx) => {
                  const isSaved = Boolean(savedGapIds[gap.id]);
                  return (
                    <div
                      key={gap.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                      style={{
                        backgroundColor: "var(--surface-muted)",
                        borderColor: "var(--border)",
                      }}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="line-through opacity-70">{gap.userAttempt}</span>
                          <span style={{ color: "var(--brand)" }}>→</span>
                          <span className="font-jp-serif text-base font-bold">
                            <RubyText
                              text={gap.naturalExpression}
                              furigana={gap.furigana}
                              showFurigana={showFurigana}
                            />
                          </span>
                          <SpeakButton text={gap.naturalExpression} />
                        </div>
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                          <span className="font-medium">{gap.meaning}</span> — {gap.usageNote}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveGap(idx)}
                        disabled={isSaved || savingGapId === gap.id}
                        className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-80"
                        style={{
                          borderColor: isSaved ? "var(--brand)" : "var(--border)",
                          backgroundColor: isSaved ? "var(--brand-soft)" : "var(--surface)",
                          color: isSaved ? "var(--brand)" : "var(--text)",
                        }}
                      >
                        {isSaved ? (
                          <>
                            <HankoStamp char="済" title="Saved to SRS" />
                            <span>登録済み</span>
                          </>
                        ) : savingGapId === gap.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" />
                            <span>SRSに登録</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 4: Immediate Recall ("Rewrite from Memory") */}
          {entry.recallTarget && (
            <form
              ref={recallFormRef}
              onSubmit={handleSaveRecall}
              className="washi-card rounded-2xl p-4 sm:p-5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  四. 定着チェック · Rewrite from Memory
                </h2>
                <button
                  type="button"
                  onClick={() => setHideRewriteForRecall((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold"
                  style={{ color: "var(--brand)" }}
                >
                  {hideRewriteForRecall ? (
                    <>
                      <Eye className="h-3.5 w-3.5" /> ネイティブ表現を見る
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> ネイティブ表現を隠す
                    </>
                  )}
                </button>
              </div>
              <p className="mb-2 text-xs" style={{ color: "var(--text-muted)" }}>
                上の表現を隠して、一番大事な一文を記憶から書き直してみよう（Enterで保存・Shift+Enterで改行）。
              </p>
              <label htmlFor="recall-input" className="sr-only">
                Rewrite from memory
              </label>
              <textarea
                id="recall-input"
                value={recallText}
                onChange={(e) => {
                  setRecallText(e.target.value);
                  setRecallSaved(false);
                }}
                onKeyDown={handleRecallKeyDown}
                lang="ja"
                placeholder="自然な表現を思い出しながら入力..."
                className="auto-grow-textarea-sm rounded-xl border p-3 text-sm outline-none"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
              <div className="mt-2.5 flex items-center justify-between gap-2">
                {recallSaved ? (
                  <span
                    className="inline-flex items-center gap-2 text-xs font-medium"
                    style={{ color: "var(--ins-text)" }}
                  >
                    <HankoStamp char="良" title="Completed" />
                    <span>保存しました！お手本：「{entry.recallTarget}」</span>
                  </span>
                ) : (
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                    IME変換のEnterは誤送信されません
                  </span>
                )}
                <button
                  type="submit"
                  disabled={!recallText.trim() || savingRecall}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>確認＆保存</span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
