import { notFound, redirect } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getArticlePage } from "@/data/services/pages/articlePage.service";

export default async function Page({
  params,
}: {
  params: Promise<{ listId: string; itemId: string }>;
}) {
  const { listId, itemId } = await params;
  const { data, error } = await getArticlePage(listId, Number(itemId));

  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "list-not-found":
      return null; // the list pane already says so
    case "article-not-found":
      notFound();
  }

  return <Article article={data.article} list={listId} listName={data.listName} />;
}
