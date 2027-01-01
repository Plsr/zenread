// What the server returns to pages and components, ready to render. Types only.

import type { Teaser } from "./feeds/teaser";

// What every Server Action returns. The error is written for the user.
export type Result<Data = unknown> = { ok: true; data: Data } | { ok: false; error: string };

export type DisplayDate = { iso: string; label: string };

export type SidebarFeed = {
  id: number;
  name: string;
  icon: string; // its address, empty if there is none
  unread: number; // 0 if the user turned counts off
  warning: string; // empty if all is well
  inAll: boolean; // whether the list "All" has its articles
  hideAfterDays: number | null;
};

export type SidebarFolder = Pick<SidebarFeed, "id" | "name" | "unread" | "warning"> & {
  collapsed: boolean;
  feeds: SidebarFeed[];
};

export type Account = {
  email: string;
  isAdmin: boolean;
  showCounts: boolean;
  shortcuts: boolean;
};

export type Sidebar = {
  hasFeeds: boolean;
  unread: number; // in the list "All"
  folders: SidebarFolder[];
  feeds: SidebarFeed[]; // outside of any folder
  account: Account;
  // Changes with the user and what decides which articles their lists have
  listsVersion: string;
};

export type SavedArticle = {
  id: number;
  title: string;
  excerpt: string; // plain text, may be empty
  date: DisplayDate | null;
  feedName: string; // empty in the list of a single feed
};

export type ListRow = SavedArticle & {
  read: boolean;
  saved: boolean;
  sort: number; // the date it is sorted by, in microseconds
};

export type ListPage = {
  rows: ListRow[];
  more: boolean;
  scope: string; // what the rows were chosen by; if it changes, start over
};

export type FeedProblem =
  // lastWorked is like "3 days ago", null if it never did
  | { kind: "failing"; channelId: number; reason: string; lastWorked: string | null }
  | { kind: "incomplete"; reason: string }; // new articles are missing

// The highest article id of each subscription in a list
export type Newest = [feed: number, article: number][];

export type FeedsView = {
  kind: "feeds";
  title: string;
  page: ListPage; // the first
  newest: Newest; // for "Mark all as read"
  hasUnread: boolean;
  old: number; // articles hidden for their age
  muted: number; // articles hidden for a word
  showCounts: boolean; // hidden articles are unread, so their number is a count too
  showHidden: boolean; // whether these are in the rows
  unreadOnly: boolean;
  emptyMessage: string; // to show if there are no articles
  problem: FeedProblem | null; // of a single feed
};

export type SavedView = { kind: "saved"; articles: SavedArticle[] };

// Rather an error than a list with the wrong articles
export type ListView = FeedsView | SavedView | { kind: "error"; message: string };

export type ArticleDetails = {
  id: number;
  feedName: string; // empty if the list has the same name
  title: string;
  date: DisplayDate | null;
  link: string; // may be empty
  // Sanitized, null if too long to show
  body: { html: string; direction: "ltr" | "rtl" } | null;
  // Set if this is probably not the whole article, with the site that has it
  teaser: { kind: Teaser; site: string } | null;
  read: boolean;
  saved: boolean;
};

export type Highlight = {
  id: number;
  quote: string; // empty for a note on the whole article
  position: number; // see lib/articleText.ts
  note: string; // may be empty
};

export type HighlightedArticle = {
  id: number;
  listId: string | null; // to open the article in, null if it is not available
  title: string;
  feedName: string;
  date: DisplayDate | null;
  link: string; // may be empty
  highlights: Highlight[];
};

export type SearchResult = {
  id: number;
  listId: string; // to open the article in
  title: string;
  feedName: string;
  date: DisplayDate | null;
  excerpt: { text: string; isMatch: boolean }[]; // consecutive parts
};

export type ImportResult = {
  added: number;
  skipped: number; // already followed
  full: number; // over the limit of feeds
  invalid: string[]; // names of those without a valid address
};
