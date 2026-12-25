import { redirect } from "next/navigation";
import { feedName } from "@/components/blocks/feed";
import { getUserId } from "@/lib/auth";
import { getChannels, getFolders } from "@/lib/database";
import { toOpml } from "@/lib/opml";

export const GET = async () => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const [channels, folders] = await Promise.all([getChannels(), getFolders()]);
  const file = toOpml(
    [...folders, { id: null, name: undefined }].flatMap((folder) =>
      channels
        .filter((channel) => channel.folder_id === folder.id)
        .map((channel) => ({
          name: feedName(channel),
          url: channel.url,
          folder: folder.name,
        }))
    )
  );
  return new Response(file, {
    headers: {
      "content-type": "text/x-opml; charset=utf-8",
      "content-disposition": 'attachment; filename="zenread.opml"',
      "cache-control": "private, no-store",
    },
  });
};
