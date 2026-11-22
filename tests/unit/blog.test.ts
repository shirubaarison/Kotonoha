import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getAllArticles } from "@/lib/blog";
import { hasFuriganaMarkup } from "@/lib/furigana";

describe("Japanese culture blog articles", () => {
  const articles = getAllArticles();

  it("loads at least 3 valid articles with unique slugs and verified cover images", () => {
    expect(articles.length).toBeGreaterThanOrEqual(3);
    const slugs = articles.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    for (const article of articles) {
      const imgPath = path.join(
        process.cwd(),
        "public",
        article.coverImage.replace(/^\//, "")
      );
      expect(fs.existsSync(imgPath), `Missing cover: ${imgPath}`).toBe(true);
      expect(article.sources.length).toBeGreaterThanOrEqual(1);
      expect(article.usefulPhrases.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("never leaks raw {漢字|かんじ} markup into plain text fields", () => {
    for (const article of articles) {
      expect(hasFuriganaMarkup(article.title)).toBe(false);
      for (const sec of article.sections) {
        expect(hasFuriganaMarkup(sec.heading)).toBe(false);
        for (const p of sec.paragraphs) {
          expect(hasFuriganaMarkup(p.text)).toBe(false);
        }
      }
      for (const phrase of article.usefulPhrases) {
        expect(hasFuriganaMarkup(phrase.phrase)).toBe(false);
      }
    }
  });
});
