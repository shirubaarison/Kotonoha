"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  JAPANESE_AVATARS,
  resolveJapaneseAvatarId,
  toAvatarValue,
} from "@/lib/avatars";
import { REGISTERS } from "@/lib/schemas";
import { formatUsd } from "@/lib/pricing";
import { useUser } from "./UserProvider";
import { ShrineHeroBanner } from "./JapaneseMotifs";
import { JapaneseAvatar } from "./JapaneseAvatar";
import { SpeakButton } from "./SpeakButton";
import { AnkiSyncBar } from "./AnkiSyncBar";
import { ThemeSelector } from "./ThemeSelector";
import { StreakHeatmap } from "./StreakHeatmap";

interface SpeakerOption {
  id: string;
  label: string;
}

export function ProfileView() {
  const router = useRouter();
  const {
    user,
    levelInfo,
    recentEvents,
    activityHeatmap,
    usageSummary,
    loading,
    uiLanguage,
    t,
    refreshProfile,
    updatePreferences,
  } = useUser();

  const [speakers, setSpeakers] = useState<SpeakerOption[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/tts/speakers", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.speakers) {
          setSpeakers(data.speakers);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await authClient.signOut();
    await refreshProfile();
    router.push("/login");
    router.refresh();
  }

  if (loading || !user) {
    return (
      <div
        className="flex items-center justify-center py-16"
        style={{ color: "var(--text-muted)" }}
      >
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle={t.profile.heroTitle}
        enSubtitle={t.profile.heroSubtitle}
      />

      {/* Account */}
      <section className="washi-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
            <JapaneseAvatar
              avatar={user.avatarUrl}
              className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
            />
            <div className="min-w-0">
              <div className="font-jp-serif truncate text-sm font-bold sm:text-base">
                {user.name}
              </div>
              <div
                className="truncate text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {user.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:opacity-85 sm:px-3.5"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--bg)",
              color: "var(--text)",
            }}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.profile.signOut}</span>
          </button>
        </div>
      </section>

      {/* XP & Progress */}
      <section className="washi-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-jp-serif text-base font-bold">
              {t.profile.levelLabel(levelInfo.level, user.xp)}
            </h2>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t.profile.nextLevel(
                levelInfo.currentLevelXp,
                levelInfo.nextLevelXp,
                levelInfo.level + 1
              )}
            </p>
          </div>
          <div className="text-sm font-semibold" style={{ color: "var(--brand)" }}>
            {t.profile.streak(user.streakDays)}
          </div>
        </div>

        <div
          className="h-2.5 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: "var(--surface-muted)" }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${levelInfo.pct}%`,
              backgroundColor: "var(--brand)",
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
          {[
            {
              label: t.profile.stats.chars,
              value: `${user.totalCharsWritten.toLocaleString()}${t.profile.stats.charsUnit}`,
            },
            {
              label: t.profile.stats.turns,
              value: `${user.totalRoleplayTurns}${t.profile.stats.timesUnit}`,
            },
            {
              label: t.profile.stats.reviews,
              value: `${user.totalSrsReviews}${t.profile.stats.timesUnit}`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border p-3"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {stat.label}
              </div>
              <div className="font-jp-serif mt-1 text-lg font-bold">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Activity & Streak Heatmap */}
      <StreakHeatmap
        activities={activityHeatmap}
        streakDays={user.streakDays}
        uiLanguage={uiLanguage}
      />

      {/* Preferences: Theme, UI Language, Furigana, Default Register, Voice */}
      <section className="washi-card space-y-5 rounded-2xl p-5">
        <h2 className="font-jp-serif text-base font-bold">{t.profile.prefsTitle}</h2>

        {/* Color Theme (System / Light / Dark) */}
        <ThemeSelector uiLanguage={uiLanguage} />

        {/* Interface Language Toggle */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-sm font-semibold">{t.profile.uiLangTitle}</div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t.profile.uiLangDesc}
            </p>
          </div>
          <div
            className="flex items-center gap-1 rounded-full border p-0.5"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
            role="group"
            aria-label="Interface language"
          >
            {(
              [
                { id: "ja", label: "日本語" },
                { id: "en", label: "English" },
              ] as const
            ).map((lang) => {
              const active = uiLanguage === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => updatePreferences({ uiLanguage: lang.id })}
                  className="rounded-full px-3.5 py-1 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? "var(--brand)" : "transparent",
                    color: active ? "var(--brand-text)" : "var(--text-muted)",
                  }}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Furigana Global Toggle */}
        <div
          className="flex items-center justify-between gap-4 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-sm font-semibold">{t.profile.furiganaTitle}</div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t.profile.furiganaDesc}
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={user.showFurigana}
              onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
              className="h-4 w-4"
            />
            <span>{user.showFurigana ? "ON" : "OFF"}</span>
          </label>
        </div>

        {/* Default Register */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-sm font-semibold">{t.profile.defaultRegisterTitle}</div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t.profile.defaultRegisterDesc}
            </p>
          </div>
          <div className="flex gap-1.5">
            {REGISTERS.ja.map((r) => {
              const active = user.defaultRegister === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      defaultRegister: r.id as "tameguchi" | "teineigo" | "keigo",
                    })
                  }
                  className="rounded-full border px-3 py-1 text-xs font-semibold"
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
        </div>

        {/* Japanese Avatar Picker */}
        <div
          className="space-y-3 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-sm font-semibold">
              {uiLanguage === "ja" ? "アバター" : "Japanese Avatar"}
            </div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {uiLanguage === "ja"
                ? "プロフィールやサイドバーに表示する和風アバターを選べます。"
                : "Choose a Japanese illustration avatar for your profile and sidebar."}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
            {JAPANESE_AVATARS.map((av) => {
              const selected = resolveJapaneseAvatarId(user.avatarUrl) === av.id;
              return (
                <button
                  key={av.id}
                  type="button"
                  onClick={() =>
                    updatePreferences({ avatarUrl: toAvatarValue(av.id) })
                  }
                  aria-pressed={selected}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 transition-all ${
                    selected
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]/60 ring-2 ring-[var(--brand)]/25"
                      : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--brand)]/50"
                  }`}
                >
                  <JapaneseAvatar avatarId={av.id} className="h-11 w-11" />
                  <span className="text-[11px] font-medium text-[var(--text)]">
                    {uiLanguage === "ja" ? av.labelJa : av.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Selection */}
        <div
          className="space-y-3 border-b pb-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div>
            <div className="text-sm font-semibold">{t.profile.voiceTitle}</div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {t.profile.voiceDesc}
            </p>
          </div>

          <div className="space-y-3">
            {/* My Voice */}
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                htmlFor="tts-voice"
                className="w-full text-xs font-semibold sm:w-44"
              >
                {uiLanguage === "ja"
                  ? "自分の声（お手本・SRS・メモ）"
                  : "My Voice (Shadowing, SRS)"}
              </label>
              <select
                id="tts-voice"
                value={user.ttsVoice || "Kore"}
                onChange={(e) => updatePreferences({ ttsVoice: e.target.value })}
                className="rounded-lg border px-3 py-1.5 text-sm outline-none"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {(speakers.length > 0
                  ? speakers
                  : [
                      { id: "Kore", label: "Kore（はっきり・丁寧）" },
                      { id: "Aoede", label: "Aoede（やわらかい・自然）" },
                      { id: "Zephyr", label: "Zephyr（明るい・会話向け）" },
                      { id: "Leda", label: "Leda（落ち着いた・上品）" },
                      { id: "Puck", label: "Puck（軽快・カジュアル）" },
                      { id: "Charon", label: "Charon（低め・落ち着いた男性）" },
                    ]
                ).map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.label}
                  </option>
                ))}
              </select>

              <SpeakButton
                text="こんにちは！今日の日本語アウトプットも一緒に頑張りましょう。"
                voice={user.ttsVoice || "Kore"}
                label={t.profile.voiceTestBtn}
              />
            </div>
          </div>
        </div>

        {/* Anki Integration */}
        <div className="space-y-3">
          <div>
            <div className="text-sm font-semibold">
              {uiLanguage === "ja" ? "Anki エクスポート" : "Anki Export"}
            </div>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              {uiLanguage === "ja"
                ? "保存したSRSカードやメモを、Ankiにそのまま取り込める .tsv ファイルとして書き出せます。"
                : "Export your SRS cards and Notes as an Anki-ready .tsv file (with ruby furigana and tags)."}
            </p>
          </div>
          <AnkiSyncBar source="all" showDeckPicker />
        </div>
      </section>

      {/* Token & Cost Usage */}
      <section className="washi-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-jp-serif text-base font-bold">
            {uiLanguage === "ja"
              ? "トークン使用量・推定コスト"
              : "Token & Cost Usage"}
          </h2>
          <span
            className="text-sm font-bold"
            style={{
              color: usageSummary.creditLimitReached
                ? "var(--del-text)"
                : "var(--brand)",
            }}
          >
            {formatUsd(usageSummary.totalCostUsd)} / $
            {usageSummary.creditLimitUsd.toFixed(2)}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: "var(--text-muted)" }}>
              {uiLanguage === "ja"
                ? `クレジット上限: $${usageSummary.creditLimitUsd.toFixed(2)}`
                : `Credit limit: $${usageSummary.creditLimitUsd.toFixed(2)}`}
            </span>
            <span
              className="font-semibold"
              style={{
                color: usageSummary.creditLimitReached
                  ? "var(--del-text)"
                  : "var(--text-muted)",
              }}
            >
              {usageSummary.creditLimitReached
                ? uiLanguage === "ja"
                  ? "上限到達"
                  : "Limit reached"
                : uiLanguage === "ja"
                  ? `残り ${formatUsd(usageSummary.remainingCreditUsd)}`
                  : `${formatUsd(usageSummary.remainingCreditUsd)} remaining`}
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: "var(--surface-muted)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${usageSummary.creditUsedPct}%`,
                backgroundColor: usageSummary.creditLimitReached
                  ? "var(--del-text)"
                  : "var(--brand)",
              }}
            />
          </div>
          {usageSummary.creditLimitReached && (
            <p
              className="rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--del-text) 35%, transparent)",
                backgroundColor: "var(--del-bg)",
                color: "var(--del-text)",
              }}
            >
              {uiLanguage === "ja"
                ? `AIクレジットの上限（$${usageSummary.creditLimitUsd.toFixed(2)}）に達したため、新規のAI生成機能は一時停止されています。`
                : `You have reached your $${usageSummary.creditLimitUsd.toFixed(2)} AI credit limit. New AI generation requests are paused.`}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
          {[
            {
              label: uiLanguage === "ja" ? "合計トークン" : "Total Tokens",
              value: usageSummary.totalTokens.toLocaleString(),
            },
            {
              label: uiLanguage === "ja" ? "入力 / 出力" : "Input / Output",
              value: `${usageSummary.totalInputTokens.toLocaleString()} / ${usageSummary.totalOutputTokens.toLocaleString()}`,
            },
            {
              label: uiLanguage === "ja" ? "API呼び出し" : "API Calls",
              value: `${usageSummary.totalRequests.toLocaleString()}${uiLanguage === "ja" ? "回" : ""}`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border p-3"
              style={{
                backgroundColor: "var(--bg)",
                borderColor: "var(--border)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                {stat.label}
              </div>
              <div className="mt-1 truncate text-sm font-bold sm:text-base">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {usageSummary.byModel.length > 0 && (
          <div
            className="divide-y rounded-xl border text-xs"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
          >
            {usageSummary.byModel.map((m) => (
              <div
                key={m.model}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                style={{ borderColor: "var(--border)" }}
              >
                <span className="font-mono font-medium">{m.model}</span>
                <span style={{ color: "var(--text-muted)" }}>
                  {m.requests} {uiLanguage === "ja" ? "回" : "calls"} ·{" "}
                  {(m.inputTokens + m.outputTokens).toLocaleString()} tok ·{" "}
                  <strong style={{ color: "var(--text)" }}>
                    {formatUsd(m.costUsd)}
                  </strong>
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Background Audio Pre-generation Toggle */}
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border p-3.5"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-bold sm:text-sm">
              {uiLanguage === "ja"
                ? "音声の自動事前生成（先読みキャッシュ）"
                : "Background Audio Pre-generation"}
            </div>
            <p
              className="text-[11px] leading-relaxed"
              style={{ color: "var(--text-muted)" }}
            >
              {user.pregenerateAudio
                ? uiLanguage === "ja"
                  ? "ON：新しいSRSカード・ロールプレイ返信・添削・メモ・先生の例文の音声をバックグラウンドで自動生成して保存します。再生が即座に始まりますが、聴かない音声にも少量のクレジットを消費します。"
                  : "ON: Automatically generates and saves audio in the background for new SRS cards, roleplay replies, rewrites, notes, and tutor examples for instant playback. Uses a small amount of TTS credits even for clips you don't play."
                : uiLanguage === "ja"
                  ? "OFF（再生時のみ）：再生ボタンを押したとき、またはカードの答えを表示したときだけ音声を生成します。クレジットとトークンを節約できます。"
                  : "OFF (On-demand): Only generates audio when you click play or reveal a flashcard answer, saving TTS tokens and credits."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={user.pregenerateAudio}
            onClick={() =>
              updatePreferences({ pregenerateAudio: !user.pregenerateAudio })
            }
            className="shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
            style={{
              borderColor: user.pregenerateAudio
                ? "var(--brand)"
                : "var(--border)",
              backgroundColor: user.pregenerateAudio
                ? "var(--brand)"
                : "var(--surface)",
              color: user.pregenerateAudio
                ? "var(--brand-text)"
                : "var(--text-muted)",
            }}
          >
            {user.pregenerateAudio
              ? "ON"
              : uiLanguage === "ja"
                ? "OFF（再生時のみ）"
                : "OFF (On-demand)"}
          </button>
        </div>

      </section>

      {/* Recent XP Activity */}
      <section className="washi-card rounded-2xl p-5">
        <h2 className="font-jp-serif mb-3 text-base font-bold">
          {t.profile.recentXpTitle}
        </h2>
        {recentEvents.length === 0 ? (
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {t.profile.recentXpEmpty}
          </p>
        ) : (
          <div className="divide-y text-sm" style={{ borderColor: "var(--border)" }}>
            {recentEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-3 py-2"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{ev.label}</div>
                  <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    {new Date(ev.createdAt).toLocaleString()}
                  </div>
                </div>
                <span
                  className="shrink-0 text-xs font-bold"
                  style={{ color: "var(--brand)" }}
                >
                  +{ev.amount} XP
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
