import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Article } from "@/components/blocks/Article";
import { isId } from "@/lib/highlightInput";
import { getArticle, getListName } from "@/server/articles";
import { requireUser } from "@/server/auth";
import { listItemHighlights } from "@/server/highlights";

type Props = { params: Promise<{ listId: string; itemId: string }> };

// Once for the title and the page.
const load = cache(async (listId: string, address: string) => {
  const { id } = await requireUser();
  const itemId = Number(address);
  if (!isId(itemId)) notFound();
  return Promise.all([
    getListName(id, listId),
    getArticle(id, listId, itemId),
    listItemHighlights(id, itemId),
  ]);
});

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { listId, itemId } = await params;
  const [, article] = await load(listId, itemId);
  return article ? { title: article.title } : {};
};

export default async function ArticlePage({ params }: Props) {
  const { listId, itemId } = await params;
  const [listName, article, highlights] = await load(listId, itemId);
  if (listName === undefined) return null; // the list pane already says so
  if (!article) notFound();

  return <Article article={article} highlights={highlights} listName={listName} />;
}
