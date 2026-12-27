import { notFound, redirect } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getSavedArticlePage } from "@/data/services/pages/savedArticlePage.service";

export default async function Page({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { data: article, error } = await getSavedArticlePage(Number((await params).itemId));

  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "article-not-found":
      notFound();
  }

  return <Article article={article} list="saved" />;
}
