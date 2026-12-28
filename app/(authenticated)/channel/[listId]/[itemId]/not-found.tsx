"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function NotFound() {
  const isSaved = useParams().listId === "saved";

  return (
    <div data-article className="p-6 text-sm text-muted-foreground">
      <p className="mb-2">
        {isSaved
          ? "This article is not saved any more."
          : "This article is no longer available."}
      </p>
      <Link
        href={isSaved ? "/channel/saved" : "/channel"}
        className="underline underline-offset-4"
      >
        {isSaved ? "Back to saved articles" : "Back to feeds"}
      </Link>
    </div>
  );
}
