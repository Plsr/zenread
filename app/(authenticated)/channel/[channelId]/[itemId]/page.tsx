import { notFound } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getArticlePage } from "@/data/services/app/(authenticated)/channel/[channelId]/[itemId]/page.service";

export default async function Page({
  params,
}: {
  params: Promise<{ channelId: string; itemId: string }>;
}) {
  const { channelId, itemId } = await params;
  const id = parseInt(channelId);

  const page = await getArticlePage(id, Number(itemId));

  // The list pane already says "Feed not found".
  if (!page) {
    return null;
  }

  if (!page.article) {
    notFound();
  }

  return <Article item={page.article} list={id} />;
}
