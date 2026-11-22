"use client";

import { useEffect, useRef, useState } from "react";
import {
  GoogleGenAI,
  Modality,
  type LiveServerMessage,
  type Session,
} from "@google/genai";
import {
  AudioLines,
  BookmarkPlus,
  Check,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  RotateCcw,
  StickyNote,
  Volume2,
} from "lucide-react";
import { LiveAudioEngine } from "@/lib/live-audio";
import { LIVE_TOPICS, LIVE_VOICES } from "@/lib/live-topics";
import { CURATED_SCENARIOS } from "@/lib/scenarios";
import { getUrlParam, replaceUrlParams } from "@/lib/spa-url";
import { REGISTERS, type RoleplayReviewResult } from "@/lib/schemas";
import { RubyText } from "./RubyText";
import { SpeakButton } from "./SpeakButton";
import { useUser } from "./UserProvider";

type CallPhase = "setup" | "connecting" | "active" | "finishing" | "review";
type SourceMode = "topics" | "scenarios";

interface TranscriptTurn {
  id: string;
  role: "user" | "partner";
  text: string;
}

interface SessionMeta {
  title: string;
  partnerRole: string;
  setting: string;
  userGoal: string;
  register: string;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function LiveConversationStudio() {
  const { user, uiLanguage, t, showFurigana, refreshProfile } = useUser();
  const isJa = uiLanguage === "ja";

  const [phase, setPhase] = useState<CallPhase>("setup");
  const [sourceMode, setSourceMode] = useState<SourceMode>("topics");
  const [selectedTopicId, setSelectedTopicId] = useState<string>(
    LIVE_TOPICS[0].id
  );
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    CURATED_SCENARIOS[0].id
  );
  const [register, setRegister] = useState<string>("teineigo");
  const [voice, setVoice] = useState<string>("Aoede");

  const [muted, setMuted] = useState(false);
  const [partnerSpeaking, setPartnerSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [partnerLevel, setPartnerLevel] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptTurn[]>([]);
  const [activeMeta, setActiveMeta] = useState<SessionMeta | null>(null);
  const [review, setReview] = useState<RoleplayReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [savedGaps, setSavedGaps] = useState<Record<number, boolean>>({});
  const [savedNotes, setSavedNotes] = useState<Record<number, boolean>>({});

  const sessionRef = useRef<Session | null>(null);
  const engineRef = useRef<LiveAudioEngine | null>(null);
  const timerRef = useRef<number | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptRef = useRef<TranscriptTurn[]>([]);
  const usageRef = useRef<{
    promptTokenCount?: number;
    responseTokenCount?: number;
    totalTokenCount?: number;
  } | null>(null);
  const activeTurnRef = useRef<{ role: "user" | "partner" | null }>({
    role: null,
  });
  const closingRef = useRef(false);
  const liveSessionIdRef = useRef<string | null>(null);

  // Sync default register from user profile once loaded
  useEffect(() => {
    if (user?.defaultRegister) {
      setRegister(user.defaultRegister);
    }
  }, [user?.defaultRegister]);

  // Automatically pick the character-appropriate voice when switching topic/scenario
  useEffect(() => {
    if (sourceMode === "scenarios") {
      const sc = CURATED_SCENARIOS.find((s) => s.id === selectedScenarioId);
      if (sc?.voice) setVoice(sc.voice);
    } else {
      const topic = LIVE_TOPICS.find((t) => t.id === selectedTopicId);
      if (topic?.voice) setVoice(topic.voice);
    }
  }, [sourceMode, selectedScenarioId, selectedTopicId]);

  // Restore Live Talk mode & selection from SPA URL
  useEffect(() => {
    const modeParam = getUrlParam("mode");
    const idParam = getUrlParam("id");
    if (modeParam === "scenarios") {
      setSourceMode("scenarios");
      if (idParam && CURATED_SCENARIOS.some((s) => s.id === idParam)) {
        setSelectedScenarioId(idParam);
      }
    } else if (idParam && LIVE_TOPICS.some((t) => t.id === idParam)) {
      setSourceMode("topics");
      setSelectedTopicId(idParam);
    }
  }, []);

  useEffect(() => {
    if (phase !== "setup") return;
    replaceUrlParams({
      mode: sourceMode === "topics" ? null : sourceMode,
      id: sourceMode === "topics" ? selectedTopicId : selectedScenarioId,
    });
  }, [phase, sourceMode, selectedTopicId, selectedScenarioId]);

  // Keep transcriptRef in sync for finish handler
  useEffect(() => {
    transcriptRef.current = transcript;
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupConnection();
    };
  }, []);

  function cleanupConnection() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (engineRef.current) {
      engineRef.current.stop();
      engineRef.current = null;
    }
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null;
    }
    setPartnerSpeaking(false);
    setMicLevel(0);
    setPartnerLevel(0);
  }

  function appendTranscriptChunk(role: "user" | "partner", chunk: string) {
    if (!chunk) return;
    setTranscript((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && activeTurnRef.current.role === role) {
        const next = [...prev];
        next[next.length - 1] = { ...last, text: last.text + chunk };
        return next;
      }
      activeTurnRef.current.role = role;
      const appended = [
        ...prev,
        {
          id: `${Date.now()}-${prev.length}-${role}`,
          role,
          text: chunk,
        },
      ];
      return appended.length > 80 ? appended.slice(-80) : appended;
    });
  }

  function handleLiveMessage(msg: LiveServerMessage) {
    if (msg.usageMetadata) {
      usageRef.current = {
        promptTokenCount: msg.usageMetadata.promptTokenCount,
        responseTokenCount: msg.usageMetadata.responseTokenCount,
        totalTokenCount: msg.usageMetadata.totalTokenCount,
      };
    }

    const content = msg.serverContent;
    if (!content) return;

    if (content.interrupted) {
      engineRef.current?.interruptPlayback();
      setPartnerLevel(0);
    }

    if (content.modelTurn?.parts) {
      for (const part of content.modelTurn.parts) {
        if (part.inlineData?.data) {
          engineRef.current?.playPcmChunk(part.inlineData.data, (lvl) => {
            setPartnerLevel(lvl);
          });
        }
      }
    }

    if (content.inputTranscription?.text) {
      appendTranscriptChunk("user", content.inputTranscription.text);
    }
    if (content.outputTranscription?.text) {
      appendTranscriptChunk("partner", content.outputTranscription.text);
    }

    if (content.turnComplete) {
      activeTurnRef.current.role = null;
    }
  }

  async function startCall() {
    setError(null);
    setReview(null);
    setSavedGaps({});
    setSavedNotes({});
    setTranscript([]);
    transcriptRef.current = [];
    usageRef.current = null;
    activeTurnRef.current.role = null;
    closingRef.current = false;
    setMuted(false);
    setElapsedSec(0);
    setPhase("connecting");

    const engine = new LiveAudioEngine({
      onSpeakingChange: (speaking) => setPartnerSpeaking(speaking),
    });
    engineRef.current = engine;

    try {
      // 1. Acquire mic & unlock Web Audio inside click gesture
      await engine.startMic(
        (pcmBase64) => {
          const s = sessionRef.current;
          if (!s || closingRef.current) return;
          try {
            s.sendRealtimeInput({
              audio: {
                data: pcmBase64,
                mimeType: "audio/pcm;rate=16000",
              },
            });
          } catch {
            // Socket may be closing
          }
        },
        (lvl) => setMicLevel(lvl)
      );

      // 2. Mint short-lived ephemeral token from our server
      const res = await fetch("/api/live/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          sourceMode === "topics"
            ? { topicId: selectedTopicId, register, voice }
            : { scenarioId: selectedScenarioId, register, voice }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "トークンの取得に失敗しました。");
      }

      liveSessionIdRef.current =
        typeof data.liveSessionId === "string" ? data.liveSessionId : null;
      setActiveMeta(data.sessionMeta);

      // 3. Connect directly to Gemini 3.8 Live via WebSocket using ephemeral token
      const ai = new GoogleGenAI({
        apiKey: data.token,
        httpOptions: { apiVersion: "v1alpha" },
      });

      const session = await ai.live.connect({
        model: data.model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: data.voiceName },
            },
          },
        },
        callbacks: {
          onopen: () => {
            setPhase("active");
            timerRef.current = window.setInterval(() => {
              setElapsedSec((prev) => prev + 1);
            }, 1000);
          },
          onmessage: (message: LiveServerMessage) => {
            handleLiveMessage(message);
          },
          onerror: (e: ErrorEvent) => {
            if (!closingRef.current) {
              setError(
                e.message ||
                  (isJa
                    ? "音声接続でエラーが発生しました。"
                    : "Voice connection error.")
              );
            }
          },
          onclose: () => {
            if (!closingRef.current) {
              cleanupConnection();
              setPhase((prev) => (prev === "active" ? "setup" : prev));
            }
          },
        },
      });

      sessionRef.current = session;

      // Prompt the partner to open the conversation naturally in Japanese
      session.sendClientContent({
        turns: [
          {
            role: "user",
            parts: [
              {
                text: "（会話が始まりました。設定どおりに自然な日本語で一言目から話しかけてください。）",
              },
            ],
          },
        ],
        turnComplete: true,
      });
    } catch (err) {
      cleanupConnection();
      setPhase("setup");
      setError(
        err instanceof Error
          ? err.message
          : isJa
            ? "通話を開始できませんでした。マイク権限を確認してください。"
            : "Could not start the call. Please check microphone permissions."
      );
    }
  }

  function toggleMute() {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      if (next && sessionRef.current) {
        try {
          sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          // Ignore if closing
        }
      }
      return next;
    });
  }

  async function endCall() {
    closingRef.current = true;
    cleanupConnection();

    const captured = transcriptRef.current.filter((m) => m.text.trim().length > 0);
    const hasUserSpeech = captured.some((m) => m.role === "user");

    if (!hasUserSpeech && !usageRef.current) {
      setPhase("setup");
      return;
    }

    setPhase("finishing");
    const sessionId = liveSessionIdRef.current;
    liveSessionIdRef.current = null;
    if (!sessionId) {
      setPhase(captured.length > 0 ? "review" : "setup");
      return;
    }
    try {
      const res = await fetch("/api/live/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          liveSessionId: sessionId,
          messages: captured.slice(-80).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.review) {
        setReview(data.review);
        setPhase("review");
        void refreshProfile();
      } else {
        setPhase(captured.length > 0 ? "review" : "setup");
      }
    } catch {
      setPhase(captured.length > 0 ? "review" : "setup");
    }
  }

  async function saveGapToSrs(
    idx: number,
    gap: RoleplayReviewResult["extractedGaps"][number]
  ) {
    if (savedGaps[idx]) return;
    const res = await fetch("/api/srs/cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: "ja",
        register: activeMeta?.register || register,
        userAttempt: gap.userAttempt,
        naturalExpression: gap.naturalExpression,
        furigana: gap.furigana,
        meaning: gap.meaning,
        usageNote: gap.usageNote,
        errorTag: gap.errorTag,
      }),
    });
    if (res.ok) {
      setSavedGaps((prev) => ({ ...prev, [idx]: true }));
    }
  }

  async function saveGapToNotes(
    idx: number,
    gap: RoleplayReviewResult["extractedGaps"][number]
  ) {
    if (savedNotes[idx]) return;
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        expression: gap.naturalExpression,
        furigana: gap.furigana || "",
        note: `${gap.meaning} — ${gap.usageNote}${gap.userAttempt ? `（元の発話: ${gap.userAttempt}）` : ""}`,
        sourceLabel: activeMeta?.title || "フリートーク",
      }),
    });
    if (res.ok) {
      setSavedNotes((prev) => ({ ...prev, [idx]: true }));
    }
  }

  const orbScale =
    phase === "active"
      ? 1 + Math.max(micLevel, partnerLevel) * 0.22
      : 1;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="space-y-2">
        <h1 className="font-serif text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
          {isJa
            ? "フリートーク — ハンズフリー会話"
            : "Live Talk — Hands-Free Japanese"}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
          {isJa
            ? "ボタンを押さずにそのまま声でやり取りできるリアルタイム会話。相槌や割り込みにも対応し、通話後は自動で振り返りとSRS表現ギャップを抽出します。"
            : "Speak naturally with zero push-to-talk. Supports real-time barge-in, live Japanese transcripts, and automatic post-call feedback with SRS gap extraction."}
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--del-text)]/30 bg-[var(--del-bg)] px-4 py-3 text-sm text-[var(--del-text)]">
          {error}
        </div>
      )}

      {/* SETUP PHASE */}
      {phase === "setup" && (
        <div className="space-y-6">
          {/* Source mode toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setSourceMode("topics")}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  sourceMode === "topics"
                    ? "bg-[var(--brand)] text-[var(--brand-text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {isJa ? "フリートークのお題" : "Free Talk Topics"}
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("scenarios")}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  sourceMode === "scenarios"
                    ? "bg-[var(--brand)] text-[var(--brand-text)] shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {isJa ? "ロールプレイ場面 (14)" : "Roleplay Scenarios (14)"}
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Headphones className="h-3.5 w-3.5 text-[var(--brand)]" />
              <span>
                {isJa
                  ? "イヤホン使用でエコーを防ぎ、より自然に話せます"
                  : "Headphones recommended to prevent echo"}
              </span>
            </div>
          </div>

          {/* Topic or Scenario Grid */}
          {sourceMode === "topics" ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {LIVE_TOPICS.map((topic) => {
                const selected = selectedTopicId === topic.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => {
                      setSelectedTopicId(topic.id);
                      setRegister(topic.defaultRegister);
                    }}
                    className={`card-hover rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)]/50 ring-2 ring-[var(--brand)]/20"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--brand)]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-base font-semibold text-[var(--text)]">
                        {topic.title}
                      </h3>
                      <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                        {REGISTERS.ja.find((r) => r.id === topic.defaultRegister)
                          ?.label ?? topic.defaultRegister}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      {isJa ? `相手：${topic.partnerRole}` : topic.enTitle}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text)]/80">
                      {topic.setting}
                    </p>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CURATED_SCENARIOS.map((sc) => {
                const selected = selectedScenarioId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSelectedScenarioId(sc.id);
                      setRegister(sc.register);
                    }}
                    className={`card-hover rounded-2xl border p-4 text-left transition-all ${
                      selected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)]/50 ring-2 ring-[var(--brand)]/20"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--brand)]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-sm font-semibold text-[var(--text)]">
                        {sc.title}
                      </h3>
                      <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                        {REGISTERS.ja.find((r) => r.id === sc.register)?.label ??
                          sc.register}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      {isJa ? `相手：${sc.partnerRole}` : sc.enTitle}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text)]/80">
                      {sc.userGoal}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Voice + Register + Start CTA */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {isJa ? "文体（レジスター）" : "Register"}
                </span>
                <div className="flex flex-wrap gap-2">
                  {REGISTERS.ja.map((reg) => (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => setRegister(reg.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        register === reg.id
                          ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-text)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--brand)]/50"
                      }`}
                    >
                      {reg.label}
                    </button>
                  ))}
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {isJa ? "パートナーの声" : "Partner Voice"}
                </span>
                <select
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                >
                  {LIVE_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <p className="text-xs text-[var(--text-muted)]">
                {isJa
                  ? "マイクを許可するとすぐに日本語で通話が始まります。"
                  : "Allow microphone access to start speaking immediately."}
              </p>
              <button
                type="button"
                onClick={startCall}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-text)] shadow-sm transition-all hover:opacity-90 active:scale-[0.98]"
              >
                <PhoneCall className="h-4 w-4" />
                {isJa ? "ハンズフリー通話を始める" : "Start Hands-Free Call"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONNECTING / ACTIVE / FINISHING CALL PHASE */}
      {(phase === "connecting" || phase === "active" || phase === "finishing") && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          {/* Left: Voice Orb & Controls */}
          <div className="flex flex-col items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
            <div className="w-full space-y-1 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1 text-xs font-medium text-[var(--text)]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    phase === "active"
                      ? partnerSpeaking
                        ? "bg-[var(--indigo)] animate-pulse"
                        : muted
                          ? "bg-[var(--text-muted)]"
                          : "bg-[var(--ins-text)] animate-pulse"
                      : "bg-[var(--brand)] animate-pulse"
                  }`}
                />
                <span>
                  {phase === "connecting"
                    ? isJa
                      ? "接続中..."
                      : "Connecting..."
                    : phase === "finishing"
                      ? isJa
                        ? "振り返りを作成中..."
                        : "Creating post-call review..."
                      : muted
                        ? isJa
                          ? "ミュート中"
                          : "Muted"
                        : partnerSpeaking
                          ? isJa
                            ? "相手が話しています（割り込みOK）"
                            : "Partner speaking (barge-in OK)"
                          : isJa
                            ? "聞いています — そのまま話してください"
                            : "Listening — speak naturally"}
                </span>
              </div>

              {activeMeta && (
                <div className="pt-2">
                  <h2 className="font-serif text-lg font-semibold text-[var(--text)]">
                    {activeMeta.title}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {activeMeta.partnerRole} · {formatDuration(elapsedSec)}
                  </p>
                </div>
              )}
            </div>

            {/* Organic Voice Orb */}
            <div className="relative my-10 flex h-44 w-44 items-center justify-center">
              <div
                aria-hidden="true"
                style={{
                  transform: `scale(${orbScale.toFixed(3)})`,
                  transition: "transform 90ms ease-out",
                }}
                className={`absolute inset-0 rounded-full opacity-25 blur-xl ${
                  partnerSpeaking
                    ? "bg-[var(--indigo)]"
                    : muted
                      ? "bg-[var(--text-muted)]"
                      : "bg-[var(--brand)]"
                }`}
              />
              <div
                style={{
                  transform: `scale(${(1 + (orbScale - 1) * 0.65).toFixed(3)})`,
                  transition: "transform 90ms ease-out",
                }}
                className={`relative flex h-32 w-32 items-center justify-center rounded-full border-2 shadow-md ${
                  partnerSpeaking
                    ? "border-[var(--indigo)]/70 bg-[var(--indigo)]/15 text-[var(--indigo)]"
                    : muted
                      ? "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                      : "border-[var(--brand)]/60 bg-[var(--brand-soft)] text-[var(--brand)]"
                }`}
              >
                {phase === "connecting" || phase === "finishing" ? (
                  <Loader2 className="h-10 w-10 animate-spin" />
                ) : partnerSpeaking ? (
                  <Volume2 className="h-10 w-10" />
                ) : muted ? (
                  <MicOff className="h-10 w-10" />
                ) : (
                  <AudioLines className="h-10 w-10" />
                )}
              </div>
            </div>

            {/* Call Controls */}
            <div className="flex w-full items-center justify-center gap-3">
              <button
                type="button"
                disabled={phase !== "active"}
                onClick={toggleMute}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
                  muted
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--brand)]/50"
                }`}
              >
                {muted ? (
                  <>
                    <MicOff className="h-4 w-4" />
                    {isJa ? "ミュート解除" : "Unmute"}
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    {isJa ? "ミュート" : "Mute"}
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={phase === "finishing"}
                onClick={endCall}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--del-text)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <PhoneOff className="h-4 w-4" />
                {isJa ? "終了＆振り返り" : "End & Review"}
              </button>
            </div>
          </div>

          {/* Right: Live Transcript */}
          <div className="flex max-h-[460px] flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
            <div className="border-b border-[var(--border)] px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {isJa ? "リアルタイム文字起こし" : "Live Transcript"}
              </h3>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {transcript.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                  {isJa
                    ? "話し始めると、あなたと相手の日本語がここに表示されます..."
                    : "Your live Japanese transcript will appear here as you speak..."}
                </p>
              ) : (
                transcript.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex ${
                      turn.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                        turn.role === "user"
                          ? "bg-[var(--brand)] text-[var(--brand-text)]"
                          : "border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                      }`}
                    >
                      <div
                        className={`mb-0.5 text-[10px] font-medium ${
                          turn.role === "user"
                            ? "text-white/80"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {turn.role === "user"
                          ? t.roleplay.youLabel
                          : activeMeta?.partnerRole || "パートナー"}
                      </div>
                      <p className="whitespace-pre-wrap">{turn.text}</p>
                    </div>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>
      )}

      {/* POST-CALL REVIEW PHASE */}
      {phase === "review" && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {isJa ? "通話終了" : "Call Completed"} ·{" "}
                {formatDuration(elapsedSec)}
              </p>
              <h2 className="font-serif text-xl font-bold text-[var(--text)]">
                {activeMeta?.title || "フリートーク"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2 text-sm font-semibold text-[var(--brand-text)] transition-opacity hover:opacity-90"
            >
              <RotateCcw className="h-4 w-4" />
              {isJa ? "もう一度話す" : "Talk Again"}
            </button>
          </div>

          {review && (
            <div className="space-y-5">
              {/* Summary */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-base font-semibold text-[var(--text)]">
                    {t.roleplay.postMortemTitle}
                  </h3>
                  <span className="rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3 py-0.5 text-xs font-semibold text-[var(--brand)]">
                    {t.roleplay.registerScoreLabel}: {review.registerScore}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--text)]/90">
                  {review.overallFeedback}
                </p>
              </div>

              {/* Key Upgrades */}
              {review.turnHighlights.length > 0 && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
                  <h3 className="mb-3 font-serif text-base font-semibold text-[var(--text)]">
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
                            ✓ {isJa ? "自然な表現" : "Natural"}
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
                        <p className="mt-1.5 text-xs text-[var(--text-muted)]">{h.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Extracted Gaps -> SRS / Notes */}
              {review.extractedGaps.length > 0 && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
                  <h3 className="mb-3 font-serif text-base font-semibold text-[var(--text)]">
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
                            {gap.userAttempt && (
                              <p className="text-xs text-[var(--text-muted)]">
                                {isJa ? "あなた：" : "You: "}
                                {gap.userAttempt}
                              </p>
                            )}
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
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--brand)] transition-opacity hover:opacity-90 disabled:opacity-60"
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
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] transition-colors hover:border-[var(--brand)]/40 disabled:opacity-60"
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

          {/* Full Transcript Archive */}
          {transcript.length > 0 && (
            <details className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs">
              <summary className="cursor-pointer text-sm font-semibold text-[var(--text)]">
                {isJa
                  ? `会話ログを見る（${transcript.length}ターン）`
                  : `View full transcript (${transcript.length} turns)`}
              </summary>
              <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                {transcript.map((turn) => (
                  <div key={turn.id} className="text-sm">
                    <span className="font-semibold text-[var(--text-muted)]">
                      {turn.role === "user"
                        ? t.roleplay.youLabel
                        : activeMeta?.partnerRole || "パートナー"}
                      ：
                    </span>
                    <span className="text-[var(--text)]">{turn.text}</span>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
