import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { Article } from "@/components/blocks/Article";
import { getArticlePage } from "@/data/services/pages/articlePage.service";

type Props = { params: Promise<{ listId: string; itemId: string }> };

// Once for the title and the page.
const load = cache((listId: string, itemId: string) =>
  getArticlePage(listId, Number(itemId))
);

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { listId, itemId } = await params;
  const { data } = await load(listId, itemId);
  return data ? { title: data.article.title } : {};
};

export default async function Page({ params }: Props) {
  const { listId, itemId } = await params;
  const { data, error } = await load(listId, itemId);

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
