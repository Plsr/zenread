import { notFound } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getSavedArticlePage } from "@/data/services/app/(authenticated)/channel/saved/[itemId]/page.service";

export default async function Page({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const item = await getSavedArticlePage(Number((await params).itemId));

  if (!item) {
    notFound();
  }

  return <Article item={item} list="saved" />;
}
