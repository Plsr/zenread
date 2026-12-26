import { notFound } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getChannels } from "@/lib/database";
import { getItem } from "@/lib/items";

export default async function Page({
  params,
}: {
  params: Promise<{ channelId: string; itemId: string }>;
}) {
  const { channelId, itemId } = await params;
  const id = parseInt(channelId);

  // The list pane already says "Feed not found".
  if (!(await getChannels()).some((channel) => channel.id === id)) {
    return null;
  }

  const item = await getItem(Number(itemId));

  if (item?.channel_id !== id) {
    notFound();
  }

  return <Article item={item} list={id} />;
}
