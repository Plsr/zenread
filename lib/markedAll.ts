import type { ListDetails } from "./types";

// The last "Mark all as read", to offer its undo. Kept outside the list, which
// is replaced while it loads and when its hidden articles are shown.
export type MarkedAll = {
  version: string; // of the lists, see KeptLists
  list: string; // without "-hidden"
  marked: number;
  newest: ListDetails["newest"];
};

let last: MarkedAll | undefined;
const opened = new Set<number>();
const listeners = new Set<() => void>();

export const markedAll = {
  get: () => last,

  set: (value: MarkedAll | undefined) => {
    last = value;
    listeners.forEach((listener) => listener());
  },

  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  // The articles opened, which stay read after an undo
  opened,
};
