import type { Change } from "./itemChange";
import type { ListDetails, SavedArticle } from "./types";

export type ListContent = { details: ListDetails } | { saved: SavedArticle[] };

const PAGE = 100; // as many as the server sends first

// The lists opened since the page was loaded, only in the browser's memory.
let lists = new Map<string, ListContent>();
let version = "";

// The server's answer may be older than what was read since.
const withUnread = (details: ListDetails): ListDetails => {
  const { rows, more } = details.page;
  return {
    ...details,
    hasUnread: rows.some((row) => !row.read) || (more && details.hasUnread),
  };
};

const update = (change: (details: ListDetails) => ListDetails) => {
  for (const [listId, content] of lists) {
    if ("details" in content) lists.set(listId, { details: change(content.details) });
  }
};

export const keptLists = {
  set: (current: string, listId: string, content: ListContent) => {
    if (version !== current) lists = new Map();
    version = current;
    lists.set(
      listId,
      "details" in content ? { details: withUnread(content.details) } : content
    );
  },

  // As the server would send it: without further pages, and with "Unread only"
  // without the articles read since.
  get: (current: string, listId: string): ListContent | undefined => {
    const content = version === current ? lists.get(listId) : undefined;
    if (!content || "saved" in content) return content;

    const { details } = content;
    const { rows: all, more, scope } = details.page;
    const rows = details.unreadOnly ? all.filter((row) => !row.read) : all;
    return {
      details: {
        ...details,
        page: { rows: rows.slice(0, PAGE), more: more || rows.length > PAGE, scope },
      },
    };
  },

  change: (id: number, change: Change) => {
    if (change.saved !== undefined) lists.delete("saved");
    update((details) => {
      const { page } = details;
      if (!page.rows.some((row) => row.id === id)) return details;
      const rows = page.rows.map((row) => (row.id === id ? { ...row, ...change } : row));
      return withUnread({ ...details, page: { ...page, rows } });
    });
  },

  // Those with a feed in common with this list, after "Mark all as read".
  forgetRelated: (newest: ListDetails["newest"]) => {
    const feeds = new Set(newest.map(([feed]) => feed));
    for (const [listId, content] of lists) {
      if ("details" in content && content.details.newest.some(([feed]) => feeds.has(feed))) {
        lists.delete(listId);
      }
    }
  },

  // For a change that is under way: the list may be opened before it is done.
  forgetSaved: () => {
    lists.delete("saved");
  },

  forgetAll: () => {
    lists.clear();
  },
};
