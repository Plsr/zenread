import { redirect } from "next/navigation";
import { getOpmlExportRoute } from "@/data/services/pages/opmlExportRoute.service";

export const GET = async () => {
  const { data: file, error } = await getOpmlExportRoute();

  if (error) {
    redirect("/login");
  }

  return new Response(file, {
    headers: {
      "content-type": "text/x-opml; charset=utf-8",
      "content-disposition": 'attachment; filename="zenread.opml"',
      "cache-control": "private, no-store",
    },
  });
};
