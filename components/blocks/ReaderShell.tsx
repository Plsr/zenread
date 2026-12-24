import { Suspense } from "react";
import { ChannelsList } from "./ChannelsList";
import { RssItemsList } from "./RssItemsList";

// Below lg only one of list and article shows: an element marked
// data-article in the children hides the list.
export const ReaderShell = ({
  channelId,
  children,
}: {
  channelId: number;
  children: React.ReactNode;
}) => (
  <div className="group/reader flex h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[15rem_22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
    <ChannelsList currentId={channelId} />
    <section className="flex min-h-0 min-w-0 flex-1 flex-col lg:border-r max-lg:group-has-[[data-article]]/reader:hidden">
      <Suspense
        key={channelId}
        fallback={
          <p role="status" className="p-4 text-sm text-muted-foreground">
            Loading feed…
          </p>
        }
      >
        <RssItemsList channelId={channelId} />
      </Suspense>
    </section>
    <main className="min-h-0 min-w-0 flex-1 max-lg:not-has-[[data-article]]:hidden">
      {children}
    </main>
  </div>
);
