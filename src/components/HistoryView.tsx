"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  Loader2,
  Trash2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { ExtractedGap, RoleplaySessionRow, WritingEntryRow } from "@/db/schema";
import { getUrlParam, pushUrlParams } from "@/lib/spa-url";
import { REGISTERS } from "@/lib/schemas";
import { DiffView } from "./DiffView";
import { RubyText } from "./RubyText";
import { HankoStamp, ShrineHeroBanner } from "./JapaneseMotifs";
import { SpeakButton } from "./SpeakButton";
import { SaveToNotesButton } from "./SaveToNotesButton";
import { useUser } from "./UserProvider";

type HistoryTab = "roleplay" | "chat" | "live" | "practice" | "diary";

function getSessionKind(
  session: RoleplaySessionRow
): "roleplay" | "chat" | "live" {
  const sid = session.scenarioId ?? "";
  if (sid.startsWith("line-") || sid.startsWith("sns-")) return "chat";
  if (sid.startsWith("live:") || sid.startsWith("live-")) return "live";
  return "roleplay";
}

function getPracticeKind(entry: WritingEntryRow): "diary" | "shift" | "scene" {
  if (entry.mode === "free" || entry.promptText?.includes("三行日記")) {
    return "diary";
  }
  if (entry.mode === "react" || entry.promptText?.includes("文体変換")) {
    return "shift";
  }
  return "scene";
}

export function HistoryView() {
  const { showFurigana, updatePreferences, uiLanguage, t } = useUser();
  const [tab, setTab] = useState<HistoryTab>("roleplay");
  const [sessions, setSessions] = useState<RoleplaySessionRow[]>([]);
  const [entries, setEntries] = useState<WritingEntryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeRegByEntry, setActiveRegByEntry] = useState<Record<string, string>>({});
  const [savedGapIds, setSavedGapIds] = useState<Record<string, boolean>>({});
  const [savingGapId, setSavingGapId] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [rpRes, entriesRes] = await Promise.all([
        fetch("/api/roleplay/sessions", { cache: "no-store" }),
        fetch("/api/entries?language=ja", { cache: "no-store" }),
      ]);
      const [rpData, entriesData] = await Promise.all([
        rpRes.json(),
        entriesRes.json(),
      ]);

      const activeSessions = (rpData.sessions ?? []).filter(
        (s: RoleplaySessionRow) =>
          s.language === "ja" &&
          (Boolean(s.review) || s.messages.some((m) => m.role === "user"))
      );
      setSessions(activeSessions);
      setEntries(entriesData.entries ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const valid = new Set<HistoryTab>([
      "roleplay",
      "chat",
      "live",
      "practice",
      "diary",
    ]);
    function syncFromUrl() {
      const param = getUrlParam("tab") as HistoryTab | null;
      if (param && valid.has(param)) {
        setTab(param);
      } else if (!param) {
        setTab("roleplay");
      }
    }
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  function selectHistoryTab(next: HistoryTab) {
    setTab(next);
    pushUrlParams({ tab: next === "roleplay" ? null : next });
  }

  const roleplayOnly = useMemo(
    () => sessions.filter((s) => getSessionKind(s) === "roleplay"),
    [sessions]
  );
  const chatOnly = useMemo(
    () => sessions.filter((s) => getSessionKind(s) === "chat"),
    [sessions]
  );
  const liveOnly = useMemo(
    () => sessions.filter((s) => getSessionKind(s) === "live"),
    [sessions]
  );
  const visibleSessions =
    tab === "chat" ? chatOnly : tab === "live" ? liveOnly : roleplayOnly;

  const filteredEntries = useMemo(() => {
    if (tab === "diary") {
      return entries.filter((e) => getPracticeKind(e) === "diary");
    }
    return entries;
  }, [entries, tab]);

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      for (const tag of s.review?.errorTags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    for (const e of entries) {
      for (const tag of e.errorTags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [sessions, entries]);

  async function handleDeleteSession(id: string) {
    await fetch(`/api/roleplay/sessions/${id}`, { method: "DELETE" });
    await loadAll();
  }

  async function handleDeleteEntry(id: string) {
    await fetch(`/api/entries/${id}`, { method: "DELETE" });
    await loadAll();
  }

  async function handleSaveGap(opts: {
    entryId: string | null;
    register: string;
    gap: ExtractedGap;
  }) {
    if (savedGapIds[opts.gap.id] || savingGapId) return;
    setSavingGapId(opts.gap.id);
    try {
      const res = await fetch("/api/srs/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: opts.entryId,
          language: "ja",
          register: opts.register,
          userAttempt: opts.gap.userAttempt,
          naturalExpression: opts.gap.naturalExpression,
          furigana: opts.gap.furigana || null,
          meaning: opts.gap.meaning,
          usageNote: opts.gap.usageNote,
          errorTag: opts.gap.errorTag,
        }),
      });
      if (res.ok) {
        setSavedGapIds((prev) => ({ ...prev, [opts.gap.id]: true }));
      }
    } finally {
      setSavingGapId(null);
    }
  }

  const activeCount =
    tab === "roleplay" || tab === "chat" || tab === "live"
      ? visibleSessions.length
      : filteredEntries.length;

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle={t.history.heroTitle}
        enSubtitle={t.history.heroSubtitle}
      />

      {/* Tabs & Furigana Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="History type">
          {(
            [
              { id: "roleplay", label: `${t.history.tabs.roleplay} (${roleplayOnly.length})` },
              { id: "chat", label: `${t.nav.chat} (${chatOnly.length})` },
              { id: "live", label: `${t.nav.live} (${liveOnly.length})` },
              {
                id: "diary",
                label: `${t.history.tabs.diaryOnly} (${entries.filter((e) => getPracticeKind(e) === "diary").length})`,
              },
              { id: "practice", label: `${t.history.tabs.practice} (${entries.length})` },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  selectHistoryTab(item.id);
                  setExpandedId(null);
                }}
                className="rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  borderColor: active ? "var(--brand)" : "var(--border)",
                  backgroundColor: active ? "var(--brand)" : "var(--surface)",
                  color: active ? "var(--brand-text)" : "var(--text-muted)",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-3 text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          <span>{t.history.countLabel(activeCount)}</span>
          <label className="flex cursor-pointer items-center gap-1.5 font-medium">
            <input
              type="checkbox"
              checked={showFurigana}
              onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
            />
            {t.common.furigana}
          </label>
        </div>
      </div>

      {/* Top Recurring Blind Spots */}
      {topTags.length > 0 && (
        <section className="washi-card rounded-2xl p-4 sm:p-5">
          <h2
            className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {t.history.blindSpotsTitle}
          </h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
            {topTags.map((tg) => (
              <span key={tg.tag} className="inline-flex items-baseline gap-1">
                <span className="font-medium" style={{ color: "var(--text)" }}>
                  #{tg.tag}
                </span>
                <span style={{ color: "var(--text-muted)" }}>({tg.count})</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* List Content */}
      {loading ? (
        <div
          className="flex items-center justify-center py-12"
          style={{ color: "var(--text-muted)" }}
        >
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t.common.loading}
        </div>
      ) : tab === "roleplay" || tab === "chat" || tab === "live" ? (
        visibleSessions.length === 0 ? (
          <div
            className="washi-card rounded-2xl p-8 text-center text-sm"
            style={{ color: "var(--text-muted)" }}
          >
            {tab === "chat"
              ? "まだLINE風チャットの履歴がありません。"
              : tab === "live"
                ? "まだフリートークの履歴がありません。"
                : t.history.emptyRoleplay}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleSessions.map((session) => {
              const expanded = expandedId === session.id;
              const regLabel =
                REGISTERS.ja.find((r) => r.id === session.register)?.label ??
                session.register;
              const userTurns = session.messages.filter((m) => m.role === "user").length;

              return (
                <article key={session.id} className="washi-card rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : session.id)}
                      className="flex-1 text-left"
                    >
                      <div
                        className="flex flex-wrap items-center gap-2 text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {session.review && <HankoStamp char="済" title="Completed" />}
                        <span className="font-semibold" style={{ color: "var(--brand)" }}>
                          {regLabel}
                        </span>
                        <span>·</span>
                        <span>
                          {userTurns}
                          {t.history.turnsSuffix}
                        </span>
                        <span>·</span>
                        <span>{new Date(session.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="font-jp-serif mt-1.5 text-base font-bold">
                        {session.title}
                      </p>
                      {!expanded && session.review?.overallFeedback && (
                        <p
                          className="mt-1 line-clamp-2 text-xs leading-relaxed"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {session.review.overallFeedback}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : session.id)}
                        aria-label={expanded ? "Collapse session" : "Expand session"}
                        className="rounded p-1.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {expanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(session.id)}
                        aria-label="Delete session"
                        className="rounded p-1.5 opacity-60 hover:opacity-100"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div
                      className="animate-fade-up mt-4 space-y-5 border-t pt-4 text-sm"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {/* Post-Mortem Report Summary */}
                      {session.review && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div
                              className="text-xs font-semibold uppercase tracking-wider"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {t.roleplay.postMortemTitle}
                            </div>
                            <span
                              className="text-xs font-medium"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {t.roleplay.registerScoreLabel}:{" "}
                              <strong style={{ color: "var(--text)" }}>
                                {session.review.registerScore}
                              </strong>
                            </span>
                          </div>
                          <p className="leading-relaxed">
                            {session.review.overallFeedback}
                          </p>
                          {session.review.errorTags.length > 0 && (
                            <div
                              className="flex flex-wrap gap-2 text-xs"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {session.review.errorTags.map((tag) => (
                                <span key={tag}>#{tag}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Key Turn Upgrades */}
                      {session.review && session.review.turnHighlights.length > 0 && (
                        <div
                          className="space-y-2 border-t pt-3"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <div
                            className="text-xs font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {t.history.upgradesTitle}
                          </div>
                          {session.review.turnHighlights.map((h, i) => (
                            <div
                              key={i}
                              className="rounded-xl border p-3 text-sm"
                              style={{
                                backgroundColor: "var(--surface-muted)",
                                borderColor: "var(--border)",
                              }}
                            >
                              {h.userLine.trim() === h.nativeLine.trim() ? (
                                <span
                                  className="inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
                                  style={{
                                    backgroundColor: "var(--ins-bg)",
                                    color: "var(--ins-text)",
                                  }}
                                >
                                  ✓ {uiLanguage === "ja" ? "自然な表現" : "Natural"}
                                </span>
                              ) : (
                                <p className="text-xs line-through opacity-75">
                                  {h.userLine}
                                </p>
                              )}
                              <div className="mt-1 flex items-center justify-between gap-2">
                                <p className="font-jp-serif font-bold">
                                  <RubyText
                                    text={h.nativeLine}
                                    furigana={h.nativeLineFurigana}
                                    showFurigana={showFurigana}
                                  />
                                </p>
                                <SpeakButton text={h.nativeLine} />
                              </div>
                              <p
                                className="mt-1 text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {h.note}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Extracted Gaps */}
                      {session.review && session.review.extractedGaps.length > 0 && (
                        <div
                          className="space-y-2 border-t pt-3"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <div
                            className="text-xs font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {t.roleplay.gapsTitle}
                          </div>
                          {session.review.extractedGaps.map((gap) => {
                            const isSaved = Boolean(savedGapIds[gap.id]);
                            return (
                              <div
                                key={gap.id}
                                className="flex flex-col justify-between gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-center"
                                style={{
                                  backgroundColor: "var(--surface-muted)",
                                  borderColor: "var(--border)",
                                }}
                              >
                                <div className="space-y-0.5">
                                  <div className="flex flex-wrap items-center gap-2 text-sm">
                                    {gap.userAttempt.trim() &&
                                      gap.userAttempt.trim() !==
                                        gap.naturalExpression.trim() && (
                                        <>
                                          <span className="line-through opacity-70">
                                            {gap.userAttempt}
                                          </span>
                                          <span style={{ color: "var(--brand)" }}>→</span>
                                        </>
                                      )}
                                    <span className="font-jp-serif font-bold">
                                      <RubyText
                                        text={gap.naturalExpression}
                                        furigana={gap.furigana}
                                        showFurigana={showFurigana}
                                      />
                                    </span>
                                    <SpeakButton text={gap.naturalExpression} />
                                  </div>
                                  <p
                                    className="text-xs"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {gap.meaning} — {gap.usageNote}
                                  </p>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                  <SaveToNotesButton
                                    quote={gap.naturalExpression}
                                    body={`${gap.meaning} — ${gap.usageNote}（元の表現: ${gap.userAttempt}）`}
                                  />
                                  <button
                                    type="button"
                                    disabled={isSaved || savingGapId === gap.id}
                                    onClick={() =>
                                      handleSaveGap({
                                        entryId: null,
                                        register: session.register,
                                        gap,
                                      })
                                    }
                                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-80"
                                    style={{
                                      borderColor: isSaved
                                        ? "var(--brand)"
                                        : "var(--border)",
                                      backgroundColor: isSaved
                                        ? "var(--brand-soft)"
                                        : "var(--surface)",
                                      color: isSaved ? "var(--brand)" : "var(--text)",
                                    }}
                                  >
                                    {isSaved ? (
                                      <>
                                        <HankoStamp char="済" title={t.common.savedToSrs} />
                                        <span>{t.common.savedToSrs}</span>
                                      </>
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
                      )}

                      {/* Transcript */}
                      <div
                        className="space-y-2.5 border-t pt-3"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.history.transcriptTitle}
                        </div>
                        {session.messages.map((msg, idx) => {
                          const isUser = msg.role === "user";
                          return (
                            <div
                              key={idx}
                              className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                            >
                              <span
                                className="mb-0.5 text-[11px]"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {isUser ? t.roleplay.youLabel : session.partnerRole}
                              </span>
                              <div className="flex max-w-[85%] items-end gap-2">
                                <div
                                  className="rounded-xl px-3.5 py-2 text-sm leading-relaxed"
                                  style={
                                    isUser
                                      ? {
                                          backgroundColor: "var(--brand)",
                                          color: "var(--brand-text)",
                                        }
                                      : {
                                          backgroundColor: "var(--surface-muted)",
                                          color: "var(--text)",
                                        }
                                  }
                                >
                                  <RubyText
                                    text={msg.text}
                                    furigana={msg.furigana}
                                    showFurigana={showFurigana}
                                  />
                                </div>
                                {!isUser && <SpeakButton text={msg.text} />}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : filteredEntries.length === 0 ? (
        <div
          className="washi-card rounded-2xl p-8 text-center text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          {t.history.emptyPractice}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((entry) => {
            const expanded = expandedId === entry.id;
            const regLabel =
              REGISTERS.ja.find((r) => r.id === entry.register)?.label ??
              entry.register;
            const kind = getPracticeKind(entry);
            const kindLabel =
              kind === "diary"
                ? t.history.diaryLabel
                : kind === "shift"
                  ? t.history.shiftLabel
                  : t.history.sceneLabel;
            const activeReg = activeRegByEntry[entry.id] ?? "primary";

            return (
              <article key={entry.id} className="washi-card rounded-2xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : entry.id)}
                    className="flex-1 text-left"
                  >
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span className="font-semibold" style={{ color: "var(--brand)" }}>
                        {kindLabel}
                      </span>
                      <span>·</span>
                      <span>{regLabel}</span>
                      <span>·</span>
                      <span>{new Date(entry.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="font-jp-serif mt-1.5 whitespace-pre-line line-clamp-3 text-sm font-medium leading-relaxed">
                      {entry.userText}
                    </p>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : entry.id)}
                      aria-label={expanded ? "Collapse entry" : "Expand entry"}
                      className="rounded p-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      aria-label="Delete entry"
                      className="rounded p-1.5 opacity-60 hover:opacity-100"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div
                    className="animate-fade-up mt-4 space-y-5 border-t pt-4 text-sm"
                    style={{ borderColor: "var(--border)" }}
                  >
                    {/* 1. Minimal Fix + Error Tags */}
                    <div>
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.practice.minimalFixTitle}
                        </div>
                        {entry.errorTags.length > 0 && (
                          <div
                            className="flex flex-wrap gap-2 text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {entry.errorTags.map((tag) => (
                              <span key={tag}>#{tag}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <DiffView
                        original={entry.userText}
                        fixed={entry.minimalFix}
                        language="ja"
                      />
                    </div>

                    {/* 2. Native Rewrite + Register Switcher + Notes */}
                    <div
                      className="space-y-2.5 border-t pt-3"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.practice.nativeRewriteTitle}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveRegByEntry((p) => ({
                                ...p,
                                [entry.id]: "primary",
                              }))
                            }
                            className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                            style={{
                              borderColor:
                                activeReg === "primary"
                                  ? "var(--brand)"
                                  : "var(--border)",
                              backgroundColor:
                                activeReg === "primary"
                                  ? "var(--brand)"
                                  : "transparent",
                              color:
                                activeReg === "primary"
                                  ? "var(--brand-text)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {regLabel}
                          </button>
                          {entry.altRegisters.map((alt) => (
                            <button
                              key={alt.register}
                              type="button"
                              onClick={() =>
                                setActiveRegByEntry((p) => ({
                                  ...p,
                                  [entry.id]: alt.register,
                                }))
                              }
                              className="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                              style={{
                                borderColor:
                                  activeReg === alt.register
                                    ? "var(--brand)"
                                    : "var(--border)",
                                backgroundColor:
                                  activeReg === alt.register
                                    ? "var(--brand)"
                                    : "transparent",
                                color:
                                  activeReg === alt.register
                                    ? "var(--brand-text)"
                                    : "var(--text-muted)",
                              }}
                            >
                              {alt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <p className="font-jp-serif whitespace-pre-wrap text-base leading-loose">
                          {activeReg === "primary" ? (
                            <RubyText
                              text={entry.nativeRewrite}
                              furigana={entry.nativeRewriteFurigana}
                              showFurigana={showFurigana}
                            />
                          ) : (
                            (() => {
                              const alt = entry.altRegisters.find(
                                (a) => a.register === activeReg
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
                            activeReg === "primary"
                              ? entry.nativeRewrite
                              : entry.altRegisters.find(
                                  (a) => a.register === activeReg
                                )?.text || entry.nativeRewrite
                          }
                        />
                      </div>

                      {/* Naturalness Notes */}
                      {entry.notes.length > 0 && (
                        <div
                          className="space-y-1.5 rounded-xl border p-3.5 text-sm"
                          style={{
                            backgroundColor: "var(--surface-muted)",
                            borderColor: "var(--border)",
                          }}
                        >
                          {entry.notes.map((n, i) => (
                            <p key={i} className="leading-relaxed">
                              <span className="font-semibold">{n.title}:</span>{" "}
                              <span style={{ color: "var(--text-muted)" }}>
                                {n.explanation}
                              </span>
                            </p>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* 3. Extracted Gaps -> Save to SRS */}
                    {entry.extractedGaps.length > 0 && (
                      <div
                        className="space-y-2 border-t pt-3"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div
                          className="text-xs font-semibold uppercase tracking-wider"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.practice.gapsTitle}
                        </div>
                        {entry.extractedGaps.map((gap) => {
                          const isSaved = Boolean(savedGapIds[gap.id]);
                          return (
                            <div
                              key={gap.id}
                              className="flex flex-col justify-between gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-center"
                              style={{
                                backgroundColor: "var(--surface-muted)",
                                borderColor: "var(--border)",
                              }}
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                  <span className="line-through opacity-70">
                                    {gap.userAttempt}
                                  </span>
                                  <span style={{ color: "var(--brand)" }}>→</span>
                                  <span className="font-jp-serif font-bold">
                                    <RubyText
                                      text={gap.naturalExpression}
                                      furigana={gap.furigana}
                                      showFurigana={showFurigana}
                                    />
                                  </span>
                                  <SpeakButton text={gap.naturalExpression} />
                                </div>
                                <p
                                  className="text-xs"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {gap.meaning} — {gap.usageNote}
                                </p>
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                <SaveToNotesButton
                                  quote={gap.naturalExpression}
                                  body={`${gap.meaning} — ${gap.usageNote}（元の表現: ${gap.userAttempt}）`}
                                />
                                <button
                                  type="button"
                                  disabled={isSaved || savingGapId === gap.id}
                                  onClick={() =>
                                    handleSaveGap({
                                      entryId: entry.id,
                                      register: entry.register,
                                      gap,
                                    })
                                  }
                                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-80"
                                  style={{
                                    borderColor: isSaved
                                      ? "var(--brand)"
                                      : "var(--border)",
                                    backgroundColor: isSaved
                                      ? "var(--brand-soft)"
                                      : "var(--surface)",
                                    color: isSaved ? "var(--brand)" : "var(--text)",
                                  }}
                                >
                                  {isSaved ? (
                                    <>
                                      <HankoStamp char="済" title={t.common.savedToSrs} />
                                      <span>{t.common.savedToSrs}</span>
                                    </>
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
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
