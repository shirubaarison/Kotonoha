"use client";

import Link from "next/link";
import { ArrowLeft, Clock, ExternalLink } from "lucide-react";
import type { BlogArticle } from "@/lib/blog-types";
import { RubyText } from "./RubyText";
import { SpeakButton } from "./SpeakButton";
import { useUser } from "./UserProvider";

export function BlogArticleView({ article }: { article: BlogArticle }) {
  const { showFurigana, updatePreferences } = useUser();

  return (
    <article className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          記事一覧へ戻る
        </Link>

        <label
          className="flex cursor-pointer items-center gap-1.5 font-medium"
          style={{ color: "var(--text-muted)" }}
        >
          <input
            type="checkbox"
            checked={showFurigana}
            onChange={(e) => updatePreferences({ showFurigana: e.target.checked })}
          />
          <span>ふりがな</span>
        </label>
      </div>

      {/* Article Header */}
      <header className="washi-card overflow-hidden rounded-2xl">
        <div
          className="aspect-[16/9] max-h-72 w-full overflow-hidden border-b"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--surface-muted)",
          }}
        >
          <img
            src={article.coverImage}
            alt={article.coverImageAlt}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="p-5 sm:p-6">
          <div
            className="flex flex-wrap items-center gap-3 text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            <span className="font-semibold" style={{ color: "var(--brand)" }}>
              {article.category}
            </span>
            <span>·</span>
            <span>{article.publishedAt}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              読了目安 約{article.readingMinutes}分
            </span>
            <span>·</span>
            <span>{article.author}</span>
          </div>

          <h1 className="font-jp-serif mt-3 text-xl font-bold leading-relaxed sm:text-2xl">
            <RubyText
              text={article.title}
              furigana={article.titleFurigana}
              showFurigana={showFurigana}
            />
          </h1>
          <p
            className="mt-2.5 text-sm leading-relaxed"
            style={{ color: "var(--text-muted)" }}
          >
            {article.subtitle}
          </p>
        </div>
      </header>

      {/* Body Sections */}
      <div className="washi-card space-y-7 rounded-2xl p-5 sm:p-7">
        {article.sections.map((sec, idx) => (
          <section key={idx} className="space-y-3.5">
            <h2
              className="font-jp-serif border-l-3 pl-3 text-lg font-bold leading-snug"
              style={{ borderColor: "var(--brand)" }}
            >
              <RubyText
                text={sec.heading}
                furigana={sec.headingFurigana}
                showFurigana={showFurigana}
              />
            </h2>

            {sec.paragraphs.map((p, pIdx) => (
              <p
                key={pIdx}
                className="text-[15px] leading-[2] tracking-wide"
              >
                <RubyText
                  text={p.text}
                  furigana={p.furigana}
                  showFurigana={showFurigana}
                />
              </p>
            ))}

            {sec.tips && sec.tips.length > 0 && (
              <div
                className="rounded-xl border p-4 text-sm"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  borderColor: "var(--border)",
                }}
              >
                <div
                  className="mb-1.5 text-xs font-bold"
                  style={{ color: "var(--brand)" }}
                >
                  知っておくと役立つコツ
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed sm:text-sm">
                  {sec.tips.map((tip, tIdx) => (
                    <li key={tIdx}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Useful Phrases */}
      {article.usefulPhrases.length > 0 && (
        <section className="washi-card rounded-2xl p-5 sm:p-6">
          <h2 className="font-jp-serif mb-3 text-base font-bold">
            そのまま使える日本語フレーズ
          </h2>
          <div className="space-y-3">
            {article.usefulPhrases.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border p-3.5"
                style={{
                  backgroundColor: "var(--surface-muted)",
                  borderColor: "var(--border)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-jp-serif text-base font-bold leading-relaxed">
                    「
                    <RubyText
                      text={item.phrase}
                      furigana={item.furigana}
                      showFurigana={showFurigana}
                    />
                    」
                  </p>
                  <SpeakButton text={item.phrase} />
                </div>
                <p
                  className="mt-1 text-xs leading-relaxed"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.context}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Citations / Sources */}
      <section className="washi-card rounded-2xl p-5 sm:p-6">
        <h2
          className="mb-3 text-xs font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          参考・出典
        </h2>
        <ul className="space-y-2.5 text-xs">
          {article.sources.map((src, idx) => (
            <li key={idx} className="leading-relaxed">
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                style={{ color: "var(--indigo)" }}
              >
                <span>
                  {src.organization}「{src.title}」
                </span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
              {src.note && (
                <p className="mt-0.5" style={{ color: "var(--text-muted)" }}>
                  {src.note}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
