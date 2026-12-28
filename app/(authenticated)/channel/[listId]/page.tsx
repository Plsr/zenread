import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getListPage } from "@/data/services/pages/listPage.service";

type Props = { params: Promise<{ listId: string }> };

// Once for the title and the page.
const load = cache((listId: string) => getListPage(listId));

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { data } = await load((await params).listId);
  return data ? { title: data.listName } : {};
};

const Page = async ({ params }: Props) => {
  const { error } = await load((await params).listId);
  if (error === "unauthenticated") {
    redirect("/login");
  }

  return (
    <div className="flex h-full items-center justify-center p-6 font-serif text-muted-foreground">
      Select an article
    </div>
  );
};

export default Page;
