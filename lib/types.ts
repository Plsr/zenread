// What services return to pages and components, ready to render. Types only.

export type { FeedLink } from "./feeds/discover";

export type DisplayDate = { iso: string; label: string };

export type SidebarChannel = {
  id: number;
  name: string;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while
};

export type ChannelArticle = {
  id: number;
  title: string;
  excerpt: string; // plain text, may be empty
  date: DisplayDate | null;
  read: boolean;
};

export type ChannelDetails = {
  id: number;
  name: string;
  // Set if the feed has been failing for a while
  problem: { reason: string; lastWorked: string | null } | null; // "3 days ago"
  // Comes later, so that the page need not wait.
  list: Promise<{
    articles: ChannelArticle[];
    lastId: number; // the highest, for "Mark all as read"
    hasUnread: boolean;
    emptyMessage: string; // why there are no articles, empty if there are any
  }>;
};

export type SavedArticle = Omit<ChannelArticle, "read"> & { feedName: string };

export type ArticleDetails = {
  id: number;
  feedName: string;
  title: string;
  date: DisplayDate | null;
  link: string; // may be empty
  // Sanitized, null if too long to show
  body: { html: string; direction: "ltr" | "rtl" } | null;
  read: boolean;
  saved: boolean;
};
