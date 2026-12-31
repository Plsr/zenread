"use client";

import { useParams } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { onReport } from "@/lib/itemChange";
import { keptLists, type ListContent } from "@/lib/keptLists";
import { withoutHidden } from "@/lib/list";
import { markedAll } from "@/lib/markedAll";

const Version = createContext("");

// The version stands for the user and everything that decides what is in their
// lists, apart from articles and what was read or saved. Lists kept under
// another one are not shown.
export const KeptLists = ({
  version,
  children,
}: {
  version: string;
  children: React.ReactNode;
}) => {
  const { listId, itemId } = useParams<{ listId?: string; itemId?: string }>();

  useEffect(() => onReport(keptLists.change), []);

  useEffect(() => {
    if (listId) markedAll.openList(withoutHidden(listId));
  }, [listId]);

  useEffect(() => {
    if (itemId) markedAll.opened.add(Number(itemId));
  }, [itemId]);

  return <Version value={version}>{children}</Version>;
};

export const useListsVersion = () => useContext(Version);

// The list as it was left, if it was open before.
export const useKeptList = (listId: string) => {
  const version = useContext(Version);
  return useState(() => keptLists.get(version, listId))[0];
};

// Keeps what is on screen for the next visit. Pass null while it is changing.
export const useKeepList = (listId: string, content: ListContent | null) => {
  const version = useContext(Version);
  useEffect(() => {
    if (content) keptLists.set(version, listId, content);
  }, [version, listId, content]);
};
