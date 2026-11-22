import fs from "node:fs";
import path from "node:path";
import { BlogArticleSchema, type BlogArticle } from "./blog-types";

export { BLOG_CATEGORIES, BlogArticleSchema, type BlogArticle } from "./blog-types";

const BLOG_DIR = path.join(process.cwd(), "content", "blog");

export function getAllArticles(): BlogArticle[] {
  if (!fs.existsSync(BLOG_DIR)) return [];
  const files = fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const articles: BlogArticle[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(BLOG_DIR, file), "utf-8");
    const parsed = BlogArticleSchema.parse(JSON.parse(raw));
    articles.push(parsed);
  }

  return articles.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getArticleBySlug(slug: string): BlogArticle | null {
  const articles = getAllArticles();
  return articles.find((a) => a.slug === slug) ?? null;
}
