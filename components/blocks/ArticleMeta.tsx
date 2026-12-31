import type { ReactNode } from "react";
import type { DisplayDate } from "@/lib/types";

type Props = { feedName: string; date: DisplayDate | null; children?: ReactNode };

// Where an article is from and when, below its title
export const ArticleMeta = ({ feedName, date, children }: Props) => (
  <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
    {feedName && <bdi>{feedName}</bdi>}
    {date && (
      <time dateTime={date.iso} className="block tabular-nums">
        {date.label}
      </time>
    )}
    {children}
  </div>
);
