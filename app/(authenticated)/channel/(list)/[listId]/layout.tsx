import { redirect } from "next/navigation";
import { ListPane } from "@/components/blocks/ListPane";
import { ListSheet } from "@/components/blocks/ListSheet";
import { getListLayout } from "@/data/services/pages/listLayout.service";

type Params = { params: Promise<{ listId: string }> };

export default async function ListLayout({
  children,
  params,
}: Params & { children: React.ReactNode }) {
  const { listId } = await params;
  const { data, error } = await getListLayout(listId);

  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "no-feeds":
      redirect("/channel"); // it says how to start
  }

  return (
    <ListSheet list={<ListPane listId={listId} data={data} />}>{children}</ListSheet>
  );
}
