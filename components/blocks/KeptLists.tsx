"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { onReport } from "@/lib/itemChange";
import { keptLists, type ListContent } from "@/lib/keptLists";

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
  useEffect(() => onReport(keptLists.change), []);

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
