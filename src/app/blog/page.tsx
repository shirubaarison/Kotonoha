import { getAllArticles } from "@/lib/blog";
import { BlogListView } from "@/components/BlogListView";

export default function BlogPage() {
  const articles = getAllArticles();
  return <BlogListView articles={articles} />;
}
