"use client";

import { unstable_rethrow } from "next/navigation";
import { type DragEvent, useOptimistic, useState, useTransition } from "react";
import { moveChannel } from "@/actions";
import { moveFeed } from "@/lib/moveFeed";
import type { Sidebar, SidebarFeed } from "@/lib/types";
import { ScrollArea } from "../ui/scroll-area";
import { FeedMenu } from "./FeedMenu";
import { SidebarFolder } from "./SidebarFolder";
import { SidebarLink } from "./SidebarLink";

type Dragged = { id: number; from: number | null }; // from: its folder, if any

const DROP_HERE =
  "rounded-md bg-background/50 outline-2 -outline-offset-2 outline-dashed outline-foreground/50";

// The list in the sidebar. Feeds can be dragged into and out of folders; for
// keyboards and screen readers, "Move to folder" in FeedMenu does the same.
export const SidebarFeeds = ({
  folders,
  feeds,
  children,
}: Pick<Sidebar, "folders" | "feeds"> & {
  children: React.ReactNode; // the entries above the folders
}) => {
  const [shown, showMove] = useOptimistic({ folders, feeds }, moveFeed);
  const [, startTransition] = useTransition();
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [over, setOver] = useState<number | null>(); // undefined: no target
  const [error, setError] = useState("");
  const [lastFolders, setLastFolders] = useState(folders);
  // The server sent the sidebar again, so the message may no longer be true.
  if (folders !== lastFolders) {
    setLastFolders(folders);
    setError("");
  }

  const endDrag = () => {
    setDragged(null);
    setOver(undefined);
  };

  const move = (id: number, folderId: number | null) =>
    startTransition(async () => {
      showMove({ id, folderId });
      const formData = new FormData();
      formData.set("folder", String(folderId ?? ""));
      const message = await moveChannel(id, formData).catch((error) => {
        unstable_rethrow(error); // the redirect to sign in
        return "Could not move the feed. Try again";
      });
      startTransition(() => setError(message));
    });

  // Only for a feed from elsewhere: links and files can be dragged here, too.
  const dropTarget = (folderId: number | null) =>
    dragged && dragged.from !== folderId
      ? {
          onDragOver: (event: DragEvent) => {
            event.preventDefault(); // allows the drop
            event.dataTransfer.dropEffect = "move";
            setOver(folderId);
          },
          onDragLeave: (event: DragEvent) => {
            const to = event.relatedTarget;
            if (to instanceof Node && event.currentTarget.contains(to)) return;
            setOver(undefined);
          },
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            // The feed's old row is gone before it could get "dragend".
            endDrag();
            move(dragged.id, folderId);
          },
          className: over === folderId ? DROP_HERE : "",
        }
      : {};

  const renderFeeds = (feeds: SidebarFeed[], folderId: number | null) =>
    feeds.map((feed) => (
      <li
        key={feed.id}
        className={`flex items-center ${dragged?.id === feed.id ? "opacity-50" : ""}`}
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
            setDragged({ id: feed.id, from: folderId });
          }}
          onDragEnd={endDrag}
        />
        <FeedMenu
          id={feed.id}
          name={feed.name}
          folderId={folderId}
          folders={shown.folders}
          inAll={feed.inAll}
          hideAfterDays={feed.hideAfterDays}
        />
      </li>
    ));

  const canLeaveFolder = dragged !== null && dragged.from !== null;
  const { className = "", ...leaveFolder } = dropTarget(null);

  return (
    <>
      {/* The scrollbar lies in the padding, not on the menus of the feeds. */}
      <ScrollArea className="-mr-2 lg:-mr-3">
        {/* relative, or hidden text for screen readers widens the page. */}
        <ul className="relative flex flex-col gap-1 pr-3">
          {children}
          {shown.folders.map((folder) => (
            <SidebarFolder
              key={folder.id}
              folder={folder}
              dropTarget={dropTarget(folder.id)}
            >
              {renderFeeds(folder.feeds, folder.id)}
            </SidebarFolder>
          ))}
          {(shown.feeds.length > 0 || canLeaveFolder) && (
            // Larger while it can be a target, so that it is easy to hit.
            <li {...leaveFolder} className={`${canLeaveFolder ? "min-h-24" : ""} ${className}`}>
              {shown.feeds.length > 0 ? (
                <ul className="flex flex-col gap-1">{renderFeeds(shown.feeds, null)}</ul>
              ) : (
                <p className="px-3 py-2 text-sm text-muted-foreground">No folder</p>
              )}
            </li>
          )}
        </ul>
      </ScrollArea>
      {error && (
        <p role="alert" className="px-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
};
