import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ListPane } from "@/components/blocks/ListPane";
import { ListSheet } from "@/components/blocks/ListSheet";
import { getList } from "@/server/articles";
import { requireUser } from "@/server/auth";
import { getChannels } from "@/server/channels";

type Props = { params: Promise<{ listId: string }>; children: ReactNode };

export default async function ListLayout({ params, children }: Props) {
  const { listId } = await params;
  const { id } = await requireUser();
  // That page says how to start.
  if (listId !== "saved" && (await getChannels(id)).length === 0) redirect("/channel");

  return (
    // A promise, so that the page need not wait for the articles.
    <ListSheet list={<ListPane listId={listId} view={getList(id, listId)} />}>{children}</ListSheet>
  );
}
