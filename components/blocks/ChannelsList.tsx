import Link from "next/link";
import { signOut } from "@/actions";
import { getChannels } from "@/lib/database";
import { Button } from "../ui/button";
import { AddChannel } from "./AddChannel";
import { feedName } from "./feed";
import { RefreshButton } from "./RefreshButton";

// A column on large screens, a compact top bar with scrolling feeds below lg.
export const ChannelsList = async ({ currentId }: { currentId?: number }) => {
  const channels = await getChannels();

  return (
    <aside className="flex shrink-0 flex-wrap items-center gap-2 border-b p-3 lg:min-h-0 lg:flex-col lg:flex-nowrap lg:items-stretch lg:border-r lg:border-b-0">
      <div className="mr-auto flex items-center gap-1 lg:mr-0 lg:justify-between">
        <span className="px-1 font-semibold lg:px-3">zenread</span>
        <RefreshButton />
      </div>
      <nav
        aria-label="Feeds"
        className="order-last w-full min-w-0 overflow-x-auto overscroll-contain lg:order-none lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        <ul className="flex gap-1 lg:flex-col">
          {channels.map((channel) => (
            <li key={channel.id} className="shrink-0">
              <Link
                href={`/channel/${channel.id}`}
                title={feedName(channel)}
                aria-current={channel.id === currentId ? "true" : undefined}
                className="block truncate rounded-md px-3 py-2 text-sm -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent aria-[current]:font-medium"
              >
                <bdi>{feedName(channel)}</bdi>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-col">
        <AddChannel />
      </div>
      <form action={signOut} className="flex flex-col lg:border-t lg:pt-2">
        <Button variant="ghost" size="sm" type="submit">
          Sign out
        </Button>
      </form>
    </aside>
  );
};
