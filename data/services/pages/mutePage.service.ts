import { getChannels } from "@/data/context/channels";
import { getMutes } from "@/data/context/mutes";
import { getUserId } from "@/data/context/session";
import { feedName } from "@/lib/feeds/display";
import type { Result } from "@/lib/types";

export const getMutePage = async (): Promise<
  Result<
    {
      feeds: { id: number; name: string }[];
      // Without a feed name, the word is muted in all feeds.
      mutes: { id: number; word: string; feedName: string | null }[];
    },
    "unauthenticated"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const [channels, mutes] = await Promise.all([getChannels(userId), getMutes(userId)]);
  const names = new Map(channels.map((channel) => [channel.id, feedName(channel)]));

  return {
    data: {
      feeds: Array.from(names, ([id, name]) => ({ id, name })),
      mutes: mutes.map(({ id, word, channel_id }) => ({
        id,
        word,
        feedName: channel_id === null ? null : (names.get(channel_id) ?? null),
      })),
    },
  };
};
