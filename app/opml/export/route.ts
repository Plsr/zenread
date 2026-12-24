import { redirect } from "next/navigation";
import { feedName } from "@/components/blocks/feed";
import { getUserId } from "@/lib/auth";
import { getChannels } from "@/lib/database";
import { toOpml } from "@/lib/opml";

export const GET = async () => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const channels = await getChannels();
  const file = toOpml(
    channels.map((channel) => ({ name: feedName(channel), url: channel.url }))
  );
  return new Response(file, {
    headers: {
      "content-type": "text/x-opml; charset=utf-8",
      "content-disposition": 'attachment; filename="zenread.opml"',
      "cache-control": "private, no-store",
    },
  });
};
