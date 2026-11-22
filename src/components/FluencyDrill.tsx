"use client";

import { useState } from "react";
import { Loader2, RefreshCw, Sparkles } from "lucide-react";
import {
  FLUENCY_PROMPTS,
  calcCharsPerMinute,
  countJapaneseFillers,
} from "@/lib/fluency";
import type { WritingEntryRow } from "@/db/schema";
import { VoiceRecorderButton } from "./VoiceRecorderButton";
import { SpeakButton } from "./SpeakButton";
import { RubyText } from "./RubyText";
import { HankoStamp } from "./JapaneseMotifs";
import { useUser } from "./UserProvider";

interface RoundResult {
  round: 1 | 2 | 3;
  limitSec: number;
  durationSec: number;
  transcript: string;
  cpm: number;
  fillerCount: number;
  fillers: string[];
}

const ROUNDS: Array<{ round: 1 | 2 | 3; limitSec: number; labelJa: string; labelEn: string }> = [
  { round: 1, limitSec: 60, labelJa: "第1ラウンド (60秒)", labelEn: "Round 1 (60s)" },
  { round: 2, limitSec: 45, labelJa: "第2ラウンド (45秒)", labelEn: "Round 2 (45s)" },
  { round: 3, limitSec: 30, labelJa: "第3ラウンド (30秒)", labelEn: "Round 3 (30s)" },
];

export function FluencyDrill() {
  const { uiLanguage, showFurigana, refreshProfile } = useUser();
  const isJa = uiLanguage === "ja";

  const [promptIdx, setPromptIdx] = useState(0);
  const [activeRoundIdx, setActiveRoundIdx] = useState(0);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<WritingEntryRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentPrompt = FLUENCY_PROMPTS[promptIdx % FLUENCY_PROMPTS.length];
  const currentRound = ROUNDS[Math.min(activeRoundIdx, ROUNDS.length - 1)];
  const allCompleted = results.length >= 3;

  function handleNextPrompt() {
    setPromptIdx((i) => i + 1);
    setActiveRoundIdx(0);
    setResults([]);
    setAnalysis(null);
    setError(null);
  }

  function handleRoundTranscript(text: string, durationSec: number) {
    const { count, matches } = countJapaneseFillers(text);
    const cpm = calcCharsPerMinute(text, durationSec);

    const record: RoundResult = {
      round: currentRound.round,
      limitSec: currentRound.limitSec,
      durationSec,
      transcript: text,
      cpm,
      fillerCount: count,
      fillers: matches,
    };

    setResults((prev) => [
      ...prev.filter((r) => r.round !== currentRound.round),
      record,
    ].sort((a, b) => a.round - b.round));

    if (activeRoundIdx < 2) {
      setActiveRoundIdx((i) => i + 1);
    }
  }

  async function handleAnalyzeLatest() {
    const latest = results[results.length - 1];
    if (!latest || analyzing) return;
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: "ja",
          register: currentPrompt.register,
          mode: "prompt",
          promptText: `4/3/2スピーキング「${currentPrompt.title}」：${currentPrompt.prompt}`,
          userText: latest.transcript,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      setAnalysis(data.entry);
      refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Prompt Card */}
      <section className="washi-card space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold" style={{ color: "var(--brand)" }}>
              4/3/2 {isJa ? "瞬間スピーキング" : "Fluency Drill"}
            </div>
            <h2 className="font-jp-serif mt-0.5 text-base font-bold">
              {currentPrompt.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleNextPrompt}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isJa ? "別のお題" : "Next Topic"}</span>
          </button>
        </div>

        <p className="text-sm leading-relaxed">{currentPrompt.prompt}</p>

        <div className="flex flex-wrap items-center gap-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
          <span>{isJa ? "話すヒント:" : "Talk about:"}</span>
          {currentPrompt.hints.map((h) => (
            <span
              key={h}
              className="rounded-md border px-2 py-0.5"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface-muted)",
              }}
            >
              {h}
            </span>
          ))}
        </div>

        {/* 3-Round Stepper */}
        <div className="grid grid-cols-3 gap-2 pt-2">
          {ROUNDS.map((r, idx) => {
            const done = results.some((res) => res.round === r.round);
            const active = !allCompleted && activeRoundIdx === idx;
            return (
              <button
                key={r.round}
                type="button"
                onClick={() => setActiveRoundIdx(idx)}
                className="rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors"
                style={{
                  borderColor: active
                    ? "var(--brand)"
                    : done
                      ? "var(--ins-text)"
                      : "var(--border)",
                  backgroundColor: active
                    ? "var(--brand-soft)"
                    : done
                      ? "var(--ins-bg)"
                      : "var(--bg)",
                  color: active
                    ? "var(--brand)"
                    : done
                      ? "var(--ins-text)"
                      : "var(--text-muted)",
                }}
              >
                <div>{isJa ? r.labelJa : r.labelEn}</div>
                <div className="mt-0.5 text-[10px] opacity-80">
                  {done
                    ? isJa
                      ? "完了 ✓"
                      : "Done ✓"
                    : active
                      ? isJa
                        ? "録音しよう"
                        : "Ready"
                      : isJa
                        ? "待機中"
                        : "Up next"}
                </div>
              </button>
            );
          })}
        </div>

        {/* Recorder Control */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface-muted)",
          }}
        >
          <div className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
            {allCompleted
              ? isJa
                ? "全3ラウンド完了！下の結果でスピードとフィラー数の変化を見てみよう。"
                : "All 3 rounds complete! Compare your speed and filler drop below."
              : isJa
                ? `${currentRound.labelJa}：止まらずに話し切ってみよう（最大${currentRound.limitSec}秒で自動停止）`
                : `${currentRound.labelEn}: Speak without stopping (auto-stops at ${currentRound.limitSec}s)`}
          </div>

          <VoiceRecorderButton
            mode="verbatim"
            maxSeconds={currentRound.limitSec}
            onTranscript={handleRoundTranscript}
            label={
              isJa
                ? `第${currentRound.round}ラウンドを録音`
                : `Record Round ${currentRound.round}`
            }
          />
        </div>
      </section>

      {/* Round Results & Fluency Progression */}
      {results.length > 0 && (
        <section className="washi-card animate-fade-up space-y-3 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {allCompleted && <HankoStamp char="完" title="Completed" />}
              <h3 className="font-jp-serif text-sm font-bold">
                {isJa ? "ラウンド別の記録" : "Round-by-Round Fluency"}
              </h3>
            </div>

            <button
              type="button"
              onClick={handleAnalyzeLatest}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: "var(--brand)",
                color: "var(--brand-text)",
              }}
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {analyzing
                  ? isJa
                    ? "分析中..."
                    : "Analyzing..."
                  : isJa
                    ? "最新ラウンドを添削"
                    : "Get Native Rewrite"}
              </span>
            </button>
          </div>

          <div className="space-y-2.5">
            {results.map((r) => (
              <div
                key={r.round}
                className="rounded-xl border p-3.5 text-sm"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                <div
                  className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span className="font-semibold" style={{ color: "var(--brand)" }}>
                    {isJa ? `第${r.round}ラウンド` : `Round ${r.round}`} ({r.durationSec}s)
                  </span>
                  <div className="flex items-center gap-3">
                    <span>
                      {isJa ? "スピード" : "Speed"}:{" "}
                      <strong style={{ color: "var(--text)" }}>
                        {r.cpm} {isJa ? "文字/分" : "chars/min"}
                      </strong>
                    </span>
                    <span>
                      {isJa ? "フィラー" : "Fillers"}:{" "}
                      <strong
                        style={{
                          color: r.fillerCount === 0 ? "var(--ins-text)" : "var(--text)",
                        }}
                      >
                        {r.fillerCount}
                      </strong>
                    </span>
                  </div>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{r.transcript}</p>
              </div>
            ))}
          </div>

          {error && (
            <p className="text-xs" style={{ color: "var(--del-text)" }}>
              {error}
            </p>
          )}
        </section>
      )}

      {/* Optional Native Rewrite + Shadowing Audio */}
      {analysis && (
        <section className="washi-card animate-fade-up space-y-3 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {isJa
                ? "自然な言い換え（聴いてシャドーイングしよう）"
                : "Native Rewrite (Listen & Shadow)"}
            </h3>
            <SpeakButton
              text={analysis.nativeRewrite}
              label={isJa ? "お手本を聴く" : "Listen & Shadow"}
            />
          </div>
          <p className="font-jp-serif whitespace-pre-wrap text-base leading-loose">
            <RubyText
              text={analysis.nativeRewrite}
              furigana={analysis.nativeRewriteFurigana}
              showFurigana={showFurigana}
            />
          </p>
          {analysis.notes.length > 0 && (
            <div
              className="space-y-1 border-t pt-2.5 text-xs"
              style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
            >
              {analysis.notes.map((n, i) => (
                <p key={i}>
                  <strong style={{ color: "var(--text)" }}>{n.title}:</strong>{" "}
                  {n.explanation}
                </p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
