import type { Metadata } from "next";
import { NoArticle } from "@/components/blocks/ListSheet";
import { getListName } from "@/server/articles";
import { requireUser } from "@/server/auth";

type Props = { params: Promise<{ listId: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { id } = await requireUser();
  const title = await getListName(id, (await params).listId);
  return title ? { title } : {};
};

export default async function ListPage() {
  await requireUser();
  return <NoArticle />;
}
