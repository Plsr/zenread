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
let current = ""; // the list on screen
const opened = new Set<number>();
const listeners = new Set<() => void>();

const change = (value: MarkedAll | undefined) => {
  last = value;
  listeners.forEach((listener) => listener());
};

export const markedAll = {
  get: () => last,

  // Ignored if the reader has opened another list meanwhile.
  set: (value: MarkedAll) => {
    if (value.list === current) change(value);
  },

  clear: () => change(undefined),

  // The undo is offered until the reader opens another list.
  openList: (list: string) => {
    current = list;
    if (last && last.list !== list) change(undefined);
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
