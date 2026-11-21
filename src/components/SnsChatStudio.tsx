"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  StickyNote,
} from "lucide-react";
import type {
  ExtractedGap,
  RoleplayMessage,
  RoleplaySessionRow,
} from "@/db/schema";
import { SNS_SCENARIOS, type SnsScenario } from "@/lib/sns-scenarios";
import { getUrlParam, pushUrlParams } from "@/lib/spa-url";
import { HankoStamp } from "./JapaneseMotifs";
import { RubyText } from "./RubyText";
import { SpeakButton } from "./SpeakButton";
import { useUser } from "./UserProvider";

function formatTime(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function SnsChatStudio() {
  const { uiLanguage, t, showFurigana, refreshProfile } = useUser();
  const isJa = uiLanguage === "ja";

  const [sessions, setSessions] = useState<RoleplaySessionRow[]>([]);
  const [session, setSession] = useState<RoleplaySessionRow | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [relationshipFilter, setRelationshipFilter] = useState<string>("all");

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [readyToWrapUp, setReadyToWrapUp] = useState(false);
  const [openTipIdx, setOpenTipIdx] = useState<number | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedGaps, setSavedGaps] = useState<Record<number, boolean>>({});
  const [savedNotes, setSavedNotes] = useState<Record<number, boolean>>({});

  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const activeScenario: SnsScenario | null = useMemo(() => {
    if (!session?.scenarioId) return null;
    return SNS_SCENARIOS.find((s) => s.id === session.scenarioId) ?? null;
  }, [session?.scenarioId]);

  const latestByScenario = useMemo(() => {
    const map = new Map<string, RoleplaySessionRow>();
    for (const s of sessions) {
      if (!s.scenarioId || map.has(s.scenarioId)) continue;
      const hasActivity =
        Boolean(s.review) || s.messages.some((m) => m.role === "user");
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

  // Load saved LINE sessions & restore SPA URL if present
  useEffect(() => {
    let active = true;
    fetch("/api/sns/sessions", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data?.sessions)) return;
        const loaded: RoleplaySessionRow[] = data.sessions;
        setSessions(loaded);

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
          const existing = loaded.find(
            (s) =>
              s.scenarioId === scenarioParam &&
              (Boolean(s.review) || s.messages.some((m) => m.role === "user"))
          );
          if (existing) {
            setSession(existing);
          } else {
            const sc = SNS_SCENARIOS.find((s) => s.id === scenarioParam);
            if (sc) {
              void startFreshScenario(sc.id, false);
            }
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser Back/Forward support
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

  // Auto-scroll inner chat canvas only
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [session?.messages.length, sending]);

  function openExistingSession(existing: RoleplaySessionRow) {
    setError(null);
    setReadyToWrapUp(false);
    setOpenTipIdx(null);
    setSavedGaps({});
    setSavedNotes({});
    setInput("");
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

  async function startFreshScenario(scenarioId: string, updateUrl = true) {
    setStartingId(scenarioId);
    setError(null);
    setReadyToWrapUp(false);
    setOpenTipIdx(null);
    setSavedGaps({});
    setSavedNotes({});
    setInput("");
    try {
      const res = await fetch("/api/sns/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "トークの開始に失敗しました。");
      setSession(data.session);
      upsertSessionInList(data.session);
      if (updateUrl) {
        pushUrlParams({
          scenario: scenarioId,
          session: data.session.id,
        });
      }
      window.scrollTo({ top: 0, behavior: "instant" });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "トークの開始に失敗しました。"
      );
    } finally {
      setStartingId(null);
    }
  }

  async function sendMessage(overrideText?: string) {
    if (!session || !activeScenario || sending) return;
    const text = (overrideText ?? input).trim();
    if (!text) return;

    setError(null);
    const optimisticUser: RoleplayMessage = {
      role: "user",
      text,
      createdAt: new Date().toISOString(),
    };
    const prevMessages = session.messages;

    setSession({
      ...session,
      messages: [...prevMessages, optimisticUser],
    });
    if (!overrideText) setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/sns/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId: activeScenario.id,
          sessionId: session.id,
          history: prevMessages.map((m) => ({ role: m.role, text: m.text })),
          userMessage: text,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "返信の取得に失敗しました。");
      }

      if (data.session) {
        setSession(data.session);
        upsertSessionInList(data.session);
      } else {
        const now = new Date().toISOString();
        const enrichedUser: RoleplayMessage = {
          ...optimisticUser,
          coaching: {
            isNatural: Boolean(data.userMessageNatural),
            quickTip: data.snsTip || "",
            naturalAlternative: data.naturalLineAlternative || "",
          },
        };
        const partnerMsgs: RoleplayMessage[] = (data.partnerBubbles || []).map(
          (bText: string) => ({
            role: "partner",
            text: bText,
            createdAt: now,
          })
        );
        const updated: RoleplaySessionRow = {
          ...session,
          messages: [...prevMessages, enrichedUser, ...partnerMsgs],
        };
        setSession(updated);
        upsertSessionInList(updated);
      }

      if (data.readyToWrapUp) {
        setReadyToWrapUp(true);
      }
      void refreshProfile();
    } catch (err) {
      setSession({ ...session, messages: prevMessages });
      setError(
        err instanceof Error ? err.message : "メッセージの送信に失敗しました。"
      );
    } finally {
      setSending(false);
    }
  }

  async function finishAndReview() {
    if (!session || !activeScenario || reviewing) return;
    setReviewing(true);
    setError(null);
    try {
      const res = await fetch("/api/sns/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenarioId: activeScenario.id,
          sessionId: session.id,
          messages: session.messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "振り返りの作成に失敗しました。");
      }
      if (data.session) {
        setSession(data.session);
        upsertSessionInList(data.session);
      } else if (data.review) {
        const updated: RoleplaySessionRow = {
          ...session,
          review: data.review,
          completedAt: new Date(),
        };
        setSession(updated);
        upsertSessionInList(updated);
      }
      void refreshProfile();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "振り返りの作成に失敗しました。"
      );
    } finally {
      setReviewing(false);
    }
  }

  async function saveGapToSrs(idx: number, gap: ExtractedGap) {
    if (!activeScenario || savedGaps[idx]) return;
    const res = await fetch("/api/srs/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: "ja",
        register: activeScenario.register,
        userAttempt: gap.userAttempt,
        naturalExpression: gap.naturalExpression,
        furigana: gap.furigana,
        meaning: gap.meaning,
        usageNote: gap.usageNote,
        errorTag: gap.errorTag,
      }),
    });
    if (res.ok) setSavedGaps((prev) => ({ ...prev, [idx]: true }));
  }

  async function saveGapToNotes(idx: number, gap: ExtractedGap) {
    if (!activeScenario || savedNotes[idx]) return;
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        quote: gap.naturalExpression,
        body: `${gap.meaning} — ${gap.usageNote}${gap.userAttempt ? `（元の返信: ${gap.userAttempt}）` : ""}`,
        sourcePath: "/chat",
      }),
    });
    if (res.ok) setSavedNotes((prev) => ({ ...prev, [idx]: true }));
  }

  const relationships = [
    "all",
    "友達",
    "先輩・職場",
    "グループ",
    "知り合ったばかり",
    "SNS DM",
  ];

  const filteredScenarios =
    relationshipFilter === "all"
      ? SNS_SCENARIOS
      : SNS_SCENARIOS.filter((s) => s.relationship === relationshipFilter);

  // SCENARIO PICKER VIEW
  if (!session || !activeScenario) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="space-y-2">
          <h1 className="font-jp-serif text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
            {isJa
              ? "LINE風チャット — SNS・メッセージ表現"
              : "LINE Chat — Real Japanese Texting"}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
            {isJa
              ? "話し言葉やメールとは全く違う、リアルな日本のLINE・SNSチャットを練習。短文の連投、やわらかい職場敬語、絵文字や「〜」の距離感まで自然に身につきます。"
              : "Practice authentic Japanese LINE & SNS texting — short multi-bubble bursts, soft workplace LINE keigo, casual abbreviations, and natural tone softening."}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-4 py-3 text-sm text-[var(--del-text)]">
            {error}
          </div>
        )}

        {/* Relationship filter */}
        <div className="flex flex-wrap gap-2">
          {relationships.map((rel) => (
            <button
              key={rel}
              type="button"
              onClick={() => setRelationshipFilter(rel)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                relationshipFilter === rel
                  ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-text)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {rel === "all" ? t.common.all : rel}
            </button>
          ))}
        </div>

        {/* Scenario Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredScenarios.map((sc) => {
            const latest = latestByScenario.get(sc.id);
            const isCompleted = Boolean(latest?.review);
            const isInProgress = Boolean(latest && !latest.review);
            const isStarting = startingId === sc.id;

            return (
              <div
                key={sc.id}
                className="washi-card card-hover flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-4 text-left"
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e3f2dc] font-jp-serif text-sm font-bold text-[#235c24]">
                        {sc.partnerAvatar}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[var(--text)]">
                          {sc.partnerName}
                        </div>
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {sc.relationship}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isCompleted && <HankoStamp char="済" title="Completed" />}
                      {isInProgress && (
                        <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--brand)]">
                          {isJa ? "進行中" : "In progress"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className="inline-block max-w-full truncate rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {sc.toneLabel}
                    </span>
                  </div>

                  <h2 className="font-jp-serif mt-3 text-base font-bold text-[var(--text)]">
                    {sc.title}
                  </h2>
                  {!isJa && (
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {sc.enTitle}
                    </p>
                  )}

                  {/* Preview bubble */}
                  <div className="mt-3 rounded-xl bg-[#e8f0e6] p-2.5">
                    <div className="inline-block rounded-2xl rounded-tl-sm bg-white px-3 py-1.5 text-xs text-[#221d17] shadow-2xs">
                      {sc.openingBubbles[0]}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
                  {isCompleted && latest ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openExistingSession(latest)}
                        className="flex-1 rounded-xl bg-[var(--brand)] px-3 py-2 text-xs font-semibold text-[var(--brand-text)] transition-opacity hover:opacity-90"
                      >
                        {t.roleplay.viewResults}
                      </button>
                      <button
                        type="button"
                        disabled={isStarting}
                        onClick={() => startFreshScenario(sc.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)]/50 disabled:opacity-50"
                      >
                        {isStarting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        {t.roleplay.doAgain}
                      </button>
                    </>
                  ) : isInProgress && latest ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openExistingSession(latest)}
                        className="flex-1 rounded-xl bg-[var(--brand)] px-3 py-2 text-xs font-semibold text-[var(--brand-text)] transition-opacity hover:opacity-90"
                      >
                        {t.roleplay.resume}
                      </button>
                      <button
                        type="button"
                        disabled={isStarting}
                        onClick={() => startFreshScenario(sc.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)]/50 disabled:opacity-50"
                      >
                        {isStarting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        {t.roleplay.restart}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isStarting}
                      onClick={() => startFreshScenario(sc.id)}
                      className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-[var(--brand-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <span>
                        {isStarting
                          ? t.roleplay.starting
                          : isJa
                            ? "トークを開く"
                            : "Open Chat"}
                      </span>
                      {isStarting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <MessageCircle className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const userTurnCount = session.messages.filter((m) => m.role === "user").length;
  const review = session.review;

  // ACTIVE / COMPLETED LINE CHAT VIEW
  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={closeSessionToList}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isJa ? "トーク一覧へ戻る" : "Back to Chats"}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={startingId === activeScenario.id}
            onClick={() => startFreshScenario(activeScenario.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)]/40 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {review ? t.roleplay.doAgainFull : t.roleplay.restart}
          </button>

          {userTurnCount > 0 && !review && (
            <button
              type="button"
              disabled={reviewing}
              onClick={finishAndReview}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-text)] shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {reviewing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {isJa ? "終了＆LINE振り返り" : "Finish & Review"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-4 py-3 text-sm text-[var(--del-text)]">
          {error}
        </div>
      )}

      {/* Mission Banner */}
      <div className="washi-card rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-jp-serif text-base font-bold text-[var(--text)]">
            {activeScenario.title}
          </h1>
          <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
            {activeScenario.toneLabel}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          <strong className="text-[var(--text)]">
            {isJa ? "ミッション：" : "Goal: "}
          </strong>
          {activeScenario.userGoal}
        </p>
      </div>

      {/* LINE-style Chat Window */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] shadow-sm">
        {/* LINE Header */}
        <div className="flex items-center justify-between bg-[#2b3a4a] px-4 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#95ec69] font-jp-serif text-sm font-bold text-[#1b2615]">
              {activeScenario.partnerAvatar}
            </span>
            <div>
              <div className="text-sm font-bold leading-tight">
                {activeScenario.partnerName}
              </div>
              <div className="text-[11px] text-white/75">
                {activeScenario.partnerRole}
              </div>
            </div>
          </div>
          <span className="text-[11px] text-white/75">
            {isJa
              ? "送信した吹き出しをタップで添削ヒント"
              : "Tap sent bubbles for LINE tips"}
          </span>
        </div>

        {/* Chat Canvas */}
        <div
          ref={chatScrollRef}
          className="max-h-[470px] space-y-3 overflow-y-auto bg-[#d8e6d5] px-3.5 py-4 sm:px-5"
        >
          {session.messages.map((b, idx) => {
            const prevSamePartner =
              b.role === "partner" &&
              idx > 0 &&
              session.messages[idx - 1].role === "partner";

            if (b.role === "partner") {
              return (
                <div key={idx} className="flex items-start gap-2">
                  {prevSamePartner ? (
                    <div className="w-8 shrink-0" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white font-jp-serif text-xs font-bold text-[#2b3a4a] shadow-2xs">
                      {activeScenario.partnerAvatar}
                    </span>
                  )}
                  <div className="flex max-w-[78%] items-end gap-1.5">
                    <div className="rounded-2xl rounded-tl-sm bg-white px-3.5 py-2 text-sm leading-relaxed text-[#1f1b16] shadow-2xs">
                      {b.text}
                    </div>
                    <span className="shrink-0 text-[10px] text-[#4c5c49]">
                      {formatTime(b.createdAt)}
                    </span>
                  </div>
                </div>
              );
            }

            const hasTip = Boolean(
              b.coaching?.quickTip || b.coaching?.naturalAlternative
            );
            const tipOpen = openTipIdx === idx;
            const isRead = Boolean(b.coaching) || idx < session.messages.length - 1;

            return (
              <div key={idx} className="flex flex-col items-end gap-1">
                <div className="flex max-w-[82%] items-end gap-1.5">
                  <div className="flex flex-col items-end text-[10px] leading-tight text-[#4c5c49]">
                    {isRead && <span>既読</span>}
                    <span>{formatTime(b.createdAt)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      hasTip && setOpenTipIdx(tipOpen ? null : idx)
                    }
                    className={`rounded-2xl rounded-tr-sm bg-[#95ec69] px-3.5 py-2 text-left text-sm leading-relaxed text-[#182412] shadow-2xs transition-transform ${
                      hasTip
                        ? "cursor-pointer hover:brightness-95"
                        : "cursor-default"
                    }`}
                  >
                    {b.text}
                  </button>
                </div>

                {hasTip && (
                  <button
                    type="button"
                    onClick={() => setOpenTipIdx(tipOpen ? null : idx)}
                    className="text-[11px] font-medium text-[#2c4a26] underline decoration-dotted underline-offset-2"
                  >
                    {tipOpen
                      ? isJa
                        ? "ヒントを隠す"
                        : "Hide tip"
                      : b.coaching?.isNatural
                        ? isJa
                          ? "自然！ネイティブの別例を見る"
                          : "Natural! See another LINE phrasing"
                        : isJa
                          ? "もっとLINEっぽい言い方を見る"
                          : "See more natural LINE phrasing"}
                  </button>
                )}

                {tipOpen && hasTip && (
                  <div className="mt-1 max-w-[85%] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-xs shadow-xs">
                    {b.coaching?.naturalAlternative && (
                      <div className="font-semibold text-[var(--text)]">
                        {isJa ? "ネイティブのLINE例：" : "Native LINE phrasing: "}
                        <span className="ml-1 rounded bg-[#e8f6e1] px-1.5 py-0.5 text-[#1f4d18]">
                          {b.coaching.naturalAlternative}
                        </span>
                      </div>
                    )}
                    {b.coaching?.quickTip && (
                      <p className="mt-1 text-[var(--text-muted)]">
                        {b.coaching.quickTip}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white font-jp-serif text-xs font-bold text-[#2b3a4a]">
                {activeScenario.partnerAvatar}
              </span>
              <div className="rounded-2xl bg-white/90 px-3.5 py-2 text-xs text-[#555]">
                {activeScenario.partnerName}が入力中...
              </div>
            </div>
          )}
        </div>

        {/* Wrap-up Suggestion Banner */}
        {readyToWrapUp && !review && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--brand-soft)] px-4 py-2.5">
            <span className="text-xs font-semibold text-[var(--brand)]">
              {isJa
                ? "やり取りがひと区切りつきました！振り返りでLINE表現をチェックしましょう。"
                : "Conversation wrapped up naturally! Check your LINE review."}
            </span>
            <button
              type="button"
              onClick={finishAndReview}
              disabled={reviewing}
              className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-text)]"
            >
              {isJa ? "振り返りを見る" : "View Review"}
            </button>
          </div>
        )}

        {/* Quick Stamps + Composer (hidden once completed & reviewed) */}
        {!review && (
          <div className="border-t border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {activeScenario.quickStamps.map((stamp) => (
                <button
                  key={stamp}
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    setInput((prev) => (prev ? `${prev} ${stamp}` : stamp))
                  }
                  className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text)] transition-colors hover:border-[var(--brand)]/50 disabled:opacity-50"
                >
                  {stamp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              className="flex items-end gap-2"
            >
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  isJa
                    ? "LINEで返信を入力...（Enterで送信 / Shift+Enterで改行）"
                    : "Type a LINE reply... (Enter to send)"
                }
                className="max-h-32 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-sm text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send LINE message"
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 text-sm font-semibold text-[var(--brand-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t.roleplay.send}</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Post-Chat Review */}
      {review && (
        <div className="space-y-4 animate-fade-in">
          <div className="washi-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-jp-serif text-base font-bold text-[var(--text)]">
                {t.roleplay.postMortemTitle}
              </h2>
              <span className="rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3 py-0.5 text-xs font-semibold text-[var(--brand)]">
                {t.roleplay.registerScoreLabel}: {review.registerScore}
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text)]/90">
              {review.overallFeedback}
            </p>
          </div>

          {review.turnHighlights.length > 0 && (
            <div className="washi-card rounded-2xl p-5">
              <h3 className="font-jp-serif mb-3 text-base font-bold text-[var(--text)]">
                {t.roleplay.keyUpgradesTitle}
              </h3>
              <div className="space-y-3">
                {review.turnHighlights.map((h, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5"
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
                      <p className="text-xs text-[var(--text-muted)] line-through">
                        {h.userLine}
                      </p>
                    )}
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--text)]">
                        <RubyText
                          text={h.nativeLine}
                          furigana={h.nativeLineFurigana}
                          showFurigana={showFurigana}
                        />
                      </p>
                      <SpeakButton text={h.nativeLine} />
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {h.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {review.extractedGaps.length > 0 && (
            <div className="washi-card rounded-2xl p-5">
              <h3 className="font-jp-serif mb-3 text-base font-bold text-[var(--text)]">
                {t.roleplay.gapsTitle}
              </h3>
              <div className="space-y-3">
                {review.extractedGaps.map((gap, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className="text-base font-semibold text-[var(--text)]">
                          <RubyText
                            text={gap.naturalExpression}
                            furigana={gap.furigana}
                            showFurigana={showFurigana}
                          />
                        </p>
                        <p className="text-xs leading-relaxed text-[var(--text)]/80">
                          {gap.meaning} — {gap.usageNote}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <SpeakButton text={gap.naturalExpression} />
                        <button
                          type="button"
                          onClick={() => saveGapToSrs(idx, gap)}
                          disabled={savedGaps[idx]}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--brand)] disabled:opacity-60"
                        >
                          {savedGaps[idx] ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <BookmarkPlus className="h-3.5 w-3.5" />
                          )}
                          {savedGaps[idx]
                            ? t.common.savedToSrs
                            : t.common.saveToSrs}
                        </button>
                        <button
                          type="button"
                          onClick={() => saveGapToNotes(idx, gap)}
                          disabled={savedNotes[idx]}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] disabled:opacity-60"
                        >
                          {savedNotes[idx] ? (
                            <Check className="h-3.5 w-3.5 text-[var(--ins-text)]" />
                          ) : (
                            <StickyNote className="h-3.5 w-3.5" />
                          )}
                          {savedNotes[idx]
                            ? t.common.savedToNotes
                            : t.common.saveToNotes}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
