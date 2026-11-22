"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Flame,
  History,
  MessageCircle,
  MessagesSquare,
  PenLine,
  Repeat,
  StickyNote,
} from "lucide-react";
import { JapaneseAvatar } from "./JapaneseAvatar";
import { StreakHeatmap } from "./StreakHeatmap";
import { useUser } from "./UserProvider";

export function DashboardHome() {
  const {
    user,
    levelInfo,
    recentEvents,
    activityHeatmap,
    uiLanguage,
    t,
  } = useUser();
  const isJa = uiLanguage === "ja";
  const [dueCount, setDueCount] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch("/api/srs/cards", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.dueCount === "number") {
          setDueCount(data.dueCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  const primaryModes = [
    {
      href: "/roleplay",
      icon: MessagesSquare,
      title: isJa ? "ロールプレイ" : "Roleplay",
      badge: isJa ? "14シーン" : "14 scenarios",
      desc: isJa
        ? "居酒屋・新幹線・職場の敬語など、リアルな場面で自然な言い回しを練習。"
        : "Practice 14 real-life Japanese situations across casual, polite, and keigo registers.",
    },
    {
      href: "/live",
      icon: AudioLines,
      title: isJa ? "フリートーク（音声）" : "Live Voice Talk",
      badge: isJa ? "リアルタイム" : "Hands-free",
      desc: isJa
        ? "AIパートナーと声だけで自然な日本語会話。通話後に表現のブラッシュアップ付き。"
        : "Spoken Japanese calls with character-matched voices and post-call native upgrades.",
    },
    {
      href: "/chat",
      icon: MessageCircle,
      title: isJa ? "LINE風チャット" : "LINE Chat",
      badge: isJa ? "既読・返信" : "Texting",
      desc: isJa
        ? "友達や同僚とのリアルなメッセージのやり取りをテンポよく練習。"
        : "Multi-bubble Japanese texting practice with naturalness coaching.",
    },
    {
      href: "/practice",
      icon: PenLine,
      title: isJa ? "アウトプット練習" : "Output Practice",
      badge: isJa ? "書く・話す" : "Write & Speak",
      desc: isJa
        ? "三行日記・文体変換・場面描写・4/3/2スピーキングドリル。"
        : "3-line diary, register shifts, scene description, and 4/3/2 fluency drills.",
    },
  ];

  const quickTools = [
    {
      href: "/review",
      icon: Repeat,
      label: isJa ? "SRS 復習" : "SRS Review",
      meta:
        typeof dueCount === "number"
          ? dueCount > 0
            ? isJa
              ? `${dueCount}枚 復習待ち`
              : `${dueCount} due`
            : isJa
              ? "完了済み"
              : "All caught up"
          : isJa
            ? "FSRSカード"
            : "Flashcards",
      highlight: typeof dueCount === "number" && dueCount > 0,
    },
    {
      href: "/notes",
      icon: StickyNote,
      label: isJa ? "メモ" : "Notes",
      meta: isJa ? "保存した表現" : "Saved phrases",
      highlight: false,
    },
    {
      href: "/blog",
      icon: BookOpen,
      label: isJa ? "読み物" : "Blog",
      meta: isJa ? "文化・フレーズ" : "Culture & tips",
      highlight: false,
    },
    {
      href: "/history",
      icon: History,
      label: isJa ? "学習記録" : "History",
      meta: isJa ? "過去の添削" : "Past sessions",
      highlight: false,
    },
  ];

  const displayName = user?.name || (isJa ? "学習者" : "Learner");
  const hasDueCards = typeof dueCount === "number" && dueCount > 0;

  return (
    <div className="space-y-6">
      {/* Welcome Hero Card */}
      <section className="washi-card relative overflow-hidden rounded-2xl p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full opacity-20 blur-2xl"
          style={{ backgroundColor: "var(--brand)" }}
        />

        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3.5">
            <JapaneseAvatar
              avatar={user?.avatarUrl}
              className="h-12 w-12 shrink-0 sm:h-14 sm:w-14"
            />
            <div className="min-w-0">
              <h1 className="font-jp-serif truncate text-lg font-bold sm:text-xl">
                {isJa
                  ? `おかえりなさい、${displayName}さん`
                  : `Welcome back, ${displayName}`}
              </h1>
              <div
                className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="font-semibold text-[var(--text)]">
                  Lv.{levelInfo.level} · {(user?.xp ?? 0).toLocaleString()} XP
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand)]">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  {isJa
                    ? `${user?.streakDays ?? 0}日連続`
                    : `${user?.streakDays ?? 0}-day streak`}
                </span>
              </div>
            </div>
          </div>

          <Link
            href={hasDueCards ? "/review" : "/roleplay"}
            className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-semibold shadow-sm transition-opacity hover:opacity-90 sm:text-sm"
            style={{
              backgroundColor: "var(--brand)",
              color: "var(--brand-text)",
            }}
          >
            <span>
              {hasDueCards
                ? isJa
                  ? `復習を始める（${dueCount}枚）`
                  : `Review ${dueCount} due cards`
                : isJa
                  ? "ロールプレイを始める"
                  : "Start a Roleplay"}
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {/* Level Progress Bar */}
        <div className="relative mt-4 space-y-1.5">
          <div
            className="h-2 w-full overflow-hidden rounded-full"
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
          <div
            className="flex items-center justify-between text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span>
              {t.profile.nextLevel(
                levelInfo.currentLevelXp,
                levelInfo.nextLevelXp,
                levelInfo.level + 1
              )}
            </span>
            <span className="tabular-nums">{levelInfo.pct}%</span>
          </div>
        </div>
      </section>

      {/* 4 Primary Output Modes */}
      <section className="space-y-2.5">
        <h2
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isJa ? "今日のアウトプットを選ぶ" : "Choose Today's Output"}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {primaryModes.map((mode) => {
            const Icon = mode.icon;
            return (
              <Link
                key={mode.href}
                href={mode.href}
                className="washi-card washi-card-interactive group flex flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: "var(--brand-soft)",
                      color: "var(--brand)",
                    }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {mode.badge}
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-jp-serif text-base font-bold">
                      {mode.title}
                    </h3>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                      style={{ color: "var(--brand)" }}
                      aria-hidden="true"
                    />
                  </div>
                  <p
                    className="mt-1 text-xs leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {mode.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Quick Study Tools */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {quickTools.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.href}
              href={tool.href}
              className="washi-card washi-card-interactive flex items-center gap-2.5 rounded-xl p-3"
              style={
                tool.highlight
                  ? { borderColor: "color-mix(in srgb, var(--brand) 50%, var(--border))" }
                  : undefined
              }
            >
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: tool.highlight
                    ? "var(--brand-soft)"
                    : "var(--bg)",
                  color: tool.highlight ? "var(--brand)" : "var(--text-muted)",
                }}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold">{tool.label}</div>
                <div
                  className="truncate text-[11px]"
                  style={{
                    color: tool.highlight
                      ? "var(--brand)"
                      : "var(--text-muted)",
                  }}
                >
                  {tool.meta}
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      {/* Study Streak & Activity Heatmap */}
      <StreakHeatmap
        activities={activityHeatmap}
        streakDays={user?.streakDays ?? 0}
        uiLanguage={uiLanguage}
      />

      {/* Recent XP Activity */}
      {recentEvents.length > 0 && (
        <section className="washi-card rounded-2xl p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-jp-serif text-base font-bold">
              {t.profile.recentXpTitle}
            </h2>
            <Link
              href="/history"
              className="text-xs font-semibold hover:underline"
              style={{ color: "var(--brand)" }}
            >
              {isJa ? "すべて見る →" : "View all →"}
            </Link>
          </div>
          <div
            className="divide-y text-sm"
            style={{ borderColor: "var(--border)" }}
          >
            {recentEvents.slice(0, 5).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-3 py-2"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium sm:text-sm">
                    {ev.label}
                  </div>
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {new Date(ev.createdAt).toLocaleString()}
                  </div>
                </div>
                <span
                  className="shrink-0 text-xs font-bold tabular-nums"
                  style={{ color: "var(--brand)" }}
                >
                  +{ev.amount} XP
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
