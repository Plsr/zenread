"use client";

import { useParams } from "next/navigation";
import { createContext, type ReactNode, use, useEffect, useMemo, useState } from "react";
import { type KeptList, keptLists } from "@/lib/keptLists";
import { withoutHidden } from "@/lib/list";

// The last "Mark all as read", kept until another list is opened. `marked` is
// for undoMarkAllRead.
type Marked = { key: string; marked: number };

const Context = createContext<{
  version: string;
  marked: number | null; // set if it can be undone in the open list
  setMarked: (marked: number | null) => void;
  opened: Set<number>; // the articles opened, which stay read after an undo
}>({ version: "", marked: null, setMarked: () => {}, opened: new Set() });

// The version stands for the user and everything that decides what is in their
// lists, apart from articles and what was read or saved. Lists kept under
// another one are not shown.
export const KeptLists = ({ version, children }: { version: string; children: ReactNode }) => {
  const { listId = "", itemId } = useParams<{ listId?: string; itemId?: string }>();
  const [opened] = useState(() => new Set<number>());
  const [last, setLast] = useState<Marked | null>(null);
  const key = `${version} ${withoutHidden(listId)}`;
  if (last && last.key !== key) setLast(null);

  useEffect(() => {
    if (itemId) opened.add(Number(itemId));
  }, [itemId, opened]);

  const marked = last?.marked ?? null;
  const context = useMemo(
    () => ({
      version,
      marked,
      setMarked: (marked: number | null) => setLast(marked === null ? null : { key, marked }),
      opened,
    }),
    [version, marked, key, opened]
  );
  return <Context value={context}>{children}</Context>;
};

export const useLists = () => use(Context);

// The list as it was left, if it was open before.
export const useKeptList = (listId: string) => {
  const { version } = use(Context);
  return useState(() => keptLists.get(version, listId))[0];
};

// Keeps what is on screen for the next visit. Pass null while it is changing.
export const useKeepList = (listId: string, list: KeptList | null) => {
  const { version } = use(Context);
  useEffect(() => {
    if (list) keptLists.set(version, listId, list);
  }, [version, listId, list]);
};
