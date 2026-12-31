import type { Sidebar } from "./types.ts";

type Feeds = Pick<Sidebar, "folders" | "feeds">;
export type Move = { id: number; folderId: number | null }; // null: no folder

// What the sidebar looks like once the server has moved a feed. Only the
// warning of a folder waits for the server's answer.
export const moveFeed = ({ folders, feeds }: Feeds, { id, folderId }: Move): Feeds => {
  const feed = [feeds, ...folders.map((folder) => folder.feeds)]
    .flat()
    .find((feed) => feed.id === id);
  const isTarget = folderId === null || folders.some(({ id }) => id === folderId);
  if (!feed || !isTarget) return { folders, feeds };

  // The server sorts by id, too.
  const place = (list: typeof feeds, isHere: boolean) => {
    const others = list.filter((other) => other.id !== id);
    return isHere ? [...others, feed].sort((a, b) => a.id - b.id) : others;
  };
  return {
    feeds: place(feeds, folderId === null),
    folders: folders.map((folder) => {
      const feeds = place(folder.feeds, folder.id === folderId);
      const unread = feeds.reduce((sum, feed) => sum + feed.unread, 0);
      return { ...folder, feeds, unread };
    }),
  };
};
