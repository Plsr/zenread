"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

export const ItemLink = ({
  channelId,
  index,
  children,
}: {
  channelId: number;
  index: number;
  children: React.ReactNode;
}) => {
  const open = useSelectedLayoutSegment() === String(index);

  return (
    <Link
      href={`/channel/${channelId}/${index}`}
      aria-current={open ? "page" : undefined}
      className="block px-4 py-3 wrap-anywhere -outline-offset-2 hover:bg-accent/60 aria-[current]:bg-accent"
    >
      {children}
    </Link>
  );
};
