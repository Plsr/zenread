import { requireUser } from "@/server/auth";
import { exportOpml } from "@/server/channels";

export const GET = async () => {
  const { id } = await requireUser();
  return new Response(await exportOpml(id), {
    headers: {
      "content-type": "text/x-opml; charset=utf-8",
      "content-disposition": 'attachment; filename="zenread.opml"',
      "cache-control": "private, no-store",
    },
  });
};
