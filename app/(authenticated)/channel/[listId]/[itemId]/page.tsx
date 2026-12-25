import { notFound, redirect } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { listTitle } from "@/components/blocks/RssItemsList";
import { getUserId } from "@/lib/auth";
import { getItem } from "@/lib/items";

export default async function Page({
  params,
}: {
  params: Promise<{ listId: string; itemId: string }>;
}) {
  // Layouts do not run again when a link is followed, so each page checks.
  if (!(await getUserId())) {
    redirect("/login");
  }
  const { listId, itemId } = await params;
  const title = await listTitle(listId);

  // The list pane already says "Feed not found".
  if (title === undefined) {
    return null;
  }

  const item = await getItem(Number(itemId));

  // Saved articles of feeds the user no longer follows are only in "Saved".
  if (!item || (listId !== "saved" && item.channel_id === null)) {
    notFound();
  }

  return <Article item={item} list={listId} listName={title} />;
}
