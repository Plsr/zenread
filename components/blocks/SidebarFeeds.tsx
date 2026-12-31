"use client";

import { type DragEvent, type ReactNode, startTransition, useOptimistic, useState } from "react";
import { moveChannel } from "@/actions";
import { moveFeed } from "@/lib/moveFeed";
import type { Sidebar, SidebarFeed } from "@/lib/types";
import { cn } from "@/lib/utils";
import { attempt, FormError } from "../ui/form";
import { ScrollArea } from "../ui/scroll-area";
import { FeedMenu } from "./FeedMenu";
import { SidebarFolder } from "./SidebarFolder";
import { SidebarLink } from "./SidebarLink";

type FolderId = number | null; // null: outside of any folder
type Dragged = { id: number; from: FolderId; over: FolderId | undefined }; // undefined: no target

const DROP_HERE =
  "rounded-md bg-background/50 outline-2 -outline-offset-2 outline-dashed outline-foreground/50";

// The list in the sidebar. Feeds can be dragged into and out of folders; for
// keyboards and screen readers, "Move to folder" in FeedMenu does the same.
export const SidebarFeeds = ({
  folders,
  feeds,
  children,
}: Pick<Sidebar, "folders" | "feeds"> & {
  children: ReactNode; // the entries above the folders
}) => {
  const [shown, showMove] = useOptimistic({ folders, feeds }, moveFeed);
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [error, setError] = useState("");

  const move = (id: number, folderId: FolderId) =>
    startTransition(async () => {
      showMove({ id, folderId });
      const formData = new FormData();
      formData.set("folder", String(folderId ?? ""));
      const result = await attempt(() => moveChannel(id, formData));
      setError(result.ok ? "" : result.error);
    });

  // Only for a feed from elsewhere: links and files can be dragged here, too.
  const dropTarget = (folderId: FolderId) =>
    dragged &&
    dragged.from !== folderId && {
      onDragOver: (event: DragEvent) => {
        event.preventDefault(); // allows the drop
        event.dataTransfer.dropEffect = "move";
        if (dragged.over !== folderId) setDragged({ ...dragged, over: folderId });
      },
      onDragLeave: (event: DragEvent) => {
        const to = event.relatedTarget;
        if (to instanceof Node && event.currentTarget.contains(to)) return;
        setDragged({ ...dragged, over: undefined });
      },
      onDrop: (event: DragEvent) => {
        event.preventDefault();
        // The feed's old row is gone before it could get "dragend".
        setDragged(null);
        move(dragged.id, folderId);
      },
      className: dragged.over === folderId ? DROP_HERE : "",
    };

  const renderFeeds = (feeds: SidebarFeed[], folderId: FolderId) =>
    feeds.map((feed) => (
      <li
        key={feed.id}
        className={cn("flex items-center", dragged?.id === feed.id && "opacity-50")}
      >
        <SidebarLink
          list={String(feed.id)}
          name={feed.name}
          icon={feed.icon}
          unread={feed.unread}
          warning={feed.warning}
          onDragStart={(event) => {
            // Otherwise browsers show the link's address.
            event.dataTransfer.setDragImage(event.currentTarget, 12, 18);
            event.dataTransfer.effectAllowed = "linkMove";
            setError("");
            setDragged({ id: feed.id, from: folderId, over: undefined });
          }}
          onDragEnd={() => setDragged(null)}
        />
        <FeedMenu feed={feed} folderId={folderId} folders={shown.folders} />
      </li>
    ));

  const leaveFolder = dropTarget(null);

  return (
    <>
      {/* The scrollbar lies in the padding, not on the menus of the feeds. */}
      <ScrollArea className="-mr-2 lg:-mr-3">
        {/* relative, or hidden text for screen readers widens the page. */}
        <ul className="relative flex flex-col gap-1 pr-3">
          {children}
          {shown.folders.map((folder) => (
            <SidebarFolder key={folder.id} folder={folder} {...dropTarget(folder.id)}>
              {renderFeeds(folder.feeds, folder.id)}
            </SidebarFolder>
          ))}
          {(shown.feeds.length > 0 || leaveFolder) && (
            // Larger while it can be a target, so that it is easy to hit.
            <li {...leaveFolder} className={cn(leaveFolder && ["min-h-24", leaveFolder.className])}>
              {shown.feeds.length > 0 ? (
                <ul className="flex flex-col gap-1">{renderFeeds(shown.feeds, null)}</ul>
              ) : (
                <p className="px-3 py-2 text-sm text-muted-foreground">No folder</p>
              )}
            </li>
          )}
        </ul>
      </ScrollArea>
      <FormError>{error}</FormError>
    </>
  );
};
