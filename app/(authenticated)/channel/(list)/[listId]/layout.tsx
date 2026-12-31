import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ListPane } from "@/components/blocks/ListPane";
import { ListSheet } from "@/components/blocks/ListSheet";
import { getList } from "@/server/articles";
import { getMyChannels } from "@/server/channels";

type Props = { params: Promise<{ listId: string }>; children: ReactNode };

export default async function ListLayout({ params, children }: Props) {
  const { listId } = await params;
  // That page says how to start.
  if (listId !== "saved" && (await getMyChannels()).length === 0) redirect("/channel");

  return (
    // A promise, so that the page need not wait for the articles.
    <ListSheet list={<ListPane listId={listId} view={getList(listId)} />}>{children}</ListSheet>
  );
}
