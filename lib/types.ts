// What services return to pages and components, ready to render. Types only.

// Every service returns this: the data its call site needs, or a string that says
// what went wrong. The call site decides what to do about each error; the
// service's return type lists them all.
export type Result<Data, Error extends string = never> =
  | { data: Data; error?: undefined }
  | ([Error] extends [never] ? never : { data?: undefined; error: Error });

export type { FeedLink } from "./feeds/discover";

export type DisplayDate = { iso: string; label: string };

export type SidebarChannel = {
  id: number;
  name: string;
  unread: number | null; // null if none, or if the user turned counts off
  broken: boolean; // failing for a while
};

export type Account = { email: string; showCounts: boolean };

export type Sidebar = { channels: SidebarChannel[]; account: Account };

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
  leftOut: string; // why new articles are missing, empty if none are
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

export type SearchResult = {
  id: number;
  listId: string; // to open the article in
  title: string;
  feedName: string;
  date: DisplayDate | null;
  excerpt: { text: string; isMatch: boolean }[]; // consecutive parts
};

// Who runs this server, for the public pages
export type Operator = { name: string | null; email: string | null };

export type ImportResult = {
  added: number;
  skipped: number; // already followed
  overLimit: number;
  invalid: string[]; // names of those without a valid address
};
