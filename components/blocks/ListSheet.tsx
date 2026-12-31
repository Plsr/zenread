import type { ReactNode } from "react";

// The list and the article are the two pages of a sheet, with a line between them.
export const ListSheet = ({
  list,
  children,
}: {
  list: ReactNode;
  children: ReactNode; // the article
}) => (
  <div className="sheet-flat flex min-h-0 flex-1 rounded-t-lg max-lg:border-x-0 max-lg:border-b-0 lg:my-3 lg:mr-3 lg:rounded-md flex-col overflow-hidden lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
    <section
      // SaveButton moves focus here once an article is gone.
      id="list"
      tabIndex={-1}
      aria-label="Articles"
      className="-outline-offset-2 flex min-h-0 min-w-0 flex-1 flex-col lg:border-r max-lg:group-has-[[data-article]]/reader:hidden"
    >
      {list}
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

// Next to a list without an open article
export const NoArticle = () => (
  <div className="flex h-full items-center justify-center p-6 font-serif text-muted-foreground">
    Select an article
  </div>
);
