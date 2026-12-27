import { notFound, redirect } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getArticlePage } from "@/data/services/pages/articlePage.service";

export default async function Page({
  params,
}: {
  params: Promise<{ channelId: string; itemId: string }>;
}) {
  const { channelId, itemId } = await params;
  const id = parseInt(channelId);

  const { data: article, error } = await getArticlePage(id, Number(itemId));

  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "channel-not-found":
      return null; // the list pane already says so
    case "article-not-found":
      notFound();
  }

  return <Article article={article} list={id} />;
}
