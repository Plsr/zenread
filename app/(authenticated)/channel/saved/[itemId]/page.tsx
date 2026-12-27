import { notFound } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getSavedArticlePage } from "@/data/services/pages/savedArticlePage.service";

export default async function Page({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const article = await getSavedArticlePage(Number((await params).itemId));

  if (!article) {
    notFound();
  }

  return <Article article={article} list="saved" />;
}
