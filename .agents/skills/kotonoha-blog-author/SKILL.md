---
name: kotonoha-blog-author
description: Author and publish 100% Japanese articles about life in Japan, culture, practical tips, unspoken rules, and useful phrases for the Kotonoha blog (`content/blog/*.json`), complete with `{漢字|かんじ}` furigana annotations and verified source citations.
---

# Kotonoha Blog Authoring Skill (`言の葉編集部`)

Use this skill whenever the user asks to write, draft, or publish a new blog article for Kotonoha (`/blog`).

## Authoring Rules

1. **100% Japanese Only**:
   - Every user-visible field (`title`, `subtitle`, `summary`, `sections`, `tips`, `usefulPhrases`, `sources.title`, `sources.organization`, `sources.note`) MUST be written entirely in natural, readable Japanese (丁寧語 / です・ます調).
   - Never include English explanations or translations in the article body.
2. **Practical, Grounded Content for Living in Japan**:
   - Focus on concrete things learners and residents actually need when living in or visiting Japan: daily-life systems (郵便、病院、引っ越し、ゴミ、役所), transit & etiquette, food & social nuances, workplace communication, and seasonal culture.
   - Always include 2–4 immediately usable spoken/written Japanese expressions in `usefulPhrases` with a short Japanese `context` note explaining *when* and *how* to use each phrase.
3. **Inline Furigana (`{漢字|かんじ}`)**:
   - Provide clean plain Japanese in `text` / `title` / `heading` / `phrase` (NEVER put `{...|...}` inside plain fields).
   - Provide matching inline `{漢字|かんじ}` annotations in `furigana` / `titleFurigana` / `headingFurigana`. Leave kana and punctuation unwrapped (e.g. `{日本|にほん}の{電車|でんしゃ}マナー`).
4. **Verified Citations Required**:
   - Every article MUST include at least 1–2 real, authoritative sources in `sources` (e.g., 環境省、消費者庁、総務省、農林水産省、法務省、出入国在留管理庁、JR東日本、日本郵便、NHK、自治体公式サイトなど).
   - Use `search_web` when verifying current rules, fees, or official URLs so citations are accurate and never fabricated.
5. **Cover Image**:
   - Reuse a fitting existing illustration from `public/scenarios/*.jpg` (check `ls public/scenarios`) OR generate a new matching 16:9 Japanese transit-poster illustration saved to `public/scenarios/<name>.jpg`.

## File Location & Schema

Save each new article to `content/blog/<kebab-case-slug>.json` matching `BlogArticleSchema` in `src/lib/blog.ts`:

```json
{
  "slug": "your-article-slug",
  "title": "記事のタイトル",
  "titleFurigana": "{記事|きじ}のタイトル",
  "subtitle": "導入のリード文（1〜2文）",
  "category": "暮らし",
  "publishedAt": "2026-11-21",
  "readingMinutes": 4,
  "coverImage": "/scenarios/konbini-street.jpg",
  "coverImageAlt": "カバー画像の日本語説明",
  "author": "言の葉編集部",
  "summary": "一覧ページに表示される要約（2文程度）",
  "sections": [
    {
      "heading": "見出し",
      "headingFurigana": "{見出|みだ}し",
      "paragraphs": [
        {
          "text": "本文の段落。",
          "furigana": "{本文|ほんぶん}の{段落|だんらく}。"
        }
      ],
      "tips": ["実用的なコツを箇条書きで1〜2個"]
    }
  ],
  "usefulPhrases": [
    {
      "phrase": "そのまま使える自然なフレーズ",
      "furigana": "そのまま{使|つか}える{自然|しぜん}なフレーズ",
      "context": "どんな場面で使うかの短い説明"
    }
  ],
  "sources": [
    {
      "title": "参考ページ・資料の正式タイトル",
      "organization": "発行元・省庁・企業名",
      "url": "https://example.go.jp/",
      "note": "この出典で確認できる内容の補足"
    }
  ]
}
```

Valid `category` values: `"暮らし"`, `"交通"`, `"食・マナー"`, `"仕事・敬語"`, `"文化"`.

## Publishing Checklist

After creating `content/blog/<slug>.json`:
1. Run `pnpm test:unit` (which validates all `content/blog/*.json` files against `BlogArticleSchema` and checks cover images exist on disk).
2. Run `pnpm build` to verify `/blog` and `/blog/<slug>` render cleanly.
