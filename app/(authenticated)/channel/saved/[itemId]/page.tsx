import { notFound } from "next/navigation";
import { Article } from "@/components/blocks/Article";
import { getItem } from "@/lib/items";

export default async function Page({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const item = await getItem(Number((await params).itemId));

  if (!item) {
    notFound();
  }

  return <Article item={item} list="saved" />;
}
