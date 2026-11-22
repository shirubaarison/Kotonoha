"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  BookmarkPlus,
  Loader2,
  RefreshCw,
  Send,
} from "lucide-react";
import { REGISTERS } from "@/lib/schemas";
import {
  REACTION_DRILLS,
  REGISTER_SHIFT_DRILLS,
  SCENE_DRILLS,
} from "@/lib/drills";
import { getUrlParam, pushUrlParams } from "@/lib/spa-url";
import type { WritingEntryRow } from "@/db/schema";
import { DiffView } from "./DiffView";
import { HankoStamp, ShrineHeroBanner } from "./JapaneseMotifs";
import { RubyText } from "./RubyText";
import { SpeakButton } from "./SpeakButton";
import { SaveToNotesButton } from "./SaveToNotesButton";
import { FluencyDrill } from "./FluencyDrill";
import { useUser } from "./UserProvider";

type DrillTab = "diary" | "react" | "shift" | "scene" | "fluency";

const JA_REGISTERS = REGISTERS.ja;

function registerLabel(id: string): string {
  return JA_REGISTERS.find((r) => r.id === id)?.label ?? id;
}

export function PracticeStudio() {
  const { user, showFurigana, updatePreferences, refreshProfile, t } = useUser();
  const [tab, setTab] = useState<DrillTab>("diary");
  const [register, setRegister] = useState<string>("teineigo");

  // 1. 三行日記 (3-Line Micro-Diary)
  const [lineFact, setLineFact] = useState("");
  const [lineFeeling, setLineFeeling] = useState("");
  const [lineTomorrow, setLineTomorrow] = useState("");

  // 2. 文体変換 (Register-Shift)
  const [shiftIdx, setShiftIdx] = useState(0);
  const [shiftText, setShiftText] = useState("");

  // 5. 情景描写 (Scene Description)
  const [sceneIdx, setSceneIdx] = useState(0);
  const [sceneText, setSceneText] = useState("");

  // 6. ひとこと反応 (100% Japanese Reaction / Continuation)
  const [reactIdx, setReactIdx] = useState(0);
  const [reactText, setReactText] = useState("");

  // Shared analysis result
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entry, setEntry] = useState<WritingEntryRow | null>(null);
  const [activeRegisterTab, setActiveRegisterTab] = useState("primary");
  const [savedGapIds, setSavedGapIds] = useState<Record<string, boolean>>({});
  const [savingGapId, setSavingGapId] = useState<string | null>(null);
  const [xpNotice, setXpNotice] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (user?.defaultRegister) {
      setRegister(user.defaultRegister);
    }
  }, [user?.defaultRegister]);

  // Restore Practice tab from SPA URL & handle browser Back/Forward
  useEffect(() => {
    const validTabs = new Set<DrillTab>(["diary", "react", "shift", "scene", "fluency"]);
    function syncTabFromUrl() {
      const param = getUrlParam("tab") as DrillTab | null;
      if (param && validTabs.has(param)) {
        setTab(param);
      } else if (!param) {
        setTab("diary");
      }
    }
    syncTabFromUrl();
    window.addEventListener("popstate", syncTabFromUrl);
    return () => window.removeEventListener("popstate", syncTabFromUrl);
  }, []);

  function selectTab(next: DrillTab) {
    setTab(next);
    pushUrlParams({ tab: next === "diary" ? null : next });
  }

  const currentShift = REGISTER_SHIFT_DRILLS[shiftIdx % REGISTER_SHIFT_DRILLS.length];
  const currentScene = SCENE_DRILLS[sceneIdx % SCENE_DRILLS.length];
  const currentReaction = REACTION_DRILLS[reactIdx % REACTION_DRILLS.length];

  function getSubmissionPayload() {
    if (tab === "diary") {
      const combined = [lineFact.trim(), lineFeeling.trim(), lineTomorrow.trim()]
        .filter(Boolean)
        .join("\n");
      return {
        userText: combined,
        register,
        mode: "free" as const,
        promptText:
          "三行日記（1行目：今日の出来事 / 2行目：気持ち・感想 / 3行目：明日の予定や目標）",
        sourceInput: undefined,
        targetWords: [] as string[],
      };
    }

    if (tab === "react") {
      return {
        userText: reactText.trim(),
        register,
        mode: "react" as const,
        promptText: `ひとこと反応（${currentReaction.tag}）：${currentReaction.cue}`,
        sourceInput: currentReaction.post,
        targetWords: [] as string[],
      };
    }

    if (tab === "shift") {
      return {
        userText: shiftText.trim(),
        register: currentShift.targetRegister,
        mode: "react" as const,
        promptText: `文体変換：${registerLabel(currentShift.sourceRegister)} → ${registerLabel(currentShift.targetRegister)}（${currentShift.situation}）`,
        sourceInput: currentShift.sourceText,
        targetWords: [] as string[],
      };
    }

    return {
      userText: sceneText.trim(),
      register,
      mode: "prompt" as const,
      promptText: `情景描写「${currentScene.title}」：${currentScene.prompt}`,
      sourceInput: undefined,
      targetWords: currentScene.vocabSparks,
    };
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const payload = getSubmissionPayload();
    if (!payload.userText || analyzing) return;

    setAnalyzing(true);
    setError(null);
    setSavedGapIds({});
    setActiveRegisterTab("primary");
    setXpNotice(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "添削に失敗しました");
      setEntry(data.entry);
      if (data.xpGained) {
        setXpNotice(`+${data.xpGained} XP`);
        refreshProfile();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "添削に失敗しました");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleShortcutKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      formRef.current?.requestSubmit();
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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save card");
    } finally {
      setSavingGapId(null);
    }
  }

  const canSubmit =
    tab === "diary"
      ? Boolean(lineFact.trim() || lineFeeling.trim() || lineTomorrow.trim())
      : tab === "shift"
        ? Boolean(shiftText.trim())
        : Boolean(sceneText.trim());

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle={t.practice.heroTitle}
        enSubtitle={t.practice.heroSubtitle}
      />

      {/* Mode Switcher + Furigana */}
      <section className="washi-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Writing drill mode">
            {(["diary", "react", "shift", "scene", "fluency"] as const).map((m) => {
              const active = tab === m;
              const label =
                m === "fluency"
                  ? "4/3/2 スピーキング"
                  : m === "react"
                    ? "ひとこと反応"
                    : t.practice.tabs[m];
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    selectTab(m);
                    setEntry(null);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm"
                  style={{
                    borderColor: active ? "var(--brand)" : "var(--border)",
                    backgroundColor: active ? "var(--brand-soft)" : "var(--bg)",
                    color: active ? "var(--brand)" : "var(--text-muted)",
                  }}
                >
                  <span className="font-jp-serif font-bold">{label}</span>
                </button>
              );
            })}
          </div>

          <label
            className="flex cursor-pointer items-center gap-2 text-xs font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            <input
              type="checkbox"
              checked={showFurigana}
              onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
            />
            <span>{t.common.furigana}</span>
          </label>
        </div>

        {/* Register selector for Diary & Scene modes */}
        {tab !== "shift" && tab !== "fluency" && (
          <div
            className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3"
            style={{ borderColor: "var(--border)" }}
          >
            <span
              className="text-xs font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              {t.practice.registerLabel}:
            </span>
            {JA_REGISTERS.map((r) => {
              const active = register === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRegister(r.id)}
                  className="rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                  style={{
                    borderColor: active ? "var(--brand)" : "var(--border)",
                    backgroundColor: active ? "var(--brand)" : "var(--bg)",
                    color: active ? "var(--brand-text)" : "var(--text)",
                  }}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 4/3/2 Speaking Fluency Drill OR Active Writing Drill Form */}
      {tab === "fluency" ? (
        <FluencyDrill />
      ) : (
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="washi-card space-y-4 rounded-2xl p-4 sm:p-5"
      >
        {tab === "diary" && (
          <div className="space-y-3.5">
            <div>
              <h2 className="font-jp-serif text-base font-bold">{t.practice.diaryTitle}</h2>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                {t.practice.diaryHint}
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="diary-line-1"
                  className="mb-1 block text-xs font-semibold"
                >
                  {t.practice.diaryLine1}
                </label>
                <textarea
                  id="diary-line-1"
                  value={lineFact}
                  onChange={(e) => setLineFact(e.target.value)}
                  onKeyDown={handleShortcutKeyDown}
                  lang="ja"
                  placeholder={t.practice.diaryLine1Placeholder}
                  className="auto-grow-textarea-sm rounded-xl border p-3 text-sm outline-none"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                />
              </div>

              <div>
                <label
                  htmlFor="diary-line-2"
                  className="mb-1 block text-xs font-semibold"
                >
                  {t.practice.diaryLine2}
                </label>
                <textarea
                  id="diary-line-2"
                  value={lineFeeling}
                  onChange={(e) => setLineFeeling(e.target.value)}
                  onKeyDown={handleShortcutKeyDown}
                  lang="ja"
                  placeholder={t.practice.diaryLine2Placeholder}
                  className="auto-grow-textarea-sm rounded-xl border p-3 text-sm outline-none"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                />
              </div>

              <div>
                <label
                  htmlFor="diary-line-3"
                  className="mb-1 block text-xs font-semibold"
                >
                  {t.practice.diaryLine3}
                </label>
                <textarea
                  id="diary-line-3"
                  value={lineTomorrow}
                  onChange={(e) => setLineTomorrow(e.target.value)}
                  onKeyDown={handleShortcutKeyDown}
                  lang="ja"
                  placeholder={t.practice.diaryLine3Placeholder}
                  className="auto-grow-textarea-sm rounded-xl border p-3 text-sm outline-none"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                />
              </div>
            </div>
          </div>
        )}

        {tab === "shift" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold" style={{ color: "var(--brand)" }}>
                  {registerLabel(currentShift.sourceRegister)} →{" "}
                  {registerLabel(currentShift.targetRegister)}
                </div>
                <h2 className="font-jp-serif mt-0.5 text-base font-bold">
                  {currentShift.situation}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShiftIdx((i) => i + 1);
                  setShiftText("");
                  setEntry(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.practice.nextPrompt}</span>
              </button>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-jp-serif text-base font-medium leading-loose">
                  <RubyText
                    text={currentShift.sourceText}
                    furigana={currentShift.sourceFurigana}
                    showFurigana={showFurigana}
                  />
                </p>
                <SpeakButton text={currentShift.sourceText} />
              </div>
            </div>

            <div>
              <label
                htmlFor="shift-editor"
                className="mb-1 block text-xs font-semibold"
              >
                「{registerLabel(currentShift.targetRegister)}」に書き換えてみよう
              </label>
              <textarea
                id="shift-editor"
                value={shiftText}
                onChange={(e) => setShiftText(e.target.value)}
                onKeyDown={handleShortcutKeyDown}
                lang="ja"
                placeholder={`同じ意味を自然な${registerLabel(currentShift.targetRegister)}で表現...`}
                className="auto-grow-textarea-sm rounded-xl border p-3 text-base outline-none"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              />
            </div>
          </div>
        )}

        {tab === "react" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand)]">
                  {currentReaction.tag}
                </span>
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {currentReaction.author}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReactIdx((i) => i + 1);
                  setReactText("");
                  setEntry(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.practice.nextPrompt}</span>
              </button>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-jp-serif text-base font-medium leading-loose text-[var(--text)]">
                  {currentReaction.post}
                </p>
                <SpeakButton text={currentReaction.post} />
              </div>
            </div>

            <div>
              <label
                htmlFor="react-editor"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                {currentReaction.cue}
              </label>
              <textarea
                id="react-editor"
                value={reactText}
                onChange={(e) => setReactText(e.target.value)}
                onKeyDown={handleShortcutKeyDown}
                lang="ja"
                placeholder="英語に訳さず、頭に浮かんだ日本語でそのまま返してみよう..."
                className="auto-grow-textarea-sm w-full rounded-xl border p-3 text-base outline-none"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              />
            </div>
          </div>
        )}

        {tab === "scene" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-jp-serif text-base font-bold">
                {currentScene.title}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSceneIdx((i) => i + 1);
                  setSceneText("");
                  setEntry(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t.practice.nextScene}</span>
              </button>
            </div>

            <div
              className="overflow-hidden rounded-xl border"
              style={{ borderColor: "var(--border)" }}
            >
              <img
                src={currentScene.image}
                alt={currentScene.imageAlt}
                className="aspect-[16/9] w-full object-cover"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-sm">{currentScene.prompt}</p>
              <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                <span>{t.practice.vocabSparks}:</span>
                {currentScene.vocabSparks.map((w) => {
                  const used = sceneText.includes(w);
                  return (
                    <span
                      key={w}
                      className="rounded-md border px-2 py-0.5 font-medium"
                      style={{
                        borderColor: used ? "var(--ins-text)" : "var(--border)",
                        backgroundColor: used ? "var(--ins-bg)" : "var(--surface-muted)",
                        color: used ? "var(--ins-text)" : "var(--text)",
                      }}
                    >
                      {used ? "✓ " : ""}
                      {w}
                    </span>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="scene-editor"
                className="mb-1 block text-xs font-semibold"
              >
                {t.practice.sceneEditorLabel}
              </label>
              <textarea
                id="scene-editor"
                value={sceneText}
                onChange={(e) => setSceneText(e.target.value)}
                onKeyDown={handleShortcutKeyDown}
                lang="ja"
                placeholder={t.practice.sceneEditorPlaceholder}
                className="auto-grow-textarea rounded-xl border p-3.5 text-base leading-relaxed outline-none"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            {t.practice.shortcutHint}
          </span>
          <button
            type="submit"
            disabled={!canSubmit || analyzing}
            className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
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
            <span>{analyzing ? t.practice.submitting : t.practice.submit}</span>
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border px-3 py-2 text-sm"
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
      )}

      {/* 3-Tier Feedback */}
      {entry && (
        <section className="animate-fade-up space-y-4">
          <div className="washi-card rounded-2xl p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t.practice.minimalFixTitle}
              </h3>
              {xpNotice && (
                <span className="text-xs font-bold" style={{ color: "var(--brand)" }}>
                  {xpNotice}
                </span>
              )}
            </div>
            <DiffView
              original={entry.userText}
              fixed={entry.minimalFix}
              language="ja"
            />
          </div>

          <div className="washi-card rounded-2xl p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t.practice.nativeRewriteTitle}
              </h3>
              <div className="flex flex-wrap gap-1">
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
                  {registerLabel(entry.register)}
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
              <SpeakButton
                text={
                  activeRegisterTab === "primary"
                    ? entry.nativeRewrite
                    : entry.altRegisters.find(
                        (a) => a.register === activeRegisterTab
                      )?.text || entry.nativeRewrite
                }
                label={t.common.listen}
              />
            </div>

            {entry.notes.length > 0 && (
              <div
                className="mt-4 space-y-1.5 border-t pt-3 text-sm"
                style={{ borderColor: "var(--border)" }}
              >
                {entry.notes.map((n, i) => (
                  <p key={i} className="leading-relaxed">
                    <span className="font-semibold">{n.title}:</span>{" "}
                    <span style={{ color: "var(--text-muted)" }}>{n.explanation}</span>
                  </p>
                ))}
              </div>
            )}
          </div>

          {entry.extractedGaps.length > 0 && (
            <div className="washi-card rounded-2xl p-4 sm:p-5">
              <h3
                className="mb-3 text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                {t.practice.gapsTitle}
              </h3>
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

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <SaveToNotesButton
                          quote={gap.naturalExpression}
                          body={`${gap.meaning} — ${gap.usageNote}（元の表現: ${gap.userAttempt}）`}
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveGap(idx)}
                          disabled={isSaved || savingGapId === gap.id}
                          className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-80"
                          style={{
                            borderColor: isSaved ? "var(--brand)" : "var(--border)",
                            backgroundColor: isSaved ? "var(--brand-soft)" : "var(--surface)",
                            color: isSaved ? "var(--brand)" : "var(--text)",
                          }}
                        >
                          {isSaved ? (
                            <>
                              <HankoStamp char="済" title={t.common.savedToSrs} />
                              <span>{t.common.savedToSrs}</span>
                            </>
                          ) : savingGapId === gap.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              <span>{t.common.saveToSrs}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
