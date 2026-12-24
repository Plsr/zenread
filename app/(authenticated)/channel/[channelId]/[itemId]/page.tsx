import { ItemContent } from "@/components/blocks/ItemContent";
import { getChannels } from "@/lib/database";
import { normalizedRssFeed } from "@/lib/util/normalizeRssFeed";
import { format } from "date-fns";
import { XMLParser } from "fast-xml-parser";
import { decode } from "he";
import { notFound } from "next/navigation";

const getFeedItems = async (feedLink: string) => {
  const res = await fetch(feedLink);
  console.log("Fetching again");

  if (res.status !== 200) {
    return null;
  }

  const data = await res.text();
  const parser = new XMLParser({});
  const jsonData = parser.parse(data);

  const normalizedFeed = normalizedRssFeed(jsonData);

  return normalizedFeed ? normalizedFeed.items : [];
};

export default async function Page({
  params,
}: {
  params: Promise<{ channelId: string; itemId: string }>;
}) {
  const { channelId, itemId } = await params;
  const channels = await getChannels();
  const channel = channels.find(
    (channel) => channel.id === parseInt(channelId)
  );

  if (!channel) {
    console.error("Channel not found");
    return notFound();
  }

  const items = await getFeedItems(channel?.url);

  if (!items) {
    return null;
  }

  const item = items[parseInt(itemId)];

  return (
    <div className="flex flex-col h-full overflow-auto">
      <div className="flex-1 overflow-auto p-4">
        <div className="mb-4">
          <h2 className="text-lg font-semibold mb-1">
            {decode(item.title)}
          </h2>
          {!!item.pubDate && (
            <time className="block text-sm text-gray-500 dark:text-gray-400">
              {format(new Date(item.pubDate!), "dd.MM.yyyy")}
            </time>
          )}
        </div>
        <ItemContent content={item.content} />
      </div>
    </div>
  );
}
