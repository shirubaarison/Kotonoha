"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  Flag,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
} from "lucide-react";
import {
  CURATED_SCENARIOS,
  resolveRoleplayPartnerVoice,
  type RoleplayScenario,
} from "@/lib/scenarios";
import { getUrlParam, pushUrlParams } from "@/lib/spa-url";
import { REGISTERS } from "@/lib/schemas";
import type { RoleplaySessionRow } from "@/db/schema";
import { RubyText } from "./RubyText";
import { HankoStamp, ShrineHeroBanner } from "./JapaneseMotifs";
import { SpeakButton } from "./SpeakButton";
import { SaveToNotesButton } from "./SaveToNotesButton";
import { VoiceRecorderButton } from "./VoiceRecorderButton";
import { useUser } from "./UserProvider";

const JA_REGISTERS = REGISTERS.ja;

const CATEGORY_LABELS: Record<RoleplayScenario["category"], string> = {
  work: "仕事 Work",
  social: "友達・社交 Social",
  everyday: "日常 Everyday",
};

export function RoleplayStudio() {
  const { user, showFurigana, updatePreferences, refreshProfile, uiLanguage, t } = useUser();
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | RoleplayScenario["category"]
  >("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "todo" | "done">("all");
  const [startingId, setStartingId] = useState<string | null>(null);

  // Active session & saved history
  const [sessions, setSessions] = useState<RoleplaySessionRow[]>([]);
  const [session, setSession] = useState<RoleplaySessionRow | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [readyToWrapUp, setReadyToWrapUp] = useState(false);
  const [openCoachingIdx, setOpenCoachingIdx] = useState<Record<number, boolean>>({});
  const [savedGapIds, setSavedGapIds] = useState<Record<string, boolean>>({});
  const [savingGapId, setSavingGapId] = useState<string | null>(null);
  const [autoPlayVoice, setAutoPlayVoice] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const replyFormRef = useRef<HTMLFormElement>(null);
  const [autoPlayTarget, setAutoPlayTarget] = useState<{
    sessionId: string;
    msgIdx: number;
  } | null>(null);

  const activePartnerVoice = session
    ? resolveRoleplayPartnerVoice({
        scenarioId: session.scenarioId,
        partnerRole: session.partnerRole,
        register: session.register,
      })
    : "Aoede";

  useEffect(() => {
    let active = true;
    fetch("/api/roleplay/sessions", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.sessions)) return;
        const loaded: RoleplaySessionRow[] = data.sessions;
        setSessions(loaded);

        // Restore open session from SPA URL on initial load / refresh
        const sessionParam = getUrlParam("session");
        const scenarioParam = getUrlParam("scenario");
        if (sessionParam) {
          const match = loaded.find((s) => s.id === sessionParam);
          if (match) {
            setSession(match);
            return;
          }
        }
        if (scenarioParam) {
          const match = loaded.find(
            (s) =>
              s.scenarioId === scenarioParam &&
              (Boolean(s.review) || s.messages.length > 1)
          );
          if (match) {
            setSession(match);
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Sync browser Back/Forward with open roleplay session
  useEffect(() => {
    function handlePopState() {
      const sessionParam = getUrlParam("session");
      const scenarioParam = getUrlParam("scenario");
      if (!sessionParam && !scenarioParam) {
        setSession(null);
        return;
      }
      if (sessionParam) {
        const match = sessions.find((s) => s.id === sessionParam);
        if (match) {
          setSession(match);
          return;
        }
      }
      if (scenarioParam) {
        const match = sessions.find((s) => s.scenarioId === scenarioParam);
        if (match) setSession(match);
      }
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [sessions]);

  const latestByScenario = useMemo(() => {
    const map = new Map<string, RoleplaySessionRow>();
    for (const s of sessions) {
      if (!s.scenarioId || map.has(s.scenarioId)) continue;
      // Skip abandoned 0-reply sessions so they never hide a real in-progress or completed run
      const hasActivity = Boolean(s.review) || s.messages.length > 1;
      if (hasActivity) {
        map.set(s.scenarioId, s);
      }
    }
    return map;
  }, [sessions]);

  function upsertSessionInList(next: RoleplaySessionRow) {
    setSessions((prev) => {
      const rest = prev.filter((item) => item.id !== next.id);
      return [next, ...rest];
    });
  }

  function openExistingSession(existing: RoleplaySessionRow) {
    setError(null);
    setReadyToWrapUp(false);
    setOpenCoachingIdx({});
    setSavedGapIds({});
    setDraft("");
    setSession(existing);
    pushUrlParams({
      scenario: existing.scenarioId ?? null,
      session: existing.id,
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function closeSessionToList() {
    setSession(null);
    pushUrlParams({ scenario: null, session: null });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function startFreshScenario(scenarioId: string) {
    setStartingId(scenarioId);
    setError(null);
    setReadyToWrapUp(false);
    setOpenCoachingIdx({});
    setSavedGapIds({});
    setDraft("");
    try {
      const res = await fetch("/api/roleplay/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start roleplay");
      setSession(data.session);
      upsertSessionInList(data.session);
      pushUrlParams({
        scenario: scenarioId,
        session: data.session.id,
      });
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start roleplay");
    } finally {
      setStartingId(null);
    }
  }

  async function handleSendTurn(e: FormEvent) {
    e.preventDefault();
    if (!session || !draft.trim() || sending) return;
    const message = draft.trim();
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/roleplay/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, message }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send reply");
      setSession(data.session);
      upsertSessionInList(data.session);
      setDraft("");
      if (data.readyToWrapUp) setReadyToWrapUp(true);
      refreshProfile();
      if (autoPlayVoice && Array.isArray(data.session?.messages)) {
        const lastIdx = data.session.messages.length - 1;
        const lastMsg = data.session.messages[lastIdx];
        if (lastMsg?.role === "partner" && lastMsg.text) {
          setAutoPlayTarget({ sessionId: data.session.id, msgIdx: lastIdx });
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send reply");
    } finally {
      setSending(false);
    }
  }

  async function handleFinishSession() {
    if (!session || finishing) return;
    setFinishing(true);
    setError(null);
    try {
      const res = await fetch("/api/roleplay/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to review session");
      setSession(data.session);
      upsertSessionInList(data.session);
      refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to review session");
    } finally {
      setFinishing(false);
    }
  }

  async function handleSaveGap(gapIndex: number) {
    if (!session?.review) return;
    const gap = session.review.extractedGaps[gapIndex];
    if (!gap || savedGapIds[gap.id]) return;

    setSavingGapId(gap.id);
    try {
      const res = await fetch("/api/srs/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryId: null,
          language: "ja",
          register: session.register,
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

  function handleReplyKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      e.preventDefault();
      replyFormRef.current?.requestSubmit();
    }
  }

  // --- ACTIVE ROLEPLAY VIEW ---
  if (session) {
    const userTurnCount = session.messages.filter((m) => m.role === "user").length;
    const regLabel =
      JA_REGISTERS.find((r) => r.id === session.register)?.label ??
      session.register;

    return (
      <div className="space-y-4">
        <section className="washi-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={closeSessionToList}
              className="inline-flex items-center gap-1.5 text-xs font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.roleplay.backToList}
            </button>

            <div className="flex items-center gap-3">
              <label
                className="flex cursor-pointer items-center gap-1.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <input
                  type="checkbox"
                  checked={autoPlayVoice}
                  onChange={(e) => setAutoPlayVoice(e.target.checked)}
                />
                {uiLanguage === "ja" ? "自動再生" : "Auto-play"}
              </label>

              <label
                className="flex cursor-pointer items-center gap-1.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <input
                  type="checkbox"
                  checked={showFurigana}
                  onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
                />
                {t.common.furigana}
              </label>

              {session.review && session.scenarioId ? (
                <button
                  type="button"
                  onClick={() => startFreshScenario(session.scenarioId!)}
                  disabled={Boolean(startingId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                  style={{
                    borderColor: "var(--brand)",
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  {startingId === session.scenarioId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  <span>{t.roleplay.doAgainFull}</span>
                </button>
              ) : !session.review ? (
                <button
                  type="button"
                  onClick={handleFinishSession}
                  disabled={finishing || userTurnCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                  style={{
                    borderColor: readyToWrapUp ? "var(--brand)" : "var(--border)",
                    backgroundColor: readyToWrapUp ? "var(--brand)" : "var(--surface-muted)",
                    color: readyToWrapUp ? "var(--brand-text)" : "var(--text)",
                  }}
                >
                  {finishing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Flag className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {finishing ? t.roleplay.reviewing : t.roleplay.finishAndReview}
                  </span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="mt-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="font-jp-serif text-lg font-bold tracking-wide">
                {session.title}
              </h1>
              <span className="text-xs font-medium" style={{ color: "var(--brand)" }}>
                {regLabel}
              </span>
            </div>
            <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
              <strong>{t.roleplay.partnerLabel}:</strong> {session.partnerRole} ·{" "}
              <strong>{t.roleplay.settingLabel}:</strong> {session.setting}
            </p>
            <p
              className="mt-2 rounded-xl border px-3.5 py-2 text-xs leading-relaxed"
              style={{
                backgroundColor: "var(--surface-muted)",
                borderColor: "var(--border)",
              }}
            >
              <strong>{t.roleplay.missionLabel}:</strong> {session.userGoal}
            </p>
          </div>
        </section>

        {/* Transcript */}
        <section className="washi-card space-y-3 rounded-2xl p-4 sm:p-5">
          {session.messages.map((msg, idx) => {
            const isUser = msg.role === "user";
            const showCoach = Boolean(openCoachingIdx[idx]);

            return (
              <div
                key={idx}
                className={`animate-fade-up flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <span
                  className="mb-1 text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  {isUser ? t.roleplay.youLabel : session.partnerRole}
                </span>

                <div className="flex max-w-[92%] items-end gap-1.5 sm:max-w-[85%] sm:gap-2">
                  <div
                    className="rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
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
                    <p className="whitespace-pre-wrap">
                      <RubyText
                        text={msg.text}
                        furigana={msg.furigana}
                        showFurigana={showFurigana}
                      />
                    </p>
                  </div>
                  {!isUser && (
                    <SpeakButton
                      text={msg.text}
                      voice={activePartnerVoice}
                      autoPlay={
                        autoPlayVoice &&
                        autoPlayTarget?.sessionId === session.id &&
                        autoPlayTarget?.msgIdx === idx
                      }
                    />
                  )}
                </div>

                {isUser && msg.coaching && (
                  <div className="mt-1 max-w-[85%] text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCoachingIdx((prev) => ({
                          ...prev,
                          [idx]: !prev[idx],
                        }))
                      }
                      className="text-[11px] font-medium underline decoration-dotted underline-offset-2"
                      style={{
                        color: msg.coaching.isNatural
                          ? "var(--ins-text)"
                          : "var(--text-muted)",
                      }}
                    >
                      {showCoach
                        ? t.roleplay.hideTip
                        : msg.coaching.isNatural
                          ? t.roleplay.naturalTip
                          : t.roleplay.altTip}
                    </button>

                    {showCoach && (
                      <div
                        className="animate-fade-up mt-1.5 rounded-xl border p-3 text-left text-xs"
                        style={{
                          backgroundColor: "var(--bg)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-jp-serif text-sm font-semibold">
                            <RubyText
                              text={msg.coaching.naturalAlternative}
                              furigana={msg.coaching.naturalAlternativeFurigana}
                              showFurigana={showFurigana}
                            />
                          </p>
                          <SpeakButton text={msg.coaching.naturalAlternative} />
                        </div>
                        <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                          {msg.coaching.quickTip}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div
              className="flex items-center gap-2 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>
                {session.partnerRole}
                {t.roleplay.typing}
              </span>
            </div>
          )}
        </section>

        {/* Conversation Ended Banner OR Reply Composer */}
        {!session.review && readyToWrapUp ? (
          <section className="washi-card animate-fade-up rounded-2xl p-5 text-center">
            <div className="mb-2 flex justify-center">
              <HankoStamp char="完" size="md" title="Conversation complete" />
            </div>
            <p className="font-jp-serif text-base font-bold">
              {t.roleplay.wrapTitle}
            </p>
            <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
              {t.roleplay.wrapSubtitle}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleFinishSession}
                disabled={finishing}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: "var(--brand)",
                  color: "var(--brand-text)",
                }}
              >
                {finishing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Flag className="h-4 w-4" />
                )}
                <span>{finishing ? t.roleplay.reviewing : t.roleplay.wrapCta}</span>
              </button>
              <button
                type="button"
                onClick={() => setReadyToWrapUp(false)}
                className="text-xs font-medium underline underline-offset-2"
                style={{ color: "var(--text-muted)" }}
              >
                {t.roleplay.sendOneMore}
              </button>
            </div>
          </section>
        ) : !session.review ? (
          <form
            ref={replyFormRef}
            onSubmit={handleSendTurn}
            className="washi-card rounded-2xl p-3.5"
          >
            <label htmlFor="roleplay-reply" className="sr-only">
              日本語で返答を入力
            </label>
            <textarea
              id="roleplay-reply"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleReplyKeyDown}
              disabled={sending}
              lang="ja"
              placeholder={t.roleplay.replyPlaceholder}
              className="auto-grow-textarea-sm rounded-xl border p-3 text-sm outline-none disabled:opacity-60"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
              }}
            />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <VoiceRecorderButton
                  disabled={sending}
                  mode="smart"
                  onTranscript={(text) =>
                    setDraft((prev) => (prev ? `${prev} ${text}` : text))
                  }
                />
                <span className="hidden text-xs sm:inline" style={{ color: "var(--text-muted)" }}>
                  {t.roleplay.imeHint}
                </span>
              </div>
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-sm font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: "var(--brand)",
                  color: "var(--brand-text)",
                }}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.roleplay.send}</span>
              </button>
            </div>
          </form>
        ) : null}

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

        {/* Post-Mortem Review */}
        {session.review && (
          <section className="animate-fade-up space-y-4">
            <div className="washi-card rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HankoStamp char="完" size="md" title="Session Complete" />
                  <h2
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.roleplay.postMortemTitle}
                  </h2>
                </div>
                <span className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>
                  {t.roleplay.registerScoreLabel}:{" "}
                  <strong style={{ color: "var(--text)" }}>
                    {session.review.registerScore}
                  </strong>
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed">
                {session.review.overallFeedback}
              </p>

              {session.review.turnHighlights.length > 0 && (
                <div
                  className="mt-4 space-y-2.5 border-t pt-3"
                  style={{ borderColor: "var(--border)" }}
                >
                  <h3
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {t.roleplay.keyUpgradesTitle}
                  </h3>
                  {session.review.turnHighlights.map((h, i) => (
                    <div
                      key={i}
                      className="rounded-xl border p-3.5 text-sm"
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
                        <p className="text-xs line-through opacity-75">{h.userLine}</p>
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
                      <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                        {h.note}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {session.review.extractedGaps.length > 0 && (
              <div className="washi-card rounded-2xl p-4 sm:p-5">
                <h2
                  className="mb-3 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t.roleplay.gapsTitle}
                </h2>
                <div className="space-y-2.5">
                  {session.review.extractedGaps.map((gap, idx) => {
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
                            <span className="font-jp-serif text-base font-bold">
                              <RubyText
                                text={gap.naturalExpression}
                                furigana={gap.furigana}
                                showFurigana={showFurigana}
                              />
                            </span>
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

  // --- SCENARIO PICKER VIEW ---
  const filteredScenarios = CURATED_SCENARIOS.filter((s) => {
    if (categoryFilter !== "all" && s.category !== categoryFilter) {
      return false;
    }
    const isDone = Boolean(latestByScenario.get(s.id)?.review);
    if (statusFilter === "done" && !isDone) return false;
    if (statusFilter === "todo" && isDone) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle={t.roleplay.heroTitle}
        enSubtitle={t.roleplay.heroSubtitle}
      />

      {/* Category & Completion Status Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {(["all", "work", "social", "everyday"] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className="rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  borderColor: active ? "var(--brand)" : "var(--border)",
                  backgroundColor: active ? "var(--brand)" : "var(--surface)",
                  color: active ? "var(--brand-text)" : "var(--text-muted)",
                }}
              >
                {t.roleplay.categories[cat]}
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-1 rounded-full border p-0.5"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
          role="group"
          aria-label="Completion status filter"
        >
          {(["all", "todo", "done"] as const).map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className="rounded-full px-3 py-1 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? "var(--surface-muted)" : "transparent",
                  color: active ? "var(--text)" : "var(--text-muted)",
                }}
              >
                {t.roleplay.status[st]}
              </button>
            );
          })}
        </div>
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

      {/* Curated Japanese Scenario Cards */}
      {filteredScenarios.length === 0 ? (
        <div
          className="washi-card rounded-2xl p-8 text-center text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          {t.roleplay.emptyFiltered}
        </div>
      ) : (
      <div className="grid gap-4 sm:grid-cols-2">
        {filteredScenarios.map((scenario) => {
          const regLabel =
            JA_REGISTERS.find((r) => r.id === scenario.register)?.label ??
            scenario.register;
          const isStarting = startingId === scenario.id;
          const latest = latestByScenario.get(scenario.id);
          const hasCompleted = Boolean(latest?.review);
          const hasInProgress = Boolean(
            latest && !latest.review && latest.messages.length > 1
          );

          return (
            <article
              key={scenario.id}
              className="washi-card washi-card-interactive flex flex-col justify-between overflow-hidden rounded-2xl"
            >
              <div>
                <div
                  className="relative aspect-[16/9] w-full overflow-hidden border-b"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <img
                    src={scenario.image}
                    alt={scenario.imageAlt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4 pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span style={{ color: "var(--text-muted)" }}>
                      {t.roleplay.categories[scenario.category]}
                    </span>
                    <div className="flex items-center gap-2">
                      {hasCompleted && <HankoStamp char="済" title={t.roleplay.status.done} />}
                      <span className="font-semibold" style={{ color: "var(--brand)" }}>
                        {regLabel}
                      </span>
                    </div>
                  </div>
                  <h2 className="font-jp-serif mt-2 text-base font-bold leading-snug">
                    {scenario.title}
                  </h2>
                  {uiLanguage === "en" && (
                    <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {scenario.enTitle}
                    </p>
                  )}
                  <p className="mt-2 text-xs" style={{ color: "var(--text-muted)" }}>
                    <strong>{t.roleplay.partnerLabel}:</strong> {scenario.partnerRole}
                  </p>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {scenario.userGoal}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 p-4 pt-4">
                {hasCompleted && latest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openExistingSession(latest)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors"
                      style={{
                        borderColor: "var(--brand)",
                        backgroundColor: "var(--brand-soft)",
                        color: "var(--brand)",
                      }}
                    >
                      <span>{t.roleplay.viewResults}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(startingId)}
                      onClick={() => startFreshScenario(scenario.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-opacity disabled:opacity-50"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                        color: "var(--text)",
                      }}
                    >
                      {isStarting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      <span>{t.roleplay.doAgain}</span>
                    </button>
                  </>
                ) : hasInProgress && latest ? (
                  <>
                    <button
                      type="button"
                      onClick={() => openExistingSession(latest)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity"
                      style={{
                        backgroundColor: "var(--brand)",
                        color: "var(--brand-text)",
                      }}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{t.roleplay.resume}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(startingId)}
                      onClick={() => startFreshScenario(scenario.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-opacity disabled:opacity-50"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                        color: "var(--text)",
                      }}
                    >
                      {isStarting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      <span>{t.roleplay.restart}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(startingId)}
                    onClick={() => startFreshScenario(scenario.id)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-opacity disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--brand)",
                      color: "var(--brand-text)",
                    }}
                  >
                    {isStarting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5" />
                    )}
                    <span>{isStarting ? t.roleplay.starting : t.roleplay.start}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      )}
    </div>
  );
}
