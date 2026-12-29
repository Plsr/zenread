import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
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
    // The list and the article are the two pages of a sheet, with a line between them.
    <div className="sheet-flat flex min-h-0 flex-1 rounded-t-lg max-lg:border-x-0 max-lg:border-b-0 lg:my-3 lg:mr-3 lg:rounded-md flex-col overflow-hidden lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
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
            <p data-entry role="status" className="py-4 pr-4 pl-7 text-sm text-muted-foreground">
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
    </div>
  );
}
