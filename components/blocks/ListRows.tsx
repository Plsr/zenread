"use client";

import { useLayoutEffect, useRef } from "react";
import type { ListStatus } from "./ListPane";

// How far a list was scrolled before the page around it was there, which
// replaces it.
let scrolled = { listId: "", top: 0 };

export const ListRows = ({
  listId,
  status,
  children,
}: {
  listId: string;
  status: ListStatus;
  children: React.ReactNode;
}) => {
  const ref = useRef<HTMLUListElement>(null);
  const isLoading = status === "loading";

  useLayoutEffect(() => {
    if (!isLoading && scrolled.listId === listId && ref.current) {
      ref.current.scrollTop = scrolled.top;
    }
    scrolled = { listId: "", top: 0 };
  }, [isLoading, listId]);

  return (
    <ul
      ref={ref}
      onScroll={(event) => {
        if (isLoading) scrolled = { listId, top: event.currentTarget.scrollTop };
      }}
      className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain"
    >
      {children}
    </ul>
  );
};
