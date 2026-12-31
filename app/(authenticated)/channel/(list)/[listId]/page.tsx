import type { Metadata } from "next";
import { NoArticle } from "@/components/blocks/ListSheet";
import { getListName } from "@/server/articles";
import { requireSignIn } from "@/server/auth";

type Props = { params: Promise<{ listId: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const title = await getListName((await params).listId);
  return title ? { title } : {};
};

export default async function ListPage() {
  await requireSignIn();
  return <NoArticle />;
}
