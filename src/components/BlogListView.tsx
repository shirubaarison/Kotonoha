"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, Clock } from "lucide-react";
import { BLOG_CATEGORIES, type BlogArticle } from "@/lib/blog-types";
import { ShrineHeroBanner } from "./JapaneseMotifs";
import { RubyText } from "./RubyText";
import { useUser } from "./UserProvider";

export function BlogListView({ articles }: { articles: BlogArticle[] }) {
  const { showFurigana, updatePreferences } = useUser();
  const [category, setCategory] = useState<string>("すべて");

  const filtered =
    category === "すべて"
      ? articles
      : articles.filter((a) => a.category === category);

  return (
    <div className="space-y-5">
      <ShrineHeroBanner
        jpTitle="読み物 — 日本の暮らしと文化ノート"
        enSubtitle="日本で暮らすときに知っておきたいマナー、生活の知恵、そのまま使える自然なフレーズを日本語でまとめました。気になる表現はドラッグ選択してメモに残せます。"
      />

      {/* Category Filter + Furigana Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {["すべて", ...BLOG_CATEGORIES].map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className="rounded-full border px-3.5 py-1 text-xs font-semibold transition-colors"
                style={{
                  borderColor: active ? "var(--brand)" : "var(--border)",
                  backgroundColor: active ? "var(--brand)" : "var(--surface)",
                  color: active ? "var(--brand-text)" : "var(--text-muted)",
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <label
          className="flex cursor-pointer items-center gap-1.5 text-xs font-medium"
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

      {/* Articles Grid */}
      {filtered.length === 0 ? (
        <div
          className="washi-card rounded-2xl p-8 text-center text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          このカテゴリーの記事はまだありません。
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((article) => (
            <Link
              key={article.slug}
              href={`/blog/${article.slug}`}
              className="washi-card washi-card-interactive group flex flex-col justify-between overflow-hidden rounded-2xl"
            >
              <div>
                <div
                  className="aspect-[16/9] w-full overflow-hidden border-b"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <img
                    src={article.coverImage}
                    alt={article.coverImageAlt}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <div
                    className="flex items-center justify-between gap-2 text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="font-semibold" style={{ color: "var(--brand)" }}>
                      {article.category}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      約{article.readingMinutes}分
                    </span>
                  </div>
                  <h2 className="font-jp-serif mt-2 text-base font-bold leading-snug group-hover:underline">
                    <RubyText
                      text={article.title}
                      furigana={article.titleFurigana}
                      showFurigana={showFurigana}
                    />
                  </h2>
                  <p
                    className="mt-2 line-clamp-3 text-xs leading-relaxed"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {article.summary}
                  </p>
                </div>
              </div>

              <div
                className="flex items-center justify-between border-t px-4 py-2.5 text-xs"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--text-muted)",
                }}
              >
                <span>{article.publishedAt}</span>
                <span
                  className="inline-flex items-center gap-1 font-semibold"
                  style={{ color: "var(--brand)" }}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  記事を読む
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
