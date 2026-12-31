import { exportOpml } from "@/server/channels";

export const GET = async () => {
  return new Response(await exportOpml(), {
    headers: {
      "content-type": "text/x-opml; charset=utf-8",
      "content-disposition": 'attachment; filename="zenread.opml"',
      "cache-control": "private, no-store",
    },
  });
};
