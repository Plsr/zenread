import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
import { getListLayout } from "@/data/services/pages/listLayout.service";

type Params = { params: Promise<{ listId: string }> };

export const generateMetadata = async ({ params }: Params): Promise<Metadata> =>
  (await params).listId === "saved" ? { title: "Saved" } : {};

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
    <>
      <section
        // SaveButton moves focus here once an article is gone.
        id="list"
        tabIndex={-1}
        aria-label="Articles"
        className="-outline-offset-2 flex min-h-0 min-w-0 flex-1 flex-col lg:border-r max-lg:group-has-[[data-article]]/reader:hidden"
      >
        <Suspense
          key={listId}
          fallback={
            <p role="status" className="p-4 text-sm text-muted-foreground">
              Loading articles…
            </p>
          }
        >
          {"saved" in data ? (
            <SavedItemsList articles={data.saved} />
          ) : (
            <RssItemsList listId={listId} list={data.list} />
          )}
        </Suspense>
      </section>
      <main
        // Shortcuts moves focus here on small screens.
        tabIndex={-1}
        className="outline-hidden min-h-0 min-w-0 flex-1 max-lg:not-has-[[data-article]]:hidden"
      >
        {children}
      </main>
    </>
  );
}
