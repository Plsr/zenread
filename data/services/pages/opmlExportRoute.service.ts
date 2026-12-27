import { getChannels, getFolders } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { feedName } from "@/lib/feeds/display";
import { toOpml } from "@/lib/feeds/opml";
import type { Result } from "@/lib/types";

// Returns the content of the file.
export const getOpmlExportRoute = async (): Promise<
  Result<string, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const [channels, folders] = await Promise.all([
    getChannels(userId),
    getFolders(userId),
  ]);
  return {
    data: toOpml(
      [...folders, { id: null, name: undefined }].flatMap((folder) =>
        channels
          .filter((channel) => channel.folder_id === folder.id)
          .map((channel) => ({
            name: feedName(channel),
            url: channel.url,
            folder: folder.name,
          }))
      )
    ),
  };
};
