import type { DisplayDate } from "@/lib/types";

export const ArticleDate = ({ date }: { date: DisplayDate | null }) =>
  date && (
    <time
      dateTime={date.iso}
      className="block text-xs tabular-nums text-muted-foreground"
    >
      {date.label}
    </time>
  );
