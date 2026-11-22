import { notFound } from "next/navigation";
import { getAllArticles, getArticleBySlug } from "@/lib/blog";
import { BlogArticleView } from "@/components/BlogArticleView";

export function generateStaticParams() {
  return getAllArticles().map((a) => ({ slug: a.slug }));
}

export default async function BlogDetailPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const article = getArticleBySlug(slug);
  if (!article) {
    notFound();
  }
  return <BlogArticleView article={article} />;
}
