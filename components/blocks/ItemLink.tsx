"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

export const ItemLink = ({
  list,
  itemId,
  children,
}: {
  list: number | "saved"; // the channel id
  itemId: number;
  children: React.ReactNode;
}) => {
  const open = useSelectedLayoutSegment() === String(itemId);

  return (
    <Link
      id={`item-${itemId}`}
      href={`/channel/${list}/${itemId}`}
      aria-current={open ? "page" : undefined}
      className="relative block px-4 py-3 wrap-anywhere -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent"
    >
      {children}
    </Link>
  );
};
