import { Suspense } from "react";
import type { SidebarChannel } from "@/lib/types";
import { ChannelsList } from "./ChannelsList";

// Below lg only one of list and article shows: an element marked
// data-article in the children hides the list.
export const ReaderShell = ({
  sidebar,
  current,
  list,
  children,
}: {
  sidebar: SidebarChannel[];
  current: number | "saved"; // the channel id
  list: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="group/reader flex h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[15rem_22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
    <ChannelsList channels={sidebar} current={current} />
    <section
      // SaveButton moves focus here once an article is gone.
      id="list"
      tabIndex={-1}
      aria-label="Articles"
      className="-outline-offset-2 flex min-h-0 min-w-0 flex-1 flex-col lg:border-r max-lg:group-has-[[data-article]]/reader:hidden"
    >
      <Suspense
        key={current}
        fallback={
          <p role="status" className="p-4 text-sm text-muted-foreground">
            Loading articles…
          </p>
        }
      >
        {list}
      </Suspense>
    </section>
    <main className="min-h-0 min-w-0 flex-1 max-lg:not-has-[[data-article]]:hidden">
      {children}
    </main>
  </div>
);
