import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
import { getUserId } from "@/lib/auth";
import { getChannels } from "@/lib/database";

type Params = { params: Promise<{ listId: string }> };

export const generateMetadata = async ({ params }: Params): Promise<Metadata> =>
  (await params).listId === "saved" ? { title: "Saved" } : {};

export default async function ListLayout({
  children,
  params,
}: Params & { children: React.ReactNode }) {
  const { listId } = await params;
  if (!(await getUserId())) {
    redirect("/login");
  }
  // That page says how to start.
  if (listId !== "saved" && (await getChannels()).length === 0) {
    redirect("/channel");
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
          {listId === "saved" ? <SavedItemsList /> : <RssItemsList listKey={listId} />}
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
