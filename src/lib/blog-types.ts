import { z } from "zod";

export const BLOG_CATEGORIES = [
  "暮らし",
  "交通",
  "食・マナー",
  "仕事・敬語",
  "文化",
] as const;

export const BlogArticleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  titleFurigana: z.string().optional().default(""),
  subtitle: z.string().min(1),
  category: z.enum(BLOG_CATEGORIES),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingMinutes: z.number().int().min(1).max(30),
  coverImage: z.string().min(1),
  coverImageAlt: z.string().min(1),
  author: z.string().min(1).default("言の葉編集部"),
  summary: z.string().min(1),
  sections: z
    .array(
      z.object({
        heading: z.string().min(1),
        headingFurigana: z.string().optional().default(""),
        paragraphs: z
          .array(
            z.object({
              text: z.string().min(1),
              furigana: z.string().optional().default(""),
            })
          )
          .min(1),
        tips: z.array(z.string()).optional().default([]),
      })
    )
    .min(1),
  usefulPhrases: z
    .array(
      z.object({
        phrase: z.string().min(1),
        furigana: z.string().optional().default(""),
        context: z.string().min(1),
      })
    )
    .default([]),
  sources: z
    .array(
      z.object({
        title: z.string().min(1),
        organization: z.string().min(1),
        url: z.string().url(),
        note: z.string().optional().default(""),
      })
    )
    .min(1),
});

export type BlogArticle = z.infer<typeof BlogArticleSchema>;
