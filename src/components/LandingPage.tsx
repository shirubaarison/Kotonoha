"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  MessageCircle,
  MessagesSquare,
  PenLine,
  Sparkles,
} from "lucide-react";
import { HankoStamp, ToriiSunLogo } from "./JapaneseMotifs";

type Lang = "en" | "ja";
type RegisterKey = "tameguchi" | "teineigo" | "keigo";

interface ExampleUpgrade {
  registerLabel: string;
  contextEn: string;
  contextJa: string;
  learner: string;
  native: string;
  tipEn: string;
  tipJa: string;
}

const REGISTER_EXAMPLES: Record<RegisterKey, ExampleUpgrade> = {
  tameguchi: {
    registerLabel: "ため口",
    contextEn: "Texting a friend on LINE",
    contextJa: "友だちへのLINE",
    learner: "ごめん、今日ちょっと忙しいから行けません。",
    native: "ごめん、今日ちょっとバタバタしてて行けなさそう🙏",
    tipEn: "Softens the decline naturally with バタバタしてて + 行けなさそう.",
    tipJa: "「バタバタしてて」「行けなさそう」で角の立たない自然な断り方に。",
  },
  teineigo: {
    registerLabel: "丁寧語",
    contextEn: "Ordering at an izakaya",
    contextJa: "居酒屋での注文",
    learner: "すみません、英語のメニューをください。",
    native: "すみません、メニューって英語のもありますか？",
    tipEn: "Checking availability with 〜って…ありますか？ sounds relaxed and native.",
    tipJa: "「〜って…ありますか？」と尋ねると自然で柔らかい印象になります。",
  },
  keigo: {
    registerLabel: "敬語",
    contextEn: "Notifying your manager of a train delay",
    contextJa: "上司への電車遅延連絡",
    learner: "すみません、電車が遅れて15分遅刻します。",
    native: "申し訳ございません。電車の遅延で15分ほど遅れそうです。",
    tipEn: "Pairs 申し訳ございません with 15分ほど遅れそうです for polite office tone.",
    tipJa: "「申し訳ございません」と「〜ほど遅れそうです」で簡潔なビジネス表現に。",
  },
};

const COPY = {
  en: {
    navBlog: "Blog",
    navSignIn: "Sign in",
    navCta: "Start free",
    navStudio: "Open Studio",
    eyebrow: "Japanese Output Studio",
    headline: "You understand Japanese. Now make it yours.",
    subcopy:
      "Bridge the gap from passive comprehension to natural production — with hands-free voice, LINE texting, real-life roleplays, and FSRS flashcards.",
    ctaPrimary: "Start practicing",
    ctaStudio: "Go to Studio",
    ctaSecondary: "Read the blog",
    proof: ["14 Curated Scenarios", "ため口 · 丁寧語 · 敬語"],
    previewTag: "Live Coaching Preview",
    previewYou: "What you said",
    previewNative: "Natural Japanese",
    stepsHeading: "Three steps to active fluency",
    steps: [
      {
        num: "壱",
        title: "Produce",
        desc: "Speak hands-free, text in LINE style, or write in realistic daily Japanese contexts.",
      },
      {
        num: "弐",
        title: "Notice the gap",
        desc: "Compare your phrasing against how a native speaker actually says it in the right register.",
      },
      {
        num: "参",
        title: "Lock it in",
        desc: "Highlight any word for instant JMdict definitions and 1-click FSRS spaced repetition.",
      },
    ],
    pillarsHeading: "Built for output, not passive taps",
    pillars: [
      {
        title: "Hands-Free Live Voice",
        jp: "音声フリートーク",
        desc: "Speak naturally with zero push-to-talk, instant barge-in, dual transcripts, and post-call upgrades.",
        image: "/scenarios/kyoto-cafe.jpg",
        icon: AudioLines,
      },
      {
        title: "LINE-Style SNS Chat",
        jp: "LINE風チャット",
        desc: "Practice real Japanese texting with multi-bubble bursts, 既読 receipts, and tap-to-inspect coaching.",
        image: "/scenarios/cafe-friends-hobby.jpg",
        icon: MessageCircle,
      },
      {
        title: "Situation Roleplays",
        jp: "シチュエーション会話",
        desc: "14 everyday scenes from Shinkansen transfers to izakaya orders and polite workplace declines.",
        image: "/scenarios/shinkansen-gate.jpg",
        icon: MessagesSquare,
      },
      {
        title: "Drills, JMdict & FSRS",
        jp: "練習・辞書・SRS",
        desc: "3-line diary, 4/3/2 speaking fluency, highlight-anywhere dictionary, and Anki .tsv export.",
        image: "/scenarios/office-desk.jpg",
        icon: PenLine,
      },
    ],
    finalTitle: "Turn input into your own words.",
    finalSub: "Free to self-host or start immediately. Explore the public Japanese blog anytime.",
    finalCta: "Create free account",
    footerNote: "Japanese-first active output studio",
  },
  ja: {
    navBlog: "読み物",
    navSignIn: "ログイン",
    navCta: "無料で始める",
    navStudio: "スタジオへ",
    eyebrow: "日本語アウトプット専門スタジオ",
    headline: "わかる日本語を、使える日本語へ。",
    subcopy:
      "読む・聞くだけで終わらせない。ハンズフリー音声会話、LINE風チャット、ロールプレイ、FSRS単語帳で自然なアウトプットを鍛えます。",
    ctaPrimary: "練習を始める",
    ctaStudio: "スタジオを開く",
    ctaSecondary: "読み物（ブログ）",
    proof: ["14の実践シナリオ", "ため口・丁寧語・敬語"],
    previewTag: "自然な言い換えプレビュー",
    previewYou: "あなたの表現",
    previewNative: "ネイティブの自然な表現",
    stepsHeading: "アウトプットが定着する3ステップ",
    steps: [
      {
        num: "壱",
        title: "話す・書く",
        desc: "音声通話、LINE風メッセージ、日常ロールプレイで実際の場面を想定して出力します。",
      },
      {
        num: "弐",
        title: "ギャップに気づく",
        desc: "ため口・丁寧語・敬語の文脈に合わせて、自然な言い換えと差分をその場で確認。",
      },
      {
        num: "参",
        title: "記憶に定着させる",
        desc: "気になる語句をなぞるだけでJMdict辞書を表示し、ワンクリックでFSRS単語帳へ。",
      },
    ],
    pillarsHeading: "実践に特化した4つのスタジオ",
    pillars: [
      {
        title: "ハンズフリー音声会話",
        jp: "Live Voice",
        desc: "ボタン操作なしのリアルタイム音声通話。割り込み発話や通話後の自然な言い換えレビューに対応。",
        image: "/scenarios/kyoto-cafe.jpg",
        icon: AudioLines,
      },
      {
        title: "LINE風SNSチャット",
        jp: "LINE Chat",
        desc: "連続メッセージや「既読」付きのリアルなやり取り。送信吹き出しをタップして自然な文面を確認。",
        image: "/scenarios/cafe-friends-hobby.jpg",
        icon: MessageCircle,
      },
      {
        title: "シチュエーション会話",
        jp: "Roleplay",
        desc: "新幹線・居酒屋・職場連絡など14の現実的な場面で、相手との自然な会話を実践。",
        image: "/scenarios/shinkansen-gate.jpg",
        icon: MessagesSquare,
      },
      {
        title: "ドリル・辞書・SRS",
        jp: "Practice & FSRS",
        desc: "三行日記、4/3/2スピーキング、どこでも辞書引き、Anki（.tsv）書き出しまで一つに。",
        image: "/scenarios/office-desk.jpg",
        icon: PenLine,
      },
    ],
    finalTitle: "今日から、自分の言葉で。",
    finalSub: "アカウントを作成してすぐに開始できます。日本語ブログはログインなしでも読めます。",
    finalCta: "アカウントを作成",
    footerNote: "日本語アウトプット学習スタジオ",
  },
} as const;

export function LandingPage({ isSignedIn }: { isSignedIn: boolean }) {
  const [lang, setLang] = useState<Lang>("en");
  const [register, setRegister] = useState<RegisterKey>("teineigo");
  const c = COPY[lang];
  const ex = REGISTER_EXAMPLES[register];

  return (
    <div className="flex min-h-screen flex-col">
      {/* Sticky Minimal Header */}
      <header
        className="safe-top-header sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "color-mix(in srgb, var(--bg) 88%, transparent)",
        }}
      >
        <div className="h-0.5 w-full" style={{ backgroundColor: "var(--brand)" }} />
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 whitespace-nowrap"
          >
            <ToriiSunLogo className="h-8 w-8 shrink-0" />
            <span className="font-jp-serif text-lg font-bold tracking-wider">
              言の葉
            </span>
            <span
              className="hidden text-xs font-medium tracking-wide sm:inline"
              style={{ color: "var(--text-muted)" }}
            >
              Kotonoha
            </span>
          </Link>

          <nav
            aria-label="Landing navigation"
            className="flex items-center gap-2 sm:gap-3"
          >
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "en" ? "ja" : "en"))}
              aria-label={
                lang === "en" ? "Switch to Japanese" : "Switch to English"
              }
              className="inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors hover:border-[var(--brand)]"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--surface)",
                color: "var(--text-muted)",
              }}
            >
              {lang === "en" ? "日本語" : "EN"}
            </button>

            <Link
              href="/blog"
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-sm font-medium transition-colors hover:text-[var(--brand)] sm:inline-flex"
              style={{ color: "var(--text-muted)" }}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {c.navBlog}
            </Link>

            {isSignedIn ? (
              <Link
                href="/"
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 sm:text-sm"
                style={{
                  backgroundColor: "var(--brand)",
                  color: "var(--brand-text)",
                }}
              >
                {c.navStudio}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex shrink-0 items-center justify-center whitespace-nowrap px-2 py-1.5 text-xs font-medium transition-colors hover:text-[var(--brand)] sm:text-sm"
                  style={{ color: "var(--text)" }}
                >
                  {c.navSignIn}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90 sm:px-4 sm:text-sm"
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  {c.navCta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-5xl px-4 pt-12 pb-14 sm:px-6 sm:pt-18 sm:pb-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy */}
            <div className="animate-fade-up lg:col-span-7">
              <div className="inline-flex items-center gap-2">
                <HankoStamp char="言" size="sm" title="言の葉" />
                <span
                  className="text-xs font-semibold tracking-widest uppercase"
                  style={{ color: "var(--brand)" }}
                >
                  {c.eyebrow}
                </span>
              </div>

              <h1 className="font-jp-serif mt-4 text-3xl leading-[1.18] font-bold tracking-tight sm:text-5xl">
                {c.headline}
              </h1>

              <p
                className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg"
                style={{ color: "var(--text-muted)" }}
              >
                {c.subcopy}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={isSignedIn ? "/" : "/login"}
                  className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  {isSignedIn ? c.ctaStudio : c.ctaPrimary}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/blog"
                  className="inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors hover:border-[var(--brand)]"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface)",
                    color: "var(--text)",
                  }}
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  {c.ctaSecondary}
                </Link>
              </div>

              <div
                className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-5 text-xs font-medium"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                {c.proof.map((item, idx) => (
                  <span key={item} className="inline-flex items-center gap-4">
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="h-1 w-1 rounded-full"
                        style={{ backgroundColor: "var(--gold)" }}
                      />
                    )}
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Interactive Preview Card */}
            <div className="animate-fade-up lg:col-span-5">
              <div className="washi-card overflow-hidden rounded-2xl">
                <div className="relative aspect-[16/9] w-full overflow-hidden">
                  <img
                    src="/scenarios/izakaya-night.jpg"
                    alt="Warm Japanese izakaya street scene at dusk"
                    width={640}
                    height={360}
                    fetchPriority="high"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />
                  <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2 text-white">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {c.previewTag}
                    </span>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-xs">
                      {lang === "en" ? ex.contextEn : ex.contextJa}
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  {/* Register Toggle */}
                  <div
                    role="tablist"
                    aria-label="Japanese register"
                    className="grid grid-cols-3 gap-1 rounded-xl border p-1"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  >
                    {(["tameguchi", "teineigo", "keigo"] as const).map((key) => {
                      const active = register === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setRegister(key)}
                          className="rounded-lg py-1.5 text-xs font-semibold transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--brand)"
                              : "transparent",
                            color: active
                              ? "var(--brand-text)"
                              : "var(--text-muted)",
                          }}
                        >
                          {REGISTER_EXAMPLES[key].registerLabel}
                        </button>
                      );
                    })}
                  </div>

                  {/* Before / After Diff Preview */}
                  <div className="mt-4 space-y-2.5">
                    <div
                      className="rounded-xl px-3.5 py-2.5"
                      style={{ backgroundColor: "var(--del-bg)" }}
                    >
                      <div
                        className="text-[11px] font-semibold"
                        style={{ color: "var(--del-text)" }}
                      >
                        {c.previewYou}
                      </div>
                      <p className="mt-0.5 text-sm leading-relaxed">
                        {ex.learner}
                      </p>
                    </div>

                    <div
                      className="rounded-xl px-3.5 py-2.5"
                      style={{ backgroundColor: "var(--ins-bg)" }}
                    >
                      <div
                        className="text-[11px] font-semibold"
                        style={{ color: "var(--ins-text)" }}
                      >
                        {c.previewNative} · {ex.registerLabel}
                      </div>
                      <p className="mt-0.5 text-sm leading-relaxed font-medium">
                        {ex.native}
                      </p>
                    </div>
                  </div>

                  <p
                    className="mt-3 text-xs leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {lang === "en" ? ex.tipEn : ex.tipJa}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Method Strip */}
        <section
          className="border-y py-12 sm:py-16"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface)",
          }}
        >
          <div className="landing-reveal mx-auto max-w-5xl px-4 sm:px-6">
            <h2 className="font-jp-serif text-xl font-bold tracking-wide sm:text-2xl">
              {c.stepsHeading}
            </h2>

            <div className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-8">
              {c.steps.map((step) => (
                <div key={step.num} className="space-y-2">
                  <span
                    className="font-jp-serif inline-flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-bold"
                    style={{
                      borderColor: "var(--brand)",
                      color: "var(--brand)",
                      backgroundColor: "var(--brand-soft)",
                    }}
                  >
                    {step.num}
                  </span>
                  <h3 className="text-base font-bold">{step.title}</h3>
                  <p
                    className="text-sm leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4 Studio Pillars */}
        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="landing-reveal">
            <h2 className="font-jp-serif text-xl font-bold tracking-wide sm:text-2xl">
              {c.pillarsHeading}
            </h2>

            <div className="mt-8 grid gap-5 sm:grid-cols-2">
              {c.pillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <article
                    key={pillar.title}
                    className="washi-card washi-card-interactive overflow-hidden rounded-2xl"
                  >
                    <div className="relative aspect-[16/9] w-full overflow-hidden">
                      <img
                        src={pillar.image}
                        alt={pillar.title}
                        width={640}
                        height={360}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                      <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {pillar.jp}
                      </span>
                    </div>
                    <div className="p-5">
                      <h3 className="font-jp-serif text-lg font-bold">
                        {pillar.title}
                      </h3>
                      <p
                        className="mt-1.5 text-sm leading-relaxed"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {pillar.desc}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Minimal CTA */}
        <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="landing-reveal washi-card relative overflow-hidden rounded-2xl px-6 py-10 sm:px-10 sm:py-12">
            {/* Subtle Rising Sun & Torii Motif */}
            <svg
              viewBox="0 0 320 140"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="pointer-events-none absolute -right-8 bottom-0 h-full w-56 opacity-20 sm:-right-4 sm:w-80 sm:opacity-75"
              aria-hidden="true"
            >
              <circle cx="220" cy="64" r="48" fill="var(--sun)" opacity="0.16" />
              <circle cx="220" cy="64" r="30" fill="var(--sun)" opacity="0.28" />
              <g transform="translate(226, 54)">
                <path
                  d="M0 4C12 8.5 48 8.5 60 4L58 10C47 13 13 13 2 10L0 4Z"
                  fill="var(--brand)"
                  opacity="0.9"
                />
                <rect
                  x="6"
                  y="16"
                  width="48"
                  height="4.5"
                  rx="1.5"
                  fill="var(--brand)"
                  opacity="0.9"
                />
                <rect
                  x="27"
                  y="10"
                  width="6"
                  height="7"
                  fill="var(--brand)"
                  opacity="0.9"
                />
                <path
                  d="M13 11H18.5L16.5 84H11L13 11Z"
                  fill="var(--brand)"
                  opacity="0.9"
                />
                <path
                  d="M41.5 11H47L49 84H43.5L41.5 11Z"
                  fill="var(--brand)"
                  opacity="0.9"
                />
              </g>
            </svg>

            <div className="relative z-10 max-w-lg">
              <h2 className="font-jp-serif text-2xl font-bold tracking-tight sm:text-3xl">
                {c.finalTitle}
              </h2>
              <p
                className="mt-2.5 text-sm leading-relaxed sm:text-base"
                style={{ color: "var(--text-muted)" }}
              >
                {c.finalSub}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={isSignedIn ? "/" : "/login"}
                  className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold shadow-sm transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--brand)",
                    color: "var(--brand-text)",
                  }}
                >
                  {isSignedIn ? c.ctaStudio : c.finalCta}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/blog"
                  className="inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-medium transition-colors hover:border-[var(--brand)]"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                    color: "var(--text)",
                  }}
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  {c.ctaSecondary}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer
        className="border-t py-6"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--surface)",
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 text-xs sm:px-6">
          <div className="flex items-center gap-2">
            <ToriiSunLogo className="h-5 w-5" />
            <span className="font-jp-serif font-bold">言の葉</span>
            <span style={{ color: "var(--text-muted)" }}>· {c.footerNote}</span>
          </div>

          <div
            className="flex items-center gap-4"
            style={{ color: "var(--text-muted)" }}
          >
            <Link href="/blog" className="hover:text-[var(--brand)]">
              {c.navBlog}
            </Link>
            <Link href="/login" className="hover:text-[var(--brand)]">
              {c.navSignIn}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
