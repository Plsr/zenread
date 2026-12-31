// What services return to pages and components, ready to render. Types only.

import type { Teaser } from "./feeds/teaser";

// Every service returns this: the data its call site needs, or a string that says
// what went wrong. The call site decides what to do about each error; the
// service's return type lists them all.
export type Result<Data, Error extends string = never> =
  | { data: Data; error?: undefined }
  | ([Error] extends [never] ? never : { data?: undefined; error: Error });

export type { FeedLink } from "./feeds/discover";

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

export type Account = { email: string; showCounts: boolean; shortcuts: boolean };

export type Sidebar = {
  hasFeeds: boolean;
  unread: number; // in the list "All"
  folders: SidebarFolder[];
  feeds: SidebarFeed[]; // outside of any folder
  account: Account;
  // Changes with the user and what decides which articles their lists have
  listsVersion: string;
};

type ListedArticle = {
  id: number;
  title: string;
  excerpt: string; // plain text, may be empty
  date: DisplayDate | null;
  feedName: string; // empty in the list of a single feed
};

export type ListRow = ListedArticle & {
  read: boolean;
  saved: boolean;
  sort: number; // the date it is sorted by, see lib/list.ts
};

export type ListPage = {
  rows: ListRow[];
  more: boolean;
  scope: string; // what the rows were chosen by; if it changes, start over
};

// Why the articles with a muted word could not be found. A list is not shown
// then, rather than with the wrong articles.
export type MutedError = "lists-loading" | "too-many-lists" | "mutes-too-slow";

export type ListDetails = {
  title: string;
  page: ListPage; // the first
  newest: [number, number][]; // for "Mark all as read"
  hasUnread: boolean;
  old: number; // articles hidden for their age
  muted: number; // articles hidden for a word
  showCounts: boolean; // hidden articles are unread, so their number is a count too
  showHidden: boolean; // whether these are in the rows
  unreadOnly: boolean;
  emptyMessage: string; // to show if there are no articles
  // Set if this is a feed that has been failing for a while
  problem: {
    channelId: number;
    reason: string;
    lastWorked: string | null; // "3 days ago"
  } | null;
  leftOut: string; // why new articles are missing, empty if none are
};

export type SavedArticle = ListedArticle;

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
  overLimit: number;
  invalid: string[]; // names of those without a valid address
};
