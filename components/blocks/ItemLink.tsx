"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

export const ItemLink = ({
  list,
  itemId,
  children,
}: {
  list: string;
  itemId: number;
  children: React.ReactNode;
}) => {
  const open = useSelectedLayoutSegment() === String(itemId);

  return (
    <Link
      id={`item-${itemId}`}
      href={`/channel/${list}/${itemId}`}
      aria-current={open ? "page" : undefined}
      className="relative block pr-4 pl-7 py-3 wrap-anywhere -outline-offset-2 hover:bg-accent/50 aria-[current]:bg-accent/80 aria-[current]:shadow-[inset_3px_0_hsl(var(--mark))]"
    >
      {children}
    </Link>
  );
};
