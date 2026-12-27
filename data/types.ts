// What pages, components and actions get to see. Types only.

export type { FeedLink } from "./feeds/discover";

export type Channel = {
  id: number;
  url: string;
  name: string | null;
  fetched: boolean; // whether it ever loaded
  error: string | null;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while
  succeeded_at: Date | null;
};

export type ListItem = {
  id: number;
  title: string; // may be empty
  excerpt: string; // plain text
  published_at: Date | null;
  read: boolean;
};

export type SavedItem = Omit<ListItem, "read"> & {
  name: string | null; // of the feed
  url: string; // of the feed
};

export type Article = Omit<ListItem, "excerpt"> & {
  link: string; // may be empty
  html: string | null; // sanitized, null if too long to show
  saved: boolean;
  name: string | null; // of the feed
  url: string; // of the feed
};

// A followed feed. Its articles come later, so that the page need not wait.
export type OpenChannel = Channel & { items: Promise<ListItem[]> };
